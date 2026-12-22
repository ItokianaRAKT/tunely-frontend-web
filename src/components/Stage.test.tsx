import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Stage } from './Stage'

const track = { title: '505', artist: 'Arctic Monkeys', duration: 253, gradient: '' }

describe('Stage', () => {
  it('gives a guest no playback controls', async () => {
    const user = userEvent.setup()
    const onSeek = vi.fn()
    render(
      <Stage
        track={track}
        time={10}
        playing
        listeners={3}
        readOnly
        onTogglePlay={vi.fn()}
        onSeek={onSeek}
      />,
    )

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    const bar = screen.getByRole('slider')
    await user.pointer({ keys: '[MouseLeft]', target: bar })
    bar.focus()
    await user.keyboard('{ArrowRight}')
    expect(onSeek).not.toHaveBeenCalled()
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
