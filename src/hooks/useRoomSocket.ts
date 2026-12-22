import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { RoomClient } from './roomClient'

/**
 * Subscribe to a live room. `null` keeps the connection closed.
 *
 * The socket itself lives in `RoomClient`; this hook only wires the room code
 * and the Clerk token getter, so no React state is updated while an effect
 * body runs.
 */
export function useRoomSocket(
  code: string | null,
  getToken: () => Promise<string | null>,
) {
  const client = useMemo(() => new RoomClient(), [])
  const getTokenRef = useRef(getToken)
  const state = useSyncExternalStore(client.subscribe, client.getSnapshot)

  useEffect(() => {
    getTokenRef.current = getToken
  }, [getToken])

  useEffect(() => {
    if (!code) {
      client.disconnect()
      return undefined
    }
    client.connect(code, () => getTokenRef.current())
    return () => client.disconnect()
  }, [client, code])

  return {
    ...state,
    sendPlay: client.sendPlay,
    sendPause: client.sendPause,
    sendSeek: client.sendSeek,
    sendHostSkip: client.sendHostSkip,
    sendTrackDuration: client.sendTrackDuration,
    sendVoteSkip: client.sendVoteSkip,
    sendAddTrack: client.sendAddTrack,
    sendVote: client.sendVote,
    sendRemoveTrack: client.sendRemoveTrack,
    sendKick: client.sendKick,
    sendSettings: client.sendSettings,
  }
}

export type RoomSocketApi = ReturnType<typeof useRoomSocket>
