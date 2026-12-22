import { useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { Logo } from './Logo'
import type { PlaybackMode } from '../context/app-context'

type RoomHeaderProps = {
  name: string
  code: string
  playback: PlaybackMode
  /** The participants control, rendered in the header's people slot. */
  people: ReactNode
  canDissolve: boolean
  onCopy: () => void
  /** Shown only where the header carries the add button (wide screens). */
  onAdd?: () => void
  onLeave: () => void
  onDissolve: () => void
}

const MODES: Array<{ mode: PlaybackMode; label: string }> = [
  { mode: 'remote', label: 'Remote' },
  { mode: 'in-person', label: 'Présentiel' },
]

export function RoomHeader({
  name,
  code,
  playback,
  people,
  canDissolve,
  onCopy,
  onAdd,
  onLeave,
  onDissolve,
}: RoomHeaderProps) {
  const [confirming, setConfirming] = useState(false)

  const handleDissolve = () => {
    if (!confirming) {
      setConfirming(true)
      return
    }
    setConfirming(false)
    onDissolve()
  }

  return (
    <header className="room-head">
      <div className="rh-brand">
        <Logo />
      </div>

      <div className="rh-id">
        <h1>{name}</h1>
        <button
          className="code-chip"
          aria-label="Copier le code de la Room"
          title="Copier le code"
          onClick={onCopy}
        >
          {code}
        </button>
      </div>

      {/* The mode is set when the room is created: shown, not switchable. */}
      <p className="seg mode">
        <span className="sr-only">Mode d’écoute :</span>
        {MODES.map((option) => (
          <span key={option.mode} className={option.mode === playback ? 'on' : undefined}>
            {option.mode === playback ? `[ ${option.label} ]` : option.label}
          </span>
        ))}
      </p>

      <div className="rh-people">{people}</div>

      <div className="rh-acts">
        {onAdd && (
          <button className="btn primary" onClick={onAdd}>
            <Icon name="plus" />
            Ajouter un titre
          </button>
        )}
        {canDissolve ? (
          <button
            className={confirming ? 'btn danger' : 'btn'}
            aria-label="Dissoudre la Room"
            onClick={handleDissolve}
            onBlur={() => setConfirming(false)}
          >
            <Icon name="exit" />
            {confirming ? 'Confirmer ?' : 'Dissoudre'}
          </button>
        ) : (
          <button className="btn" aria-label="Quitter la Room" onClick={onLeave}>
            <Icon name="exit" />
            Quitter
          </button>
        )}
      </div>
    </header>
  )
}
