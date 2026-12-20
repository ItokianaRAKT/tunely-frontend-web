import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProvider } from './AppContext'
import { useApp } from './app-context'

const mocks = vi.hoisted(() => ({
  getToken: vi.fn(async () => 'jwt'),
  isSignedIn: true,
  clerkUser: {
    id: 'u1',
    firstName: 'Ada',
    lastName: 'Lovelace',
    fullName: 'Ada Lovelace',
  },
  socket: {
    hostId: 'u1',
    mode: 'PARTY' as string,
    playerUserId: 'u1' as string | null,
    status: 'connected',
  },
  createRoom: vi.fn(async () => ({
    id: 1,
    name: 'Room de Ada',
    code: 'ABC123',
    is_active: true,
    created_by: 1,
  })),
  joinRoom: vi.fn(async () => ({ alreadyMember: false })),
  getRoom: vi.fn(async () => ({
    id: 1,
    name: 'Room partagée',
    code: 'ABC123',
    is_active: true,
    created_by: 1,
    participants: [],
  })),
  leaveRoom: vi.fn(async () => ({})),
  deleteRoom: vi.fn(async () => ({})),
  transferHost: vi.fn(async () => ({})),
  sendSettings: vi.fn(() => true),
}))

vi.mock('@clerk/react', () => ({
  useAuth: () => ({ isSignedIn: mocks.isSignedIn, getToken: mocks.getToken }),
  useUser: () => ({ user: mocks.clerkUser }),
}))

vi.mock('../api/rooms', () => ({
  createRoom: mocks.createRoom,
  joinRoom: mocks.joinRoom,
  getRoom: mocks.getRoom,
  leaveRoom: mocks.leaveRoom,
  deleteRoom: mocks.deleteRoom,
  transferHost: mocks.transferHost,
}))

vi.mock('../hooks/useRoomSocket', () => ({
  useRoomSocket: (code: string | null) => ({
    room: code ? mocks.socket : null,
    status: code ? mocks.socket.status : 'idle',
    sendSettings: mocks.sendSettings,
  }),
}))

function Probe() {
  const { screen, user, room, createRoom, joinRoom, clearRoom } = useApp()
  return (
    <div>
      <output data-testid="screen">{screen}</output>
      <output data-testid="user">{user?.name ?? ''}</output>
      <output data-testid="room">{room ? `${room.code}:${room.name}` : ''}</output>
      <button onClick={() => void createRoom('remote')}>create remote</button>
      <button onClick={() => void createRoom('in-person')}>create in-person</button>
      <button onClick={() => void joinRoom('ABC123')}>join</button>
      <button onClick={clearRoom}>home</button>
    </div>
  )
}

function renderApp() {
  return render(
    <AppProvider>
      <Probe />
    </AppProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  mocks.clerkUser = { ...mocks.clerkUser, id: 'u1' }
  mocks.isSignedIn = true
  mocks.socket.mode = 'PARTY'
  mocks.socket.playerUserId = 'u1'
})

describe('AppProvider', () => {
  it('moves from login to home once Clerk reports a user', () => {
    mocks.isSignedIn = false
    const { rerender } = renderApp()
    expect(screen.getByTestId('screen')).toHaveTextContent('login')

    mocks.isSignedIn = true
    rerender(
      <AppProvider>
        <Probe />
      </AppProvider>,
    )
    expect(screen.getByTestId('screen')).toHaveTextContent('home')
    expect(screen.getByTestId('user')).toHaveTextContent('Ada Lovelace')
  })

  it('sends the chosen remote mode when the host socket is connected', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(screen.getByRole('button', { name: 'create remote' }))

    await waitFor(() =>
      expect(mocks.sendSettings).toHaveBeenCalledWith({
        mode: 'REMOTE',
        playerUserId: null,
      }),
    )
    expect(screen.getByTestId('room')).toHaveTextContent('ABC123:Room de Ada')
  })

  it('makes the host the speaker in in-person mode', async () => {
    const user = userEvent.setup()
    mocks.socket.mode = 'REMOTE'
    mocks.socket.playerUserId = null
    renderApp()

    await user.click(screen.getByRole('button', { name: 'create in-person' }))

    await waitFor(() =>
      expect(mocks.sendSettings).toHaveBeenCalledWith({
        mode: 'PARTY',
        playerUserId: 'u1',
      }),
    )
  })

  it('joins a room with the Clerk token and uses the server name', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(screen.getByRole('button', { name: 'join' }))

    await waitFor(() =>
      expect(screen.getByTestId('room')).toHaveTextContent('ABC123:Room partagée'),
    )
    expect(mocks.joinRoom).toHaveBeenCalledWith('jwt', 'ABC123')
    expect(mocks.getRoom).toHaveBeenCalledWith('jwt', 'ABC123')
  })
  it('stays in the room after a page reload', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp()
    await user.click(screen.getByRole('button', { name: 'join' }))
    await waitFor(() => expect(screen.getByTestId('screen')).toHaveTextContent('room'))

    unmount()
    renderApp()

    expect(screen.getByTestId('screen')).toHaveTextContent('room')
    expect(screen.getByTestId('room')).toHaveTextContent('ABC123:Room partagée')
  })

  it('forgets the room once the user goes back home', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp()
    await user.click(screen.getByRole('button', { name: 'join' }))
    await waitFor(() => expect(screen.getByTestId('screen')).toHaveTextContent('room'))
    await user.click(screen.getByRole('button', { name: 'home' }))

    unmount()
    renderApp()

    expect(screen.getByTestId('screen')).toHaveTextContent('home')
  })

  it("does not restore another account's room", async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp()
    await user.click(screen.getByRole('button', { name: 'join' }))
    await waitFor(() => expect(screen.getByTestId('screen')).toHaveTextContent('room'))

    unmount()
    mocks.clerkUser = { ...mocks.clerkUser, id: 'u2' }
    renderApp()

    expect(screen.getByTestId('screen')).toHaveTextContent('home')
  })
})
