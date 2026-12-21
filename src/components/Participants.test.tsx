import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Participants } from './Participants'
import type { Participant } from '../data/participants'

const participants: Participant[] = [
  { id: 'host', name: 'Host', initials: 'HO', color: '#000', username: 'host' },
  { id: 'u2', name: 'Léo', initials: 'LR', color: '#244cff', username: 'leo' },
]

function renderParticipants(overrides: Record<string, unknown> = {}) {
  const callbacks = {
    onNameHost: vi.fn(),
    onDelegate: vi.fn(),
    onKick: vi.fn(),
  }
  render(
    <Participants
      participants={participants}
      hostId="host"
      playback="in-person"
      speakerId="host"
      viewerId="host"
      canNameHost
      canKick
      {...callbacks}
      {...overrides}
    />,
  )
  return callbacks
}

describe('Participants', () => {
  it('lets the host delegate playback, transfer ownership and kick', async () => {
    const user = userEvent.setup()
    const callbacks = renderParticipants()

    await user.click(screen.getByRole('button', { name: 'Voir la liste des participants' }))
    await user.click(screen.getByRole('button', { name: 'Donner la lecture' }))
    await user.click(screen.getByRole('button', { name: 'Nommer hôte' }))
    await user.click(screen.getByRole('button', { name: 'Virer' }))

    expect(callbacks.onDelegate).toHaveBeenCalledWith('u2')
    expect(callbacks.onNameHost).toHaveBeenCalledWith('u2')
    expect(callbacks.onKick).toHaveBeenCalledWith('u2')
  })

  it('shows no management actions to a guest', async () => {
    const user = userEvent.setup()
    renderParticipants({
      viewerId: 'u2',
      canNameHost: false,
      canKick: false,
    })

    await user.click(screen.getByRole('button', { name: 'Voir la liste des participants' }))

    expect(screen.getByText('vous')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nommer hôte' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Virer' })).not.toBeInTheDocument()
  })
})
