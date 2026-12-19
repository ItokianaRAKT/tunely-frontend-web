import { describe, expect, it } from 'vitest'
import { parseRoomState, parseServerMessage } from './ws'

const frame = (event: string, data: Record<string, unknown>) =>
  JSON.stringify({ event, data })

const track = {
  id: 't1',
  title: '505',
  artist: 'Arctic Monkeys',
  videoId: 'abc',
  artworkUrl: 'https://img/cover.jpg',
  durationSeconds: 253,
  score: 2,
}

describe('parseServerMessage', () => {
  it('parses a full ROOM_STATE', () => {
    const event = parseServerMessage(
      frame('ROOM_STATE', {
        serverTime: 1_700_000_000_000,
        code: 'ABC123',
        id: 7,
        hostId: 'user_host',
        playerUserId: 'user_host',
        mode: 'REMOTE',
        isPlaying: true,
        startAt: 1_700_000_000_000,
        pausedAtPosition: 12,
        currentTrack: track,
        queue: [track],
        participants: [
          { id: 1, username: 'host', role: 'host', userId: 'user_host' },
        ],
      }),
    )

    expect(event?.event).toBe('ROOM_STATE')
    if (event?.event !== 'ROOM_STATE') throw new Error('unexpected event')
    expect(event.data.code).toBe('ABC123')
    expect(event.data.mode).toBe('REMOTE')
    expect(event.data.currentTrack?.id).toBe('t1')
    expect(event.data.queue).toHaveLength(1)
    expect(event.data.participants[0].userId).toBe('user_host')
  })

  it('defaults missing fields instead of crashing', () => {
    const state = parseRoomState({ code: 'ZZZ999' })
    expect(state).not.toBeNull()
    expect(state?.mode).toBe('PARTY')
    expect(state?.isPlaying).toBe(false)
    expect(state?.startAt).toBeNull()
    expect(state?.queue).toEqual([])
    expect(state?.participants).toEqual([])
  })

  it('filters invalid entries and falls back on unknown enum values', () => {
    const state = parseRoomState({
      code: 'ABC123',
      mode: 'UNKNOWN',
      participants: [
        { id: 1, username: 'host', role: 'host', userId: 'user_host' },
        { id: 2, username: '' },
        'not a participant',
      ],
      queue: [track, { id: '' }],
    })

    expect(state?.mode).toBe('PARTY')
    expect(state?.participants).toHaveLength(1)
    expect(state?.queue).toHaveLength(1)
  })

  it('rejects frames without a usable room code', () => {
    expect(parseServerMessage(frame('ROOM_STATE', { id: 3 }))).toBeNull()
    expect(parseServerMessage('not json')).toBeNull()
    expect(parseServerMessage('[]')).toBeNull()
    expect(parseServerMessage(frame('UNKNOWN_EVENT', {}))).toBeNull()
  })

  it('maps lowercase broadcast events', () => {
    const closed = parseServerMessage(frame('room_closed', { code: 'ABC123' }))
    expect(closed).toEqual({
      event: 'room_closed',
      data: { serverTime: expect.any(Number), code: 'ABC123' },
    })

    const kicked = parseServerMessage(frame('participant_kicked', { username: 'bob' }))
    expect(kicked?.event).toBe('participant_kicked')
  })

  it('keeps unneeded events as `other` so the clock can still be sampled', () => {
    const event = parseServerMessage(
      frame('track_added', { serverTime: 42, trackId: 't2' }),
    )
    expect(event).toEqual({ event: 'other', data: { serverTime: 42, trackId: 't2' } })
  })
})
