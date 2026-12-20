import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useYouTubePlayer } from './useYouTubePlayer'
import type { RoomState } from '../types/ws'

const TICK_MS = 250
const DRIFT_MS = 4000
const DRIFT_TOLERANCE = 1.5

type PlayerOptions = {
  state: RoomState | null
  /** Milliseconds to add to `Date.now()` to get the server clock. */
  clockOffset: number
  /** False on a phone that must stay silent (PARTY mode, another speaker). */
  shouldPlayAudio: boolean
  /** Host only: called when the local YouTube player reaches the end. */
  onEnded?: () => void
  onError?: () => void
  onPlayBlocked?: () => void
}

/**
 * Server-driven playback.
 *
 * The room state is the only source of truth: the displayed position is
 * derived from the server's `startAt` / `pausedAtPosition` and the estimated
 * clock offset. The YouTube player only executes that position.
 */
export function usePlayer({
  state,
  clockOffset,
  shouldPlayAudio,
  onEnded,
  onError,
  onPlayBlocked,
}: PlayerOptions) {
  const track = state?.currentTrack ?? null
  const [now, setNow] = useState(() => Date.now())
  const [youtubeDurations, setYoutubeDurations] = useState<Record<string, number>>({})
  const trackIdRef = useRef<string | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  useLayoutEffect(() => {
    trackIdRef.current = track?.id ?? null
  })

  const handleTick = useCallback((_time: number, duration: number) => {
    const id = trackIdRef.current
    if (!id || duration <= 0) return
    setYoutubeDurations((current) =>
      Math.abs((current[id] ?? 0) - duration) > 1 ? { ...current, [id]: duration } : current,
    )
  }, [])

  const yt = useYouTubePlayer({
    enabled: shouldPlayAudio && !!track?.videoId,
    onTick: handleTick,
    onEnded: () => onEnded?.(),
    onError: () => onError?.(),
    onPlayingChange: () => undefined,
    onPlayBlocked: () => onPlayBlocked?.(),
  })

  const serverPosition =
    state?.isPlaying && state.startAt != null
      ? (now + clockOffset - state.startAt) / 1000
      : (state?.pausedAtPosition ?? 0)

  // The loaded video's own length wins: a clip can outlast the release iTunes reports.
  const duration = track ? (youtubeDurations[track.id] ?? track.durationSeconds) : 0

  const time = useMemo(() => {
    const position = Math.max(0, serverPosition)
    return duration > 0 ? Math.min(position, duration) : position
  }, [duration, serverPosition])

  const lastCuedRef = useRef<string | null>(null)

  // Load the current video, then follow the server's play / pause / position.
  useEffect(() => {
    const videoId = track?.videoId
    if (!yt) return
    if (!videoId) {
      lastCuedRef.current = null
      yt.pause()
      return
    }
    if (lastCuedRef.current !== videoId) {
      lastCuedRef.current = videoId
      yt.cue(videoId)
    }
    if (state?.isPlaying && state.startAt != null) {
      const target = Math.max(0, (Date.now() + clockOffset - state.startAt) / 1000)
      if (Math.abs(yt.getCurrentTime() - target) > 1) yt.seek(target)
      yt.play()
      return
    }
    yt.pause()
    yt.seek(state?.pausedAtPosition ?? 0)
  }, [
    yt,
    track?.videoId,
    state?.isPlaying,
    state?.startAt,
    state?.pausedAtPosition,
    clockOffset,
  ])

  // Correct slow drift while a track plays without restarting it.
  useEffect(() => {
    if (!yt || !state?.isPlaying || state.startAt == null) return undefined
    const startAt = state.startAt
    const id = window.setInterval(() => {
      const target = Math.max(0, (Date.now() + clockOffset - startAt) / 1000)
      if (Math.abs(yt.getCurrentTime() - target) > DRIFT_TOLERANCE) yt.seek(target)
    }, DRIFT_MS)
    return () => window.clearInterval(id)
  }, [yt, state?.isPlaying, state?.startAt, clockOffset])

  return {
    track,
    time,
    duration,
    playing: state?.isPlaying ?? false,
    /** A user gesture may be needed to let the browser play audio. */
    resumeAudio: yt ? yt.play : undefined,
  }
}
