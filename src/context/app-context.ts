import { create } from 'zustand'
import { RoomClient } from '../hooks/roomClient'
import type { RoomSocketApi } from '../hooks/useRoomSocket'
import type { Participant } from '../data/participants'

export type Screen = 'login' | 'home' | 'room'

/** UI names for the backend room modes (REMOTE / PARTY). */
export type PlaybackMode = 'remote' | 'in-person'

export type User = {
  id: string
  name: string
  initials: string
  color: string
}

/** The room this session is attached to; live details come from the socket. */
export type Room = {
  code: string
  name: string
  playback: PlaybackMode
}

export type AppContextValue = {
  screen: Screen
  user: User | null
  userId: string | null
  room: Room | null
  roomSocket: RoomSocketApi
  createRoom: (playback: PlaybackMode) => Promise<void>
  joinRoom: (code: string) => Promise<void>
  leaveRoom: () => Promise<void>
  clearRoom: () => void
  dissolveRoom: () => Promise<void>
  transferHost: (username: string) => Promise<void>
}

const idleClient = new RoomClient()

/** Placeholder used before the app syncs Clerk and the room socket. */
const idleSocket: RoomSocketApi = {
  status: 'idle',
  closeReason: null,
  clockOffset: 0,
  room: null,
  skipVotes: null,
  error: null,
  sendPlay: idleClient.sendPlay.bind(idleClient),
  sendPause: idleClient.sendPause.bind(idleClient),
  sendSeek: idleClient.sendSeek.bind(idleClient),
  sendHostSkip: idleClient.sendHostSkip.bind(idleClient),
  sendVoteSkip: idleClient.sendVoteSkip.bind(idleClient),
  sendAddTrack: idleClient.sendAddTrack.bind(idleClient),
  sendVote: idleClient.sendVote.bind(idleClient),
  sendRemoveTrack: idleClient.sendRemoveTrack.bind(idleClient),
  sendKick: idleClient.sendKick.bind(idleClient),
  sendSettings: idleClient.sendSettings.bind(idleClient),
}

export const useAppStore = create<AppContextValue>(() => ({
  screen: 'login',
  user: null,
  userId: null,
  room: null,
  roomSocket: idleSocket,
  createRoom: async () => {},
  joinRoom: async () => {},
  leaveRoom: async () => {},
  clearRoom: () => {},
  dissolveRoom: async () => {},
  transferHost: async () => {},
}))

export function useApp() {
  return useAppStore()
}

/**
 * Build the local `User` shape from a Clerk `User` object.
 * The app only needs a friendly display name, initials, a stable color,
 * and the unique Clerk user id for room ownership / permissions.
 */
export function userFromClerkUser(user: {
  id: string
  firstName: string | null
  lastName: string | null
  fullName: string | null
}): User {
  const full = user.fullName || `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()
  const name = full || user.id
  const parts = name.trim().split(/\s+/)
  const initials =
    parts.length > 1
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : parts[0].slice(0, 2).toUpperCase()
  return {
    id: user.id,
    name,
    initials,
    color: '#000000',
  }
}

/** Participants as rendered by the room UI. */
export type DisplayParticipant = Participant & {
  /** Backend username, always present (used for kick / host transfer). */
  username?: string
}
