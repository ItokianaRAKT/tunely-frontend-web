import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RoomClient } from './roomClient'
import { roomSocketUrl } from '../api/rooms'
import type { QueueTrack } from '../types/ws'

class FakeSocket {
  static OPEN = 1
  static instances: FakeSocket[] = []

  url: string
  protocols: string | string[]
  readyState = 0
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onclose: ((event: { code: number }) => void) | null = null
  onerror: (() => void) | null = null

  constructor(url: string, protocols: string | string[] = []) {
    this.url = url
    this.protocols = protocols
    FakeSocket.instances.push(this)
  }

  send(data: string) {
    this.sent.push(data)
  }

  close() {
    this.readyState = 3
  }

  open() {
    this.readyState = FakeSocket.OPEN
    this.onopen?.()
  }

  emit(event: string, data: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify({ event, data }) })
  }

  serverClose(code: number) {
    this.readyState = 3
    this.onclose?.({ code })
  }

  payloads() {
    return this.sent.map((raw) => JSON.parse(raw) as { event: string; data: unknown })
  }
}

const track: QueueTrack = {
  id: 't1',
  title: '505',
  artist: 'Arctic Monkeys',
  videoId: 'abc',
  artworkUrl: null,
  durationSeconds: 253,
  score: 0,
}

function roomState(overrides: Record<string, unknown> = {}) {
  return {
    serverTime: Date.now(),
    code: 'ABC123',
    id: 1,
    hostId: 'host',
    playerUserId: 'host',
    mode: 'PARTY',
    isPlaying: false,
    startAt: null,
    pausedAtPosition: 0,
    currentTrack: track,
    queue: [track],
    participants: [{ id: 1, username: 'host', role: 'host', userId: 'host' }],
    ...overrides,
  }
}

const tokenSource = async () => 'jwt-token'

async function connectClient() {
  const client = new RoomClient()
  client.connect('ABC123', tokenSource)
  await vi.waitFor(() => expect(FakeSocket.instances).toHaveLength(1))
  const socket = FakeSocket.instances[0]
  socket.open()
  return { client, socket }
}

