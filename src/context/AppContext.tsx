import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
import { userFromClerkUser, useAppStore } from './app-context'
import type { PlaybackMode, Room, Screen, User } from './app-context'

const COLORS = ['#3b3d40', '#244cff', '#6a6b6d', '#8a8b8d', '#a5a6a8', '#c2c3c5']

const ROOM_KEY = 'tunely.room'

/** The room this account was in, so a page reload lands back in it. */
function loadRoom(userId: string): Room | null {
  try {
    const saved = JSON.parse(localStorage.getItem(ROOM_KEY) ?? 'null') as {
      userId?: unknown
      room?: Partial<Room>
    } | null
    const room = saved?.room
    if (saved?.userId !== userId || typeof room?.code !== 'string') return null
    return {
      code: room.code,
      name: typeof room.name === 'string' ? room.name : 'Tunely',
      playback: room.playback === 'remote' ? 'remote' : 'in-person',
    }
  } catch {
    return null
  }
}

function saveRoom(userId: string | null, room: Room | null) {
  try {
    if (userId && room) localStorage.setItem(ROOM_KEY, JSON.stringify({ userId, room }))
    else localStorage.removeItem(ROOM_KEY)
  } catch {
    // Storage unavailable (private mode): the room just won't survive a reload.
  }
}

function colorFor(id: string) {
  let hash = 0
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[hash % COLORS.length]
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { isSignedIn, getToken } = useAuth()
  const { user: clerkUser } = useUser()
  // undefined = nothing chosen in this page yet, so the saved room applies.
  const [chosenRoom, setChosenRoom] = useState<Room | null | undefined>(undefined)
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
  const savedRoom = useMemo(() => (userId ? loadRoom(userId) : null), [userId])
  const room = chosenRoom === undefined ? savedRoom : chosenRoom
  const setRoom = useCallback(
    (next: Room | null) => {
      setChosenRoom(next)
      saveRoom(userId, next)
    },
    [userId],
  )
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
    [getToken, setRoom, user?.name],
  )

  const joinRoom = useCallback(
    async (code: string) => {
      const token = await getToken()
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      await joinRoomRequest(token, code)
      const detail = await getRoom(token, code).catch(() => null)
      setRoom({ code, name: detail?.name ?? 'Tunely', playback: 'in-person' })
    },
    [getToken, setRoom],
  )

  const leaveRoom = useCallback(async () => {
    if (!room) return
    const token = await getToken()
    try {
      if (token) await leaveRoomRequest(token, room.code)
    } finally {
      setRoom(null)
    }
  }, [getToken, room, setRoom])

  const clearRoom = useCallback(() => {
    setRoom(null)
  }, [setRoom])

  const dissolveRoom = useCallback(async () => {
    if (!room) return
    const token = await getToken()
    if (!token) throw new Error('Session expirée, reconnectez-vous.')
    await deleteRoom(token, room.code)
    setRoom(null)
  }, [getToken, room, setRoom])

  const transferHost = useCallback(
    async (username: string) => {
      if (!room) return
      const token = await getToken()
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      await transferHostRequest(token, room.code, username)
    },
    [getToken, room],
  )

  useLayoutEffect(() => {
    useAppStore.setState({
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
    })
  })

  return <>{children}</>
}
