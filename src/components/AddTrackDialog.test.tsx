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
    await user.click(screen.getByRole('button', { name: 'Ajouter 1 titre' }))

    expect(onAdd).toHaveBeenCalledWith([
      {
        title: 'Sweater Weather',
        artist: 'The Neighbourhood',
        duration: 240,
        art: 'https://img/cover.jpg',
      },
    ])
  })

  it('searches iTunes from the artist field alone', async () => {
    const user = userEvent.setup()
    search.mockResolvedValue([
      { id: 2, title: 'One More Time', artist: 'Daft Punk', duration: 320 },
    ])
    renderDialog()

    await user.type(screen.getByLabelText('Artiste'), 'Daft Punk')

    expect(
      await screen.findByRole('button', { name: /One More Time/ }, { timeout: 2000 }),
    ).toBeTruthy()
    expect(search).toHaveBeenLastCalledWith('Daft Punk', expect.anything())
  })

  it('combines title and artist in the iTunes query', async () => {
    const user = userEvent.setup()
    renderDialog()

    await user.type(screen.getByLabelText('Titre'), 'One More Time')
    await user.type(screen.getByLabelText('Artiste'), 'Daft Punk')

    await vi.waitFor(
      () => expect(search).toHaveBeenLastCalledWith('One More Time Daft Punk', expect.anything()),
      { timeout: 2000 },
    )
  })

  it('adds several picked results at once', async () => {
    const user = userEvent.setup()
    search.mockResolvedValue([
      { id: 1, title: 'One More Time', artist: 'Daft Punk', duration: 320 },
      { id: 2, title: 'Around the World', artist: 'Daft Punk', duration: 429 },
      { id: 3, title: 'Get Lucky', artist: 'Daft Punk', duration: 369 },
    ])
    renderDialog()

    await user.type(screen.getByLabelText('Artiste'), 'Daft Punk')
    await user.click(await screen.findByRole('button', { name: /One More Time/ }, { timeout: 2000 }))
    await user.click(screen.getByRole('button', { name: /Around the World/ }))
    await user.click(screen.getByRole('button', { name: /Get Lucky/ }))
    // Clicking a picked result again drops it.
    await user.click(screen.getByRole('button', { name: /Around the World/ }))
    await user.click(screen.getByRole('button', { name: 'Ajouter 2 titres' }))

    expect(onAdd).toHaveBeenCalledWith([
      { title: 'One More Time', artist: 'Daft Punk', duration: 320, art: undefined },
      { title: 'Get Lucky', artist: 'Daft Punk', duration: 369, art: undefined },
    ])
  })

  it('falls back to manual entry when iTunes has no match', async () => {
    const user = userEvent.setup()
    renderDialog()

    await user.type(screen.getByLabelText('Titre'), 'Chanson bizarre')
    await user.type(screen.getByLabelText('Artiste'), 'Inconnu')
    fireEvent.submit(screen.getByRole('button', { name: 'Ajouter à la file' }).closest('form')!)

    expect(onAdd).toHaveBeenCalledWith([
      { title: 'Chanson bizarre', artist: 'Inconnu', duration: undefined, art: undefined },
    ])
  })
})
