import { roomSocketUrl } from '../api/rooms'
import {
  parseServerMessage,
  type CloseReason,
  type CommandError,
  type ConnectionStatus,
  type QueueTrack,
  type RoomMode,
  type RoomState,
  type ServerEvent,
  type SkipVotes,
} from '../types/ws'

/** Consecutive failed attempts before the room is reported as lost. */
const MAX_RETRIES = 5
const CLOCK_SAMPLES = 8

type AddTrackInput = {
  title: string
  artist: string
  durationSeconds?: number
  artworkUrl?: string
}

export type RoomSocketState = {
  status: ConnectionStatus
  closeReason: CloseReason | null
  /** Milliseconds to add to `Date.now()` to approximate the server clock. */
  clockOffset: number
  room: RoomState | null
  skipVotes: SkipVotes | null
  /** Last refused command; `at` makes repeated identical errors distinct. */
  error: (CommandError & { at: number }) | null
}

const INITIAL_STATE: RoomSocketState = {
  status: 'idle',
  closeReason: null,
  clockOffset: 0,
  room: null,
  skipVotes: null,
  error: null,
}

/**
 * Live connection to one room.
 *
 * Kept outside React so the socket lifecycle never triggers a state update
 * during render or effect setup. `useRoomSocket` only subscribes to it.
 * The server is authoritative: incoming frames are the only source of room
 * state, and commands only produce server echoes.
 */
export class RoomClient {
  private listeners = new Set<() => void>()
  private snapshot: RoomSocketState = INITIAL_STATE
  private socket: WebSocket | null = null
  private code: string | null = null
  private tokenSource: (() => Promise<string | null>) | null = null
  private stopped = true
  private attempts = 0
  private retryTimer: number | null = null
  private clockSamples: number[] = []

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = () => this.snapshot

  private update(patch: Partial<RoomSocketState>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener()
  }

  connect(code: string, tokenSource: () => Promise<string | null>) {
    this.stop()
    this.code = code
    this.tokenSource = tokenSource
    this.stopped = false
    this.attempts = 0
    this.clockSamples = []
    this.update({ ...INITIAL_STATE, status: 'connecting' })
    void this.open()
  }

  disconnect() {
    this.stop()
    this.update(INITIAL_STATE)
  }

  private stop() {
    this.stopped = true
    this.code = null
    this.tokenSource = null
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
    const socket = this.socket
    this.socket = null
    if (socket) {
      socket.onopen = null
      socket.onmessage = null
      socket.onclose = null
      socket.onerror = null
      try {
        socket.close(1000)
      } catch {
        // Already closing.
      }
    }
  }

  private async open() {
    if (this.stopped || !this.code) return
    let token: string | null
    try {
      token = (await this.tokenSource?.()) ?? null
    } catch {
      token = null
    }
    if (this.stopped || !this.code) return
    if (!token) {
      this.finish('auth')
      return
    }

    // shortcut: the backend must negotiate the Clerk token as a WebSocket
    // subprotocol; query-string auth is no longer sent.
    const ws = new WebSocket(roomSocketUrl(this.code), token)
    this.socket = ws

    ws.onopen = () => {
      if (this.stopped) return
      this.attempts = 0
      this.update({ status: 'connected', closeReason: null, skipVotes: null })
    }

    ws.onmessage = (message) => {
      if (this.stopped) return
      const parsed = parseServerMessage(message.data)
      if (!parsed) return
      this.apply(parsed)
    }

    ws.onclose = (event) => {
      if (this.socket === ws) this.socket = null
      if (this.stopped) return
      if (event.code === 4403) {
        this.finish('kicked')
        return
      }
      if (event.code === 1000) {
        this.finish('left')
        return
      }
      if (event.code === 4001) {
        this.finish('auth')
        return
      }
      if (event.code === 4003 || event.code === 4004) {
        this.finish('lost')
        return
      }
      this.retry()
    }
  }

