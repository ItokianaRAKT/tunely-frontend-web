import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Participant } from '../data/participants'
import type { PlaybackMode } from '../context/app-context'

type ParticipantsProps = {
  participants: Participant[]
  hostId: string
  playback: PlaybackMode
  speakerId: string
  viewerId: string
  canNameHost: boolean
  canKick?: boolean
  onNameHost: (id: string) => void
  onDelegate: (id: string) => void
  onKick?: (id: string) => void
}

const SHOWN = 5

/** Overlapping avatars that open the member list with the host's actions. */
export function Participants({
  participants,
  hostId,
  playback,
  speakerId,
  viewerId,
  canNameHost,
  canKick = false,
  onNameHost,
  onDelegate,
  onKick,
}: ParticipantsProps) {
  const [listOpen, setListOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!listOpen) return
    const closeOnOutside = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setListOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setListOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [listOpen])

  return (
    <div className="ppl" ref={wrapRef}>
      <button
        className="av"
        aria-expanded={listOpen}
        aria-controls="plist"
        aria-label="Voir la liste des participants"
        onClick={() => setListOpen((value) => !value)}
      >
        {participants.slice(0, SHOWN).map((person) => (
          <span
            key={person.id}
            className={person.id === hostId ? 'host' : undefined}
            style={{ '--c': person.color } as CSSProperties}
          >
            {person.initials}
          </span>
        ))}
        {participants.length > SHOWN && (
          <span className="more">+{participants.length - SHOWN}</span>
        )}
      </button>
      <span className="chip listening">{participants.length} à l’écoute</span>
      <ul className="plist" id="plist" hidden={!listOpen}>
        {participants.map((person) => {
          const isViewerHost = hostId === viewerId
          const viewerHoldsLecture = speakerId === viewerId
          const inPerson = playback === 'in-person'
          const reclaim =
            inPerson && isViewerHost && speakerId !== hostId && person.id === hostId
          const handBack =
            inPerson && viewerHoldsLecture && !isViewerHost && person.id === viewerId
          const give =
            inPerson &&
            isViewerHost &&
            person.id !== speakerId &&
            person.id !== hostId
          const nominate = person.id !== hostId && canNameHost
          const kick =
            canKick && !!person.username && person.id !== hostId && person.id !== viewerId
          return (
            <li key={person.id}>
              <span
                className="pi"
                style={{ '--c': person.color } as CSSProperties}
              >
                {person.initials}
              </span>
              <span className="pn">
                <b>{person.name}</b>
                {person.id === viewerId && <small>vous</small>}
              </span>
              {person.id === hostId && <span className="pbadge">Hôte</span>}
              {inPerson && person.id === speakerId && (
                <span className="pbadge lecture">Lecture</span>
              )}
              {(reclaim || handBack || give || nominate || kick) && (
                <span className="pacts">
                  {reclaim && (
                    <button
                      className="nominate"
                      onClick={() => onDelegate(person.id)}
                    >
                      Reprendre la lecture
                    </button>
                  )}
                  {handBack && (
                    <button
                      className="nominate"
                      onClick={() => onDelegate(hostId)}
                    >
                      Rendre la lecture
                    </button>
                  )}
                  {give && (
                    <button
                      className="nominate"
                      onClick={() => onDelegate(person.id)}
                    >
                      Donner la lecture
                    </button>
                  )}
                  {nominate && (
                    <button
                      className="nominate"
                      onClick={() => onNameHost(person.id)}
                    >
                      Nommer hôte
                    </button>
                  )}
                  {kick && (
                    <button
                      className="nominate"
                      onClick={() => onKick?.(person.id)}
                    >
                      Virer
                    </button>
                  )}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
