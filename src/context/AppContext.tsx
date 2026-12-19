import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useAuth, useUser } from '@clerk/react'
import {
  createRoom as createRoomRequest,
  deleteRoom,
  getRoom,
  joinRoom as joinRoomRequest,
  leaveRoom as leaveRoomRequest,
  transferHost as transferHostRequest,
} from '../api/rooms'
import { useRoomSocket } from '../hooks/useRoomSocket'
import { AppContext, userFromClerkUser } from './app-context'
import type { PlaybackMode, Room, Screen, User } from './app-context'

const COLORS = ['#3b3d40', '#244cff', '#6a6b6d', '#8a8b8d', '#a5a6a8', '#c2c3c5']

function colorFor(id: string) {
  let hash = 0
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[hash % COLORS.length]
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { isSignedIn, getToken } = useAuth()
  const { user: clerkUser } = useUser()
  const [room, setRoom] = useState<Room | null>(null)
  const pendingModeRef = useRef<PlaybackMode | null>(null)

  // The signed-in profile is derived from Clerk, so signing in or out
  // navigates immediately without a one-shot initialisation.
  const user: User | null =
    isSignedIn && clerkUser
      ? {
          ...userFromClerkUser(clerkUser),
          color: colorFor(clerkUser.id),
        }
      : null
  const userId = user?.id ?? null
  const screen: Screen = !user ? 'login' : room ? 'room' : 'home'

  const roomSocket = useRoomSocket(user && room ? room.code : null, getToken)
  const { room: liveRoom, status, sendSettings } = roomSocket

  // Apply the mode picked when the room was created, as soon as the host's
  // socket is connected. Joining a room never overrides its current mode.
  useEffect(() => {
    const pending = pendingModeRef.current
    if (!pending || status !== 'connected' || !liveRoom || !userId) return
    if (liveRoom.hostId !== userId) {
      pendingModeRef.current = null
      return
    }
    const mode = pending === 'remote' ? 'REMOTE' : 'PARTY'
    const playerUserId = mode === 'PARTY' ? userId : null
    if (liveRoom.mode === mode && liveRoom.playerUserId === playerUserId) {
      pendingModeRef.current = null
      return
    }
    if (sendSettings({ mode, playerUserId })) pendingModeRef.current = null
  }, [liveRoom, status, userId, sendSettings])

  const createRoom = useCallback(
    async (playback: PlaybackMode) => {
      const token = await getToken()
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      const summary = await createRoomRequest(token, `Room de ${user?.name ?? 'Tunely'}`)
      pendingModeRef.current = playback
      setRoom({ code: summary.code, name: summary.name, playback })
    },
    [getToken, user?.name],
  )

  const joinRoom = useCallback(
    async (code: string) => {
      const token = await getToken()
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      await joinRoomRequest(token, code)
      const detail = await getRoom(token, code).catch(() => null)
      setRoom({ code, name: detail?.name ?? 'Tunely', playback: 'in-person' })
    },
    [getToken],
  )

  const leaveRoom = useCallback(async () => {
    if (!room) return
    const token = await getToken()
    try {
      if (token) await leaveRoomRequest(token, room.code)
    } finally {
      setRoom(null)
    }
  }, [getToken, room])

  const clearRoom = useCallback(() => {
    setRoom(null)
  }, [])

  const dissolveRoom = useCallback(async () => {
    if (!room) return
    const token = await getToken()
    if (!token) throw new Error('Session expirée, reconnectez-vous.')
    await deleteRoom(token, room.code)
    setRoom(null)
  }, [getToken, room])

  const transferHost = useCallback(
    async (username: string) => {
      if (!room) return
      const token = await getToken()
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      await transferHostRequest(token, room.code, username)
    },
    [getToken, room],
  )

  return (
    <AppContext.Provider
      value={{
        screen,
        user,
        userId,
        room,
        roomSocket,
        createRoom,
        joinRoom,
        leaveRoom,
        clearRoom,
        dissolveRoom,
        transferHost,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}
