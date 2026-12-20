import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Stage } from './Stage'

const track = { title: '505', artist: 'Arctic Monkeys', duration: 253, gradient: '' }

describe('Stage', () => {
  it('lets a guest vote to skip and shows the tally', async () => {
    const user = userEvent.setup()
    const onVoteSkip = vi.fn()
    render(
      <Stage
        track={track}
        time={10}
        playing
        listeners={3}
        readOnly
        skipVotes={{ count: 2, required: 3 }}
        onTogglePlay={vi.fn()}
        onSeek={vi.fn()}
        onVoteSkip={onVoteSkip}
      />,
    )

    expect(screen.getByText('2/3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lecture / pause' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Passer/ }))
    expect(onVoteSkip).toHaveBeenCalledOnce()
  })

  it('gives the host play and skip controls', async () => {
    const user = userEvent.setup()
    const onTogglePlay = vi.fn()
    const onSkip = vi.fn()
    render(
      <Stage
        track={track}
        time={10}
        playing
        listeners={3}
        canTogglePlayback
        onTogglePlay={onTogglePlay}
        onSeek={vi.fn()}
        onSkip={onSkip}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Lecture / pause' }))
    await user.click(screen.getByRole('button', { name: 'Passer la chanson' }))
    expect(onTogglePlay).toHaveBeenCalledOnce()
    expect(onSkip).toHaveBeenCalledOnce()
  })
})
