import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RoomPage } from './RoomPage'
import type { AppContextValue } from '../context/app-context'
import type { RoomState } from '../types/ws'

const mocks = vi.hoisted(() => ({
  sendPlay: vi.fn(() => true),
  hostId: 'u1' as string,
}))

vi.mock('../context/app-context', () => ({
  useApp: () => ({
    screen: 'room',
    user: { id: 'u1', name: 'Ada', initials: 'AL', color: '#000' },
    userId: 'u1',
    room: { code: 'ABC123', name: 'Room', playback: 'remote' },
    roomSocket: {
      error: null,
      room: {
        serverTime: Date.now(),
        code: 'ABC123',
        id: 1,
        hostId: mocks.hostId,
        playerUserId: mocks.hostId,
        mode: 'REMOTE',
        isPlaying: false,
        startAt: null,
        pausedAtPosition: 0,
        currentTrack: null,
        queue: [
          {
            id: 't1',
            title: '505',
            artist: 'Arctic Monkeys',
            videoId: 'abc',
            artworkUrl: null,
            durationSeconds: 253,
            score: 0,
          },
        ],
        participants: [],
      } satisfies RoomState,
      status: 'connected',
      closeReason: null,
      clockOffset: 0,
      skipVotes: null,
      sendPlay: mocks.sendPlay,
      sendPause: vi.fn(),
      sendSeek: vi.fn(),
      sendHostSkip: vi.fn(),
      sendVoteSkip: vi.fn(),
      sendAddTrack: vi.fn(),
      sendVote: vi.fn(),
      sendRemoveTrack: vi.fn(),
      sendKick: vi.fn(),
      sendSettings: vi.fn(),
    },
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    leaveRoom: vi.fn(),
    clearRoom: vi.fn(),
    dissolveRoom: vi.fn(),
    transferHost: vi.fn(),
  } satisfies AppContextValue),
}))

vi.mock('../hooks/usePlayer', () => ({
  usePlayer: () => ({
    track: null,
    time: 0,
    duration: 253,
    playing: false,
    resumeAudio: undefined,
  }),
}))

vi.mock('./Icon', () => ({ Icon: () => null, IconSprite: () => null }))
vi.mock('./RoomHeader', () => ({ RoomHeader: () => null }))
vi.mock('./QueuePanel', () => ({ QueuePanel: () => null }))
vi.mock('./Participants', () => ({ Participants: () => null }))
vi.mock('./AddTrackDialog', () => ({ AddTrackDialog: () => null }))
vi.mock('./Stage', () => ({
  Stage: ({
    canTogglePlayback,
    onTogglePlay,
  }: {
    canTogglePlayback?: boolean
    onTogglePlay: () => void
  }) =>
    canTogglePlayback ? <button onClick={onTogglePlay}>play</button> : null,
}))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.hostId = 'u1'
})

describe('RoomPage', () => {
  it('lets the host start the first queued track', async () => {
    const user = userEvent.setup()
    render(<RoomPage />)

    await user.click(screen.getByRole('button', { name: 'play' }))

    expect(mocks.sendPlay).toHaveBeenCalledWith(
      expect.objectContaining({ id: 't1', title: '505' }),
      0,
    )
  })

  it('hides playback controls from a guest', () => {
    mocks.hostId = 'other'
    render(<RoomPage />)

    expect(screen.queryByRole('button', { name: 'play' })).not.toBeInTheDocument()
  })
})
