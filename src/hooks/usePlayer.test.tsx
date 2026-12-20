import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePlayer } from './usePlayer'
import type { RoomState } from '../types/ws'

const yt = vi.hoisted(() => ({
  cue: vi.fn(),
  play: vi.fn(),
  pause: vi.fn(),
  seek: vi.fn(),
  getCurrentTime: vi.fn(() => 0),
}))
const ytOptions = vi.hoisted(() => ({
  onTick: (() => {}) as (time: number, duration: number) => void,
}))

vi.mock('./useYouTubePlayer', () => ({
  useYouTubePlayer: (options: typeof ytOptions) => {
    ytOptions.onTick = options.onTick
    return yt
  },
}))

const track = {
  id: 't1',
  title: '505',
  artist: 'Arctic Monkeys',
  videoId: 'abc',
  artworkUrl: null,
  durationSeconds: 253,
  score: 0,
}

function makeState(overrides: Partial<RoomState> = {}): RoomState {
  return {
    serverTime: Date.now(),
    code: 'ABC123',
    id: 1,
    hostId: 'u1',
    playerUserId: 'u1',
    mode: 'PARTY',
    isPlaying: false,
    startAt: null,
    pausedAtPosition: 0,
    currentTrack: track,
    queue: [track],
    participants: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('usePlayer', () => {
  it('follows the server clock when the room is playing', async () => {
    const { result } = renderHook(() =>
      usePlayer({
        state: makeState({ isPlaying: true, startAt: Date.now() - 10_000 }),
        clockOffset: 0,
        shouldPlayAudio: true,
      }),
    )

    await waitFor(() => expect(yt.cue).toHaveBeenCalledWith('abc'))
    expect(yt.play).toHaveBeenCalled()
    expect(yt.seek).toHaveBeenCalled()
    const [seekTarget] = yt.seek.mock.calls[0]
    expect(seekTarget).toBeGreaterThan(9)
    expect(seekTarget).toBeLessThan(12)
    expect(result.current.time).toBeGreaterThan(9)
    expect(result.current.time).toBeLessThan(12)
  })

  it('prefers the length of the YouTube video over the release length', () => {
    const { result } = renderHook(() =>
      usePlayer({ state: makeState(), clockOffset: 0, shouldPlayAudio: true }),
    )
    expect(result.current.duration).toBe(253)

    // A music video longer than the album version must not be cut at 4:13.
    act(() => ytOptions.onTick(0, 290))
    expect(result.current.duration).toBe(290)
  })

  it('parks the player at the paused position', () => {
    const { result } = renderHook(() =>
      usePlayer({
        state: makeState({ pausedAtPosition: 42 }),
        clockOffset: 0,
        shouldPlayAudio: true,
      }),
    )

    expect(yt.pause).toHaveBeenCalled()
    expect(yt.seek).toHaveBeenCalledWith(42)
    expect(result.current.time).toBe(42)
  })
})
