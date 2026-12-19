/**
 * Wire contract of the Tunely API WebSocket (`/rooms/{code}/ws`).
 *
 * Every frame is `{ "event": string, "data": object }` and the server adds a
 * `serverTime` (epoch milliseconds) to every payload. Frames are parsed here
 * so the rest of the app only sees validated values.
 */

export type RoomMode = 'PARTY' | 'REMOTE'

export type QueueTrack = {
  id: string
  title: string
  artist: string
  videoId: string | null
  artworkUrl: string | null
  durationSeconds: number
  /** Sum of the like (+1) and dislike (-1) votes. */
  score: number
}

export type RoomParticipant = {
  id: number
  username: string
  role: string
  /** Clerk user id of the participant's account. */
  userId: string | null
}

export type RoomState = {
  serverTime: number
  code: string
  id: number
  hostId: string | null
  playerUserId: string | null
  mode: RoomMode
  isPlaying: boolean
  startAt: number | null
  /** Playback position when paused, and the resume offset while playing. */
  pausedAtPosition: number
  currentTrack: QueueTrack | null
  /** All room tracks in creation order (the playing one included). */
  queue: QueueTrack[]
  participants: RoomParticipant[]
}

export type SkipVotes = { count: number; required: number }

export type ServerEvent =
  | { event: 'ROOM_STATE'; data: RoomState }
  | { event: 'SYNC_PLAY'; data: { serverTime: number; videoId: string; startAt: number; pausedAtPosition: number } }
  | { event: 'SYNC_PAUSE'; data: { serverTime: number; pausedAtPosition: number } }
  | { event: 'QUEUE_SYNC'; data: { serverTime: number; queue: QueueTrack[] } }
  | { event: 'SKIP_VOTES_UPDATE'; data: { serverTime: number; count: number; required: number } }
  | {
      event: 'ROOM_SETTINGS_UPDATED'
      data: { serverTime: number; mode: RoomMode; playerUserId: string | null }
    }
  | { event: 'participant_joined'; data: { serverTime: number; username: string; role: string } }
  | { event: 'participant_left'; data: { serverTime: number; username: string } }
  | { event: 'participant_kicked'; data: { serverTime: number; username: string } }
  | { event: 'host_transferred'; data: { serverTime: number; username: string; role: string } }
  | { event: 'room_closed'; data: { serverTime: number; code: string } }
  /** Events the live room does not need to interpret (track_added, vote_changed, ...). */
  | { event: 'other'; data: Record<string, unknown> }

const OTHER_EVENTS = new Set([
  'track_added',
  'track_removed',
  'vote_changed',
  'queue_updated',
  'current_track_changed',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function parseTrack(raw: unknown): QueueTrack | null {
  if (!isRecord(raw)) return null
  const id = asString(raw.id)
  if (!id) return null
  return {
    id,
    title: asString(raw.title, 'Titre inconnu'),
    artist: asString(raw.artist, 'Artiste inconnu'),
    videoId: typeof raw.videoId === 'string' && raw.videoId ? raw.videoId : null,
    artworkUrl: typeof raw.artworkUrl === 'string' && raw.artworkUrl ? raw.artworkUrl : null,
    durationSeconds: Math.max(0, asNumber(raw.durationSeconds)),
    score: asNumber(raw.score),
  }
}

export function parseTrackList(raw: unknown): QueueTrack[] {
  if (!Array.isArray(raw)) return []
  const tracks: QueueTrack[] = []
  for (const item of raw) {
    const track = parseTrack(item)
    if (track) tracks.push(track)
  }
  return tracks
}

export function parseParticipant(raw: unknown): RoomParticipant | null {
  if (!isRecord(raw)) return null
  const username = asString(raw.username)
  if (!username) return null
  return {
    id: asNumber(raw.id),
    username,
    role: asString(raw.role, 'guest'),
    userId: typeof raw.userId === 'string' && raw.userId ? raw.userId : null,
  }
}

export function parseRoomState(raw: unknown): RoomState | null {
  if (!isRecord(raw)) return null
  const code = asString(raw.code)
  if (!code) return null
  const participants = Array.isArray(raw.participants)
    ? raw.participants.map(parseParticipant).filter((p): p is RoomParticipant => p !== null)
    : []
  return {
    serverTime: asNumber(raw.serverTime, Date.now()),
    code,
    id: asNumber(raw.id),
    hostId: typeof raw.hostId === 'string' && raw.hostId ? raw.hostId : null,
    playerUserId:
      typeof raw.playerUserId === 'string' && raw.playerUserId ? raw.playerUserId : null,
    mode: raw.mode === 'REMOTE' ? 'REMOTE' : 'PARTY',
    isPlaying: raw.isPlaying === true,
    startAt: asNumberOrNull(raw.startAt),
    pausedAtPosition: Math.max(0, asNumber(raw.pausedAtPosition)),
    currentTrack: parseTrack(raw.currentTrack),
    queue: parseTrackList(raw.queue),
    participants,
  }
}

/** Parse a raw WebSocket frame; returns null for anything not understood. */
export function parseServerMessage(raw: string): ServerEvent | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null

  const event = asString(parsed.event)
  if (!event) return null
  const data = isRecord(parsed.data) ? parsed.data : {}
  const serverTime = asNumber(data.serverTime, Date.now())

  if (event === 'ROOM_STATE') {
    const state = parseRoomState(data)
    return state ? { event, data: state } : null
  }
  if (event === 'SYNC_PLAY') {
    return {
      event,
      data: {
        serverTime,
        videoId: asString(data.videoId),
        startAt: asNumber(data.startAt),
        pausedAtPosition: Math.max(0, asNumber(data.pausedAtPosition)),
      },
    }
  }
  if (event === 'SYNC_PAUSE') {
    return { event, data: { serverTime, pausedAtPosition: Math.max(0, asNumber(data.pausedAtPosition)) } }
  }
  if (event === 'QUEUE_SYNC') {
    return { event, data: { serverTime, queue: parseTrackList(data.queue) } }
  }
  if (event === 'SKIP_VOTES_UPDATE') {
    return {
      event,
      data: { serverTime, count: asNumber(data.count), required: asNumber(data.required) },
    }
  }
  if (event === 'ROOM_SETTINGS_UPDATED') {
    return {
      event,
      data: {
        serverTime,
        mode: data.mode === 'REMOTE' ? 'REMOTE' : 'PARTY',
        playerUserId:
          typeof data.playerUserId === 'string' && data.playerUserId ? data.playerUserId : null,
      },
    }
  }
  if (event === 'participant_joined') {
    return { event, data: { serverTime, username: asString(data.username), role: asString(data.role, 'guest') } }
  }
  if (event === 'participant_left' || event === 'participant_kicked') {
    return { event, data: { serverTime, username: asString(data.username) } }
  }
  if (event === 'host_transferred') {
    return { event, data: { serverTime, username: asString(data.username), role: asString(data.role, 'host') } }
  }
  if (event === 'room_closed') {
    return { event, data: { serverTime, code: asString(data.code) } }
  }
  if (OTHER_EVENTS.has(event)) {
    return { event: 'other', data }
  }
  return null
}

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed'

export type CloseReason = 'kicked' | 'room-closed' | 'lost' | 'auth' | 'left'
