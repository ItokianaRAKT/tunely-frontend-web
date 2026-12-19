import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { HomePage } from './HomePage'
import { AppContext, type AppContextValue } from '../context/app-context'
import { ApiError } from '../api/rooms'

vi.mock('@clerk/react', () => ({ UserButton: () => null }))

function renderHome(overrides: Partial<AppContextValue> = {}) {
  const createRoom = vi.fn(async () => undefined)
  const joinRoom = vi.fn(async () => undefined)
  const value = {
    screen: 'home',
    user: { id: 'u1', name: 'Amara', initials: 'AM', color: '#000' },
    userId: 'u1',
    room: null,
    roomSocket: null as unknown as AppContextValue['roomSocket'],
    createRoom,
    joinRoom,
    leaveRoom: vi.fn(async () => undefined),
    clearRoom: vi.fn(),
    dissolveRoom: vi.fn(async () => undefined),
    transferHost: vi.fn(async () => undefined),
    ...overrides,
  } satisfies AppContextValue

  render(
    <AppContext.Provider value={value}>
      <HomePage />
    </AppContext.Provider>,
  )
  return { createRoom, joinRoom }
}

describe('HomePage', () => {
  it('greets the signed-in user', () => {
    renderHome()
    expect(screen.getByText('Amara')).toBeInTheDocument()
  })

  it('keeps the join button disabled until the code has six characters', async () => {
    const user = userEvent.setup()
    const { joinRoom } = renderHome()

    const input = screen.getByLabelText('Code de la Room')
    await user.type(input, 'ab3')

    expect(input).toHaveValue('AB3')
    expect(screen.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
    expect(joinRoom).not.toHaveBeenCalled()
  })

  it('joins with the upper-cased server code', async () => {
    const user = userEvent.setup()
    const { joinRoom } = renderHome()

    await user.type(screen.getByLabelText('Code de la Room'), 'abc123')
    await user.click(screen.getByRole('button', { name: 'Rejoindre' }))

    await waitFor(() => expect(joinRoom).toHaveBeenCalledWith('ABC123'))
  })

  it('shows the server message when the room does not exist', async () => {
    const user = userEvent.setup()
    const { joinRoom } = renderHome()
    joinRoom.mockRejectedValueOnce(new ApiError(404, 'Room not found'))

    await user.type(screen.getByLabelText('Code de la Room'), 'NOPE00')
    await user.click(screen.getByRole('button', { name: 'Rejoindre' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Room introuvable.')
  })

  it('creates a room with the chosen playback mode', async () => {
    const user = userEvent.setup()
    const { createRoom } = renderHome()

    await user.click(screen.getByRole('button', { name: /Créer une Room/ }))
    await user.click(screen.getByRole('button', { name: /Présentiel/ }))

    await waitFor(() => expect(createRoom).toHaveBeenCalledWith('in-person'))
  })
})
