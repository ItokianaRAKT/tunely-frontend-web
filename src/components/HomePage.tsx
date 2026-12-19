import { useState } from 'react'
import type { FormEvent } from 'react'
import { UserButton } from '@clerk/react'
import { Icon } from './Icon'
import { ModeChoiceDialog } from './ModeChoiceDialog'
import { errorMessage } from '../api/rooms'
import { useApp } from '../context/app-context'

const CODE_LENGTH = 6
const CODE_PATTERN = /^[A-Z0-9]{6}$/

export function HomePage() {
  const { user, createRoom, joinRoom } = useApp()
  const [joinCode, setJoinCode] = useState('')
  const [creating, setCreating] = useState(false)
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

  const handleCreate = async (playback: 'remote' | 'in-person') => {
    setCreating(false)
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

  return (
    <div className="home">
      <header className="home-head">
        <div className="home-greeting">
          <div>
            <h1>
              Bonjour, <b>{user?.name}</b>
            </h1>
            <p>Prêt à écouter ensemble ?</p>
          </div>
        </div>
        <div className="home-actions">
          <UserButton />
          <button
            className="btn primary create-room"
            onClick={() => {
              setError(null)
              setCreating(true)
            }}
            disabled={busy}
          >
            <Icon name="plus" style={{ width: 16, height: 16 }} />
            Créer une Room
          </button>
        </div>
      </header>

      <section className="home-section">
        <div className="section-head">
          <h2>Rejoindre une Room</h2>
        </div>
        <form onSubmit={handleJoin} className="join-form">
          <input
            type="text"
            value={joinCode}
            onChange={(event) => {
              setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
              setError(null)
            }}
            placeholder="Code (ex: ABC123)"
            maxLength={CODE_LENGTH}
            autoComplete="off"
            aria-label="Code de la Room"
            disabled={busy}
          />
          <button
            type="submit"
            className="btn"
            disabled={busy || joinCode.length !== CODE_LENGTH}
          >
            {busy ? 'Connexion…' : 'Rejoindre'}
          </button>
        </form>
        {error && (
          <p className="join-err" role="alert">
            {error}
          </p>
        )}
      </section>

      <ModeChoiceDialog
        open={creating}
        onClose={() => setCreating(false)}
        onChoose={handleCreate}
      />
    </div>
  )
}
