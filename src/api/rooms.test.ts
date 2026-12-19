import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  API_URL,
  createRoom,
  errorMessage,
  joinRoom,
  roomSocketUrl,
  WS_URL,
} from './rooms'

afterEach(() => {
  vi.unstubAllGlobals()
})

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('rooms API client', () => {
  it('derives the WebSocket origin from the API URL', () => {
    expect(WS_URL.startsWith('ws')).toBe(true)
    expect(roomSocketUrl('ABC 123')).toBe(`${WS_URL}/rooms/ABC%20123/ws`)
  })

  it('sends the bearer token and the room name', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ id: 1, name: 'Room', code: 'ABC123', is_active: true, created_by: 1 }, 201),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(createRoom('jwt-token', 'Room')).resolves.toMatchObject({ code: 'ABC123' })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`${API_URL}/rooms/`)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-token')
    expect(JSON.parse(String(init.body))).toEqual({ name: 'Room' })
  })

  it('treats a 409 on join as already a member', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ detail: 'Already in this room' }, 409)),
    )
    await expect(joinRoom('jwt-token', 'ABC123')).resolves.toEqual({ alreadyMember: true })
  })

  it('rethrows other join failures with their status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ detail: 'Room not found' }, 404)),
    )
    await expect(joinRoom('jwt-token', 'NOPE00')).rejects.toMatchObject({
      status: 404,
      detail: 'Room not found',
    })
  })

  it('reports a network failure as status 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(createRoom('jwt-token', 'Room')).rejects.toMatchObject({ status: 0 })
  })
})

describe('errorMessage', () => {
  it.each([
    [0, 'Serveur injoignable.'],
    [401, 'Session expirée, reconnectez-vous.'],
    [403, 'Action refusée par le serveur.'],
    [404, 'Room introuvable.'],
    [409, 'Vous êtes déjà dans cette Room.'],
  ])('maps HTTP %i', (status, message) => {
    expect(errorMessage(new ApiError(status, 'raw'))).toBe(message)
  })

  it('falls back to the server detail then to a generic message', () => {
    expect(errorMessage(new ApiError(500, 'Boom'))).toBe('Boom')
    expect(errorMessage(new Error('Network down'))).toBe('Network down')
    expect(errorMessage('nope')).toBe('Action impossible.')
  })
})
