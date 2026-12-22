import type { CSSProperties } from 'react'
import { Icon } from './Icon'
import { Artwork } from './Artwork'

export type Vote = 'up' | 'down'

type QueueTrackLike = {
  id: string
  title: string
  artist: string
  duration?: number
  art?: string
  gradient?: string
  score?: number
}

type QueuePanelProps = {
  tracks: QueueTrackLike[]
  currentIndex: number
  votes: Record<string, Vote>
  canAdd?: boolean
  canRemove?: boolean
  onVote: (trackId: string, vote: Vote) => void
  onAdd: () => void
  onRemove?: (trackId: string) => void
}

export function QueuePanel({
  tracks,
  currentIndex,
  votes,
  canAdd = true,
  canRemove = false,
  onVote,
  onAdd,
  onRemove,
}: QueuePanelProps) {
  const upcoming = tracks.length - (currentIndex >= 0 && tracks.length > 0 ? currentIndex + 1 : 0)

  return (
    <section className="card queue" aria-labelledby="queue-title">
      <header className="q-head">
        <h2 id="queue-title">File collective</h2>
        <span className="chip">
          {upcoming} à venir
        </span>
        {canAdd && (
          <button className="btn primary" onClick={onAdd}>
            <Icon name="plus" />
            Ajouter
          </button>
        )}
      </header>
      <ol className="ql">
        {tracks.length === 0 && (
          <li className="qempty">File vide · ajoutez un titre pour commencer</li>
        )}
        {tracks.map((track, index) => {
          const score = track.score ?? 0
          const current = index === currentIndex
          return (
            <li key={track.id} className="row" aria-current={current ? 'true' : undefined}>
              <span className="q-num">
                {current ? (
                  <span className="eq" aria-label="En cours">
                    <s />
                    <s />
                    <s />
                  </span>
                ) : (
                  String(index + 1).padStart(2, '0')
                )}
              </span>
              <span
                className="th"
                style={{
                  '--g': track.gradient ?? 'linear-gradient(135deg,#e2dfd6,#18191b)',
                } as CSSProperties}
              >
                <Artwork src={track.art} />
              </span>
              <span className="meta">
                <b>{track.title}</b>
                <small>{track.artist}</small>
              </span>
              <span className="q-acts">
                <button
                  className="vote-up"
                  aria-label={`Voter pour ${track.title}`}
                  aria-pressed={votes[track.id] === 'up'}
                  onClick={() => onVote(track.id, 'up')}
                >
                  <Icon name="up" />
                  <span aria-label={`Score ${score}`}>
                    {score > 0 ? '+' : ''}
                    {score}
                  </span>
                </button>
                <button
                  className="vote-down"
                  aria-label={`Voter contre ${track.title}`}
                  aria-pressed={votes[track.id] === 'down'}
                  onClick={() => onVote(track.id, 'down')}
                >
                  <Icon name="down" />
                </button>
                {canRemove && onRemove && !current && (
                  <button
                    className="rm"
                    aria-label={`Retirer ${track.title} de la file`}
                    onClick={() => onRemove(track.id)}
                  >
                    <Icon name="trash" />
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
