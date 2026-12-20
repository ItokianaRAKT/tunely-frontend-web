import { useState } from 'react'
import type { FormEvent } from 'react'
import { UserButton } from '@clerk/react'
import { Icon } from './Icon'
import { Logo } from './Logo'
import { errorMessage } from '../api/rooms'
import { useApp } from '../context/app-context'
import type { PlaybackMode } from '../context/app-context'

const CODE_LENGTH = 6
const CODE_PATTERN = /^[A-Z0-9]{6}$/
const CODE_PLACEHOLDER = 'ABC123'

const MODES: Array<{
  mode: PlaybackMode
  icon: 'broadcast' | 'speaker'
  label: string
  hint: string
}> = [
  {
    mode: 'remote',
    icon: 'broadcast',
    label: 'Remote',
    hint: 'Chaque téléphone joue la musique en temps réel.',
  },
  {
    mode: 'in-person',
    icon: 'speaker',
    label: 'Présentiel',
    hint: 'Un seul téléphone joue ; l’hôte peut déléguer la lecture.',
  },
]

export function HomePage() {
  const { user, createRoom, joinRoom } = useApp()
  const [joinCode, setJoinCode] = useState('')
  const [playback, setPlayback] = useState<PlaybackMode>('remote')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleJoin = async (event: FormEvent) => {
    event.preventDefault()
    const code = joinCode.replace(/[^A-Z0-9]/g, '')
    if (!CODE_PATTERN.test(code)) {
      setError(`Le code comporte ${CODE_LENGTH} lettres ou chiffres.`)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await joinRoom(code)
    } catch (joinError) {
      setError(errorMessage(joinError))
    } finally {
      setBusy(false)
    }
  }

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await createRoom(playback)
    } catch (createError) {
      setError(errorMessage(createError))
    } finally {
      setBusy(false)
    }
  }

  const modeHint = MODES.find((option) => option.mode === playback)?.hint

  return (
    <div className="page home">
      <header className="topbar">
        <Logo caption="Salles d’écoute collaboratives" />
        <div className="me">
          <UserButton />
          <span className="me-name">{user?.name}</span>
          <span className="live-dot" aria-hidden="true" />
        </div>
      </header>

      <main className="home-main">
        <section className="hero">
          <p className="eyebrow">Tunely lobby / choix de session</p>
          <h1>La musique, en bonne compagnie.</h1>
          <p>Réunissez-vous en temps réel. Votez pour les titres. Écoutez ensemble, où que vous soyez.</p>
        </section>

        <div className="lobby">
          <form className="card lobby-card create" onSubmit={handleCreate}>
            <p className="eyebrow">[ Nouvelle session ]</p>
            <h2>Créer une Room</h2>
            <p className="lead">Lancez votre session et invitez les autres.</p>

            <span className="label" id="mode-label">
              Mode d’écoute
            </span>
            <small className="field-hint">Comment tout le monde écoute ?</small>
            <div className="seg" role="radiogroup" aria-labelledby="mode-label">
              {MODES.map((option) => (
                <label key={option.mode}>
                  <input
                    type="radio"
                    name="playback"
                    className="sr-only"
                    checked={playback === option.mode}
                    onChange={() => setPlayback(option.mode)}
                  />
                  <Icon name={option.icon} />
                  {option.label}
                </label>
              ))}
            </div>
            <p className="field-hint">{modeHint}</p>

            <button type="submit" className="btn primary block" disabled={busy}>
              Créer une Room
              <Icon name="arrow" />
            </button>
          </form>

          <form className="card lobby-card join" onSubmit={handleJoin}>
            <p className="eyebrow ink">[ Entrer un code ]</p>
            <h2>Rejoindre une Room</h2>
            <p className="lead">Retrouvez une session déjà en cours.</p>

            <label className="label" htmlFor="join-code">
              Code de la Room
            </label>
            <div className="code-cells">
              <input
                id="join-code"
                type="text"
                value={joinCode}
                onChange={(event) => {
                  setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  setError(null)
                }}
                maxLength={CODE_LENGTH}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={busy}
              />
              {Array.from({ length: CODE_LENGTH }, (_, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={[
                    'cell',
                    joinCode[index] ? 'filled' : '',
                    index === Math.min(joinCode.length, CODE_LENGTH - 1) ? 'caret' : '',
                  ].join(' ')}
                >
                  {joinCode[index] ?? CODE_PLACEHOLDER[index]}
                </span>
              ))}
            </div>
            <small className="field-hint">{CODE_LENGTH} lettres ou chiffres, donnés par l’hôte.</small>

            <button
              type="submit"
              className="btn dark block"
              disabled={busy || joinCode.length !== CODE_LENGTH}
            >
              {busy ? 'Connexion…' : 'Rejoindre'}
              {!busy && <Icon name="arrow" />}
            </button>
          </form>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </main>

      <footer className="page-foot">Tunely web · Different people. One frequency.</footer>
    </div>
  )
}