  private retry() {
    if (this.stopped) return
    this.attempts += 1
    if (this.attempts > MAX_RETRIES) {
      this.finish('lost')
      return
    }
    this.update({ status: 'reconnecting' })
    const delay = Math.min(800 * 2 ** (this.attempts - 1), 5000)
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null
      void this.open()
    }, delay)
  }

  private finish(reason: CloseReason) {
    this.stopped = true
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
    const socket = this.socket
    this.socket = null
    if (socket) {
      socket.onclose = null
      socket.onmessage = null
      try {
        socket.close(1000)
      } catch {
        // Already closing.
      }
    }
    this.update({ status: 'closed', closeReason: reason })
  }

  private apply(message: ServerEvent) {
    const serverTime = 'serverTime' in message.data ? message.data.serverTime : null
    if (typeof serverTime === 'number' && Number.isFinite(serverTime)) {
      this.clockSamples.push(serverTime - Date.now())
      if (this.clockSamples.length > CLOCK_SAMPLES) this.clockSamples.shift()
      // Each sample is the offset minus the network delay: the largest one
      // is the closest estimate.
      const best = Math.max(...this.clockSamples)
      if (Math.abs(best - this.snapshot.clockOffset) > 5) {
        this.update({ clockOffset: best })
      }
    }

    switch (message.event) {
      case 'ROOM_STATE':
        this.update({ room: message.data })
        return
      case 'SYNC_PLAY':
        this.updateRoom((room) => ({
          ...room,
          isPlaying: true,
          startAt: message.data.startAt,
          pausedAtPosition: message.data.pausedAtPosition,
          serverTime: message.data.serverTime,
        }))
        return
      case 'SYNC_PAUSE':
        this.updateRoom((room) => ({
          ...room,
          isPlaying: false,
          startAt: null,
          pausedAtPosition: message.data.pausedAtPosition,
          serverTime: message.data.serverTime,
        }))
        return
      case 'QUEUE_SYNC':
        this.updateRoom((room) => ({
          ...room,
          queue: message.data.queue,
          serverTime: message.data.serverTime,
        }))
        return
      case 'SKIP_VOTES_UPDATE':
        this.update({
          skipVotes: { count: message.data.count, required: message.data.required },
        })
        return
      case 'ROOM_SETTINGS_UPDATED':
        this.updateRoom((room) => ({
          ...room,
          mode: message.data.mode,
          playerUserId: message.data.playerUserId,
          serverTime: message.data.serverTime,
        }))
        return
      case 'participant_joined':
        this.updateRoom((room) => {
          if (room.participants.some((p) => p.username === message.data.username)) {
            return room
          }
          return {
            ...room,
            participants: [
              ...room.participants,
              {
                id: 0,
                username: message.data.username,
                role: message.data.role,
                userId: message.data.userId,
              },
            ],
          }
        })
        return
      case 'participant_left':
      case 'participant_kicked':
        this.updateRoom((room) => ({
          ...room,
          participants: room.participants.filter(
            (p) => p.username !== message.data.username,
          ),
        }))
        return
      case 'room_closed':
        this.update({ status: 'closed', closeReason: 'room-closed' })
        this.stop()
        return
      case 'ERROR':
        this.update({
          error: { action: message.data.action, code: message.data.code, at: Date.now() },
        })
        return
      case 'host_transferred':
        // The ROOM_STATE broadcast that follows carries the new roles.
        return
      case 'other':
        return
    }
  }

  private updateRoom(change: (room: RoomState) => RoomState) {
    if (!this.snapshot.room) return
    this.update({ room: change(this.snapshot.room) })
  }

  private send(event: string, data: Record<string, unknown> = {}) {
    const socket = this.socket
    if (socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify({ event, data }))
    return true
  }

  /**
   * Start (or resume) a track at `position` seconds; the server folds the
   * position into `startAt`.
   */
  sendPlay = (track: QueueTrack, position: number) =>
    this.send('HOST_PLAY', {
      trackId: track.id,
      videoId: track.videoId ?? '',
      pausedAtPosition: position,
    })

  sendPause = (position: number) => {
    return this.send('HOST_PAUSE', { pausedAtPosition: position })
  }

  sendSeek = (position: number) => {
    return this.send('HOST_SEEK', { position })
  }

  /** With `trackId`, the server skips only if that track is still the one playing. */
  sendHostSkip = (trackId?: string) => {
    return this.send('HOST_SKIP', trackId ? { trackId } : {})
  }

  /** Report the loaded video's real length; the server ends the track from it. */
  sendTrackDuration = (trackId: string, durationSeconds: number) => {
    return this.send('TRACK_DURATION', { trackId, durationSeconds })
  }

  sendVoteSkip = () => {
    return this.send('VOTE_SKIP')
  }

  sendAddTrack = (input: AddTrackInput) => {
    return this.send('ADD_TRACK', {
      title: input.title,
      artist: input.artist,
      durationSeconds: input.durationSeconds ?? 0,
      artworkUrl: input.artworkUrl ?? null,
    })
  }

  sendVote = (trackId: string, value: 1 | -1) => {
    return this.send(value > 0 ? 'LIKE' : 'DISLIKE', { trackId })
  }

  sendRemoveTrack = (trackId: string) => {
    return this.send('REMOVE_TRACK', { trackId })
  }

  sendKick = (username: string) => {
    return this.send('KICK_PARTICIPANT', { username })
  }

  sendSettings = (settings: { mode?: RoomMode; playerUserId?: string | null }) => {
    const data: Record<string, unknown> = {}
    if (settings.mode !== undefined) data.mode = settings.mode
    if (settings.playerUserId !== undefined) data.playerUserId = settings.playerUserId
    return this.send('UPDATE_ROOM_SETTINGS', data)
  }
}
