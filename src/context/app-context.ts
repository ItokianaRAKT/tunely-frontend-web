import { createContext, useContext } from 'react'
import type { Participant } from '../data/participants'
import type { RoomSocketApi } from '../hooks/useRoomSocket'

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

export const AppContext = createContext<AppContextValue | null>(null)

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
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
