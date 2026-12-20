import { useMemo, useRef } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { Icon } from './Icon'
import { Artwork } from './Artwork'
import type { Track } from '../data/tracks'

type StageProps = {
  track?: Track
  time: number
  playing: boolean
  /** Server score of the current track. */
  score?: number
  listeners: number
  upcoming?: Track
  readOnly?: boolean
  canTogglePlayback?: boolean
  /** Host may start the queue even when nothing is playing yet. */
  canStart?: boolean
  banner?: string
  skipVotes?: { count: number; required: number } | null
  onTogglePlay: () => void
  onSeek: (seconds: number) => void
  onSkip?: () => void
  /** Guests ask to skip; the server counts the votes. */
  onVoteSkip?: () => void
}

const WAVE_BARS = 72

function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)}:${`0${total % 60}`.slice(-2)}`
}

/** Decorative frequency line, stable for a given track title. */
function waveHeights(seed: string) {
  let hash = 7
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return Array.from({ length: WAVE_BARS }, (_, i) => {
    const wobble = Math.sin(i * 0.55 + (hash % 13)) * Math.sin(i * 0.17 + (hash % 7))
    return 0.18 + 0.82 * Math.abs(wobble)
  })
}

export function Stage({
  track,
  time,
  playing,
  score = 0,
  listeners,
  upcoming,
  readOnly = false,
  canTogglePlayback = false,
  canStart = false,
  banner,
  skipVotes = null,
  onTogglePlay,
  onSeek,
  onSkip,
  onVoteSkip,
}: StageProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const progress = track && track.duration > 0 ? Math.min(1, time / track.duration) : 0
  const wave = useMemo(() => waveHeights(track?.title ?? ''), [track?.title])

  const seekFromPointer = (clientX: number) => {
    if (readOnly || !track) return
    const rect = barRef.current?.getBoundingClientRect()
    if (!rect) return
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    onSeek(ratio * track.duration)
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (readOnly) return
    event.currentTarget.setPointerCapture(event.pointerId)
    seekFromPointer(event.clientX)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (readOnly) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      seekFromPointer(event.clientX)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (readOnly || !track) return
    const deltas: Record<string, number> = {
      ArrowRight: 5,
      ArrowLeft: -5,
      ArrowUp: 5,
      ArrowDown: -5,
    }
    const delta = deltas[event.key]
    if (delta === undefined) return
    event.preventDefault()
    onSeek(Math.max(0, Math.min(track.duration, time + delta)))
  }

  const minutes = track ? Math.ceil((track.duration - time) / 60) : 0
  const eta = minutes <= 0 ? 'bientôt' : `dans ${minutes} min`

  return (
    <section className="card stage" aria-label="En cours de lecture">
      <div className="np">
        <div className="cover" style={{ '--g': track?.gradient } as CSSProperties}>
          <Artwork src={track?.art} />
        </div>
        <div className="np-meta">
          {track ? (
            <>
              <h2>{track.title}</h2>
              <p className="np-artist">{track.artist}</p>
              <p className="np-time">
                {formatTime(time)} / {formatTime(track.duration)}
              </p>
              <span className="chip np-state">
                <i className={playing ? 'pulse' : undefined} aria-hidden="true" />
                {playing ? 'En cours · synchronisé' : 'En pause'}
              </span>
            </>
          ) : (
            <>
              <h2>Rien en cours</h2>
              <p className="np-artist">Ajoutez un titre à la file pour lancer la session</p>
            </>
          )}
        </div>
      </div>

      {banner && (
        <p className="guest-tag">
          <Icon name="users" />
          {banner}
        </p>
      )}

      {track && (
        <div className="progress">
          <div
            className={readOnly ? 'bar ro' : 'bar'}
            ref={barRef}
            role="slider"
            tabIndex={readOnly ? -1 : 0}
            aria-label="Progression"
            aria-readonly={readOnly}
            aria-valuemin={0}
            aria-valuemax={track.duration}
            aria-valuenow={Math.floor(time)}
            aria-valuetext={`${formatTime(time)} sur ${formatTime(track.duration)}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onKeyDown={handleKeyDown}
            style={{ '--p': progress } as CSSProperties}
          >
            <svg className="wave" viewBox={`0 0 ${WAVE_BARS * 4} 40`} preserveAspectRatio="none" aria-hidden="true">
              {wave.map((height, i) => (
                <rect
                  key={i}
                  x={i * 4 + 1}
                  y={20 - height * 18}
                  width="2"
                  height={height * 36}
                  rx="1"
                  className={i / WAVE_BARS < progress ? 'played' : undefined}
                />
              ))}
            </svg>
            <div className="tr" />
            <div className="fl" />
            <div className="kn" />
          </div>
          <div className="times">
            <span>{formatTime(time)}</span>
            <span>{formatTime(track.duration)}</span>
          </div>
        </div>
      )}

      {(canTogglePlayback && (track || canStart)) || (!canTogglePlayback && track && onVoteSkip) ? (
        <div className="ctl">
          {canTogglePlayback ? (
            <>
              <button
                className="pp"
                aria-label={track ? 'Lecture / pause' : 'Lancer la lecture'}
                onClick={onTogglePlay}
              >
                {track && playing ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="6" y="4" width="4" height="16" rx="1" />
                    <rect x="14" y="4" width="4" height="16" rx="1" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </button>
              {track && onSkip && (
                <button className="round" aria-label="Passer la chanson" onClick={onSkip}>
                  <Icon name="skip" />
                </button>
              )}
            </>
          ) : (
            <button className="btn vote-skip" onClick={onVoteSkip}>
              <Icon name="skip" />
              Passer
              {skipVotes && (
                <span className="tally">
                  {skipVotes.count}/{skipVotes.required}
                </span>
              )}
            </button>
          )}
        </div>
      ) : null}

      <footer className="stage-foot">
        <span className="next">
          {upcoming ? (
            <>
              <b>Ensuite</b> {upcoming.title} — {upcoming.artist}
              {track && <time> · {eta}</time>}
            </>
          ) : (
            <>
              <b>Ensuite</b> {track ? 'aucune suite dans la file' : 'file vide'}
            </>
          )}
        </span>
        <span className="stats">
          {track && <span className="chip">▲ {score} vote{Math.abs(score) > 1 ? 's' : ''}</span>}
          <span className="chip">{listeners} à l’écoute</span>
        </span>
      </footer>
    </section>
  )
}