beforeEach(() => {
  FakeSocket.instances = []
  vi.stubGlobal('WebSocket', FakeSocket)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('RoomClient', () => {
  it('connects with the Clerk token as a subprotocol and adopts the server room state', async () => {
    const { client, socket } = await connectClient()

    expect(socket.url).toBe(roomSocketUrl('ABC123'))
    expect(socket.url).not.toContain('token=')
    expect(socket.protocols).toBe('jwt-token')
    expect(client.getSnapshot().status).toBe('connected')

    socket.emit('ROOM_STATE', roomState())
    const { room } = client.getSnapshot()
    expect(room?.code).toBe('ABC123')
    expect(room?.currentTrack?.id).toBe('t1')
    client.disconnect()
  })

  it('estimates the server clock from payload timestamps', async () => {
    const { client, socket } = await connectClient()
    const now = Date.now()
    socket.emit('ROOM_STATE', roomState({ serverTime: now + 5_000 }))

    expect(client.getSnapshot().clockOffset).toBeGreaterThan(4_900)
    client.disconnect()
  })

  it('follows SYNC_PLAY / SYNC_PAUSE / QUEUE_SYNC', async () => {
    const { client, socket } = await connectClient()
    socket.emit('ROOM_STATE', roomState())

    socket.emit('SYNC_PLAY', {
      serverTime: Date.now(),
      videoId: 'abc',
      startAt: 1_700_000_000_000,
      pausedAtPosition: 0,
    })
    expect(client.getSnapshot().room?.isPlaying).toBe(true)

    socket.emit('SYNC_PAUSE', { serverTime: Date.now(), pausedAtPosition: 42 })
    expect(client.getSnapshot().room?.isPlaying).toBe(false)
    expect(client.getSnapshot().room?.pausedAtPosition).toBe(42)

    socket.emit('QUEUE_SYNC', { serverTime: Date.now(), queue: [] })
    expect(client.getSnapshot().room?.queue).toEqual([])
    client.disconnect()
  })

  it('sends play then seek to resume at a position', async () => {
    const { client, socket } = await connectClient()
    socket.emit('ROOM_STATE', roomState())

    client.sendPlay(track, 30)

    const payloads = socket.payloads()
    expect(payloads[0]).toEqual({
      event: 'HOST_PLAY',
      data: { trackId: 't1', videoId: 'abc', pausedAtPosition: 30 },
    })
    expect(payloads[1]).toEqual({ event: 'HOST_SEEK', data: { position: 30 } })
    client.disconnect()
  })

  it('keeps commands usable when detached from the client', async () => {
    const { client, socket } = await connectClient()
    // useRoomSocket hands these out as plain functions.
    const { sendSettings, sendAddTrack } = client
    expect(sendSettings({ mode: 'PARTY' })).toBe(true)
    expect(sendAddTrack({ title: 'One More Time', artist: 'Daft Punk' })).toBe(true)
    expect(socket.payloads().map((m) => m.event)).toEqual(['UPDATE_ROOM_SETTINGS', 'ADD_TRACK'])
    client.disconnect()
  })

  it('sends nothing while the socket is not open', async () => {
    const client = new RoomClient()
    expect(client.sendPause(12)).toBe(false)
    expect(client.sendAddTrack({ title: 'X', artist: 'Y' })).toBe(false)
  })

  it('reports a kick when the server closes with 4403', async () => {
    const { client, socket } = await connectClient()
    socket.serverClose(4403)

    expect(client.getSnapshot().status).toBe('closed')
    expect(client.getSnapshot().closeReason).toBe('kicked')
  })

  it('surfaces a dissolved room', async () => {
    const { client, socket } = await connectClient()
    socket.emit('room_closed', { serverTime: Date.now(), code: 'ABC123' })

    expect(client.getSnapshot().status).toBe('closed')
    expect(client.getSnapshot().closeReason).toBe('room-closed')
  })

  it('keeps the user id of a participant who joins', async () => {
    const { client, socket } = await connectClient()
    socket.emit('ROOM_STATE', roomState())
    socket.emit('participant_joined', {
      serverTime: Date.now(),
      username: 'Grace',
      role: 'guest',
      userId: 'user_grace',
    })
    expect(client.getSnapshot().room?.participants).toContainEqual(
      expect.objectContaining({ username: 'Grace', userId: 'user_grace' }),
    )
    client.disconnect()
  })

  it('exposes a refused command so the page can explain it', async () => {
    const { client, socket } = await connectClient()
    socket.emit('ERROR', { serverTime: Date.now(), action: 'ADD_TRACK', code: 'TRACK_NOT_FOUND' })
    expect(client.getSnapshot().error).toMatchObject({ action: 'ADD_TRACK', code: 'TRACK_NOT_FOUND' })
    expect(client.getSnapshot().status).toBe('connected')
    client.disconnect()
  })

  it('retries a dropped connection and gives up after five attempts', async () => {
    vi.useFakeTimers()
    const client = new RoomClient()
    client.connect('ABC123', tokenSource)
    await vi.advanceTimersByTimeAsync(0)
    const first = FakeSocket.instances[0]
    first.open()

    let current = first
    current.serverClose(1006)
    expect(client.getSnapshot().status).toBe('reconnecting')

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await vi.advanceTimersByTimeAsync(6_000)
      const next = FakeSocket.instances.at(-1)
      expect(next).toBeDefined()
      expect(next).not.toBe(current)
      next?.serverClose(1006)
      current = next as FakeSocket
    }

    expect(client.getSnapshot().status).toBe('closed')
    expect(client.getSnapshot().closeReason).toBe('lost')
  })

  it('stops retrying once disconnected on purpose', async () => {
    vi.useFakeTimers()
    const client = new RoomClient()
    client.connect('ABC123', tokenSource)
    await vi.advanceTimersByTimeAsync(0)
    const socket = FakeSocket.instances[0]
    socket.open()

    client.disconnect()
    await vi.advanceTimersByTimeAsync(20_000)

    expect(FakeSocket.instances).toHaveLength(1)
    expect(client.getSnapshot().status).toBe('idle')
  })
})
