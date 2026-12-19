import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AddTrackDialog } from './AddTrackDialog'

type Result = {
  id: number
  title: string
  artist: string
  duration: number
  art?: string
}

const search = vi.hoisted(() =>
  vi.fn(async (): Promise<Result[]> => []),
)

vi.mock('../api/itunes', () => ({ searchITunes: search }))

const onAdd = vi.fn()

function renderDialog() {
  render(<AddTrackDialog open onClose={vi.fn()} onAdd={onAdd} />)
}

beforeEach(() => {
  vi.clearAllMocks()
  search.mockResolvedValue([])
})

describe('AddTrackDialog', () => {
  it('adds the official duration and artwork of a picked result', async () => {
    const user = userEvent.setup()
    search.mockResolvedValue([
      {
        id: 1,
        title: 'Sweater Weather',
        artist: 'The Neighbourhood',
        duration: 240,
        art: 'https://img/cover.jpg',
      },
    ])
    renderDialog()

    await user.type(screen.getByLabelText('Titre'), 'Sweat')
    await user.click(
      await screen.findByRole('button', { name: /Sweater Weather/ }, { timeout: 2000 }),
    )
    fireEvent.submit(screen.getByRole('button', { name: 'Ajouter à la file' }).closest('form')!)

    expect(onAdd).toHaveBeenCalledWith({
      title: 'Sweater Weather',
      artist: 'The Neighbourhood',
      duration: 240,
      art: 'https://img/cover.jpg',
    })
  })

  it('falls back to manual entry when iTunes has no match', async () => {
    const user = userEvent.setup()
    renderDialog()

    await user.type(screen.getByLabelText('Titre'), 'Chanson bizarre')
    await user.type(screen.getByLabelText('Artiste'), 'Inconnu')
    fireEvent.submit(screen.getByRole('button', { name: 'Ajouter à la file' }).closest('form')!)

    expect(onAdd).toHaveBeenCalledWith({
      title: 'Chanson bizarre',
      artist: 'Inconnu',
      duration: undefined,
      art: undefined,
    })
  })
})
