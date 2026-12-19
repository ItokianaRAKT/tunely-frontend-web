import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { QueuePanel, type Vote } from './QueuePanel'

const tracks = [
  { id: 't1', title: 'Sweater Weather', artist: 'The Neighbourhood', duration: 240, score: 3 },
  { id: 't2', title: '505', artist: 'Arctic Monkeys', duration: 253, score: -1 },
]

function renderQueue(
  props: Partial<Parameters<typeof QueuePanel>[0]> = {},
  callbacks: {
    onVote?: (id: string, vote: Vote) => void
    onVoteSkip?: () => void
    onAdd?: () => void
    onRemove?: (id: string) => void
    onQuit?: () => void
  } = {},
) {
  render(
    <QueuePanel
      tracks={tracks}
      currentIndex={0}
      votes={{}}
      participantCount={2}
      open
      onToggle={vi.fn()}
      onVote={callbacks.onVote ?? vi.fn()}
      onVoteSkip={callbacks.onVoteSkip ?? vi.fn()}
      onAdd={callbacks.onAdd ?? vi.fn()}
      onRemove={callbacks.onRemove}
      onQuit={callbacks.onQuit ?? vi.fn()}
      {...props}
    />,
  )
}

describe('QueuePanel', () => {
  it('shows the aggregate score coming from the server', () => {
    renderQueue()
    expect(screen.getByLabelText('Score 3')).toHaveTextContent('+3')
    expect(screen.getByLabelText('Score -1')).toHaveTextContent('-1')
  })

  it('lets a guest open the add-track dialog', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    renderQueue({}, { onAdd })

    await user.click(screen.getByRole('button', { name: /Ajouter/ }))
    expect(onAdd).toHaveBeenCalledOnce()
  })

  it('hides the add button when adding is not allowed', () => {
    renderQueue({ canAdd: false })
    expect(screen.queryByRole('button', { name: /Ajouter/ })).not.toBeInTheDocument()
  })

  it('sends a like vote for a track', async () => {
    const user = userEvent.setup()
    const onVote = vi.fn()
    renderQueue({}, { onVote })

    await user.click(screen.getByText('505'))
    await user.click(screen.getByRole('button', { name: 'Voter pour 505' }))

    expect(onVote).toHaveBeenCalledWith('t2', 'up')
  })

  it('only offers removal to the host, and never on the current track', async () => {
    const user = userEvent.setup()
    const onRemove = vi.fn()
    const { unmount } = render(
      <QueuePanel
        tracks={tracks}
        currentIndex={0}
        votes={{}}
        participantCount={2}
        canRemove
        canQuit={false}
        open
        onToggle={vi.fn()}
        onVote={vi.fn()}
        onVoteSkip={vi.fn()}
        onAdd={vi.fn()}
        onRemove={onRemove}
        onQuit={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: /Quitter la Room/ })).toBeDisabled()

    await user.click(screen.getByText('Sweater Weather'))
    expect(
      screen.queryByRole('button', { name: 'Retirer Sweater Weather de la file' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByText('505'))
    await user.click(screen.getByRole('button', { name: 'Retirer 505 de la file' }))
    expect(onRemove).toHaveBeenCalledWith('t2')
    unmount()
  })

  it('shows the voice-skip tally and casts a vote', async () => {
    const user = userEvent.setup()
    const onVoteSkip = vi.fn()
    renderQueue(
      { skipVotes: { count: 2, required: 3 } },
      { onVoteSkip },
    )

    expect(screen.getByText('2/3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Passer/ }))
    expect(onVoteSkip).toHaveBeenCalledOnce()
  })

  it('explains an empty queue', () => {
    renderQueue({ tracks: [] })
    expect(screen.getByText(/File vide/)).toBeInTheDocument()
  })
})
