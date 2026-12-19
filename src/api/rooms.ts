/**
 * REST calls to the Tunely API (`/rooms/*`).
 *
 * The browser only talks HTTP for room lifecycle (create, join, leave,
 * transfer, delete). Live room state, queue and playback go through the
 * WebSocket — see `useRoomSocket`.
 */

const DEFAULT_API_URL = 'http://localhost:8000'

function trimTrailingSlash(url: string) {
  return url.replace(/\/+$/, '')
}

export const API_URL = trimTrailingSlash(
  (import.meta.env.VITE_API_URL as string | undefined) || DEFAULT_API_URL,
)

/** WebSocket origin: explicit `VITE_WS_URL`, otherwise derived from the API. */
export const WS_URL = trimTrailingSlash(
  (import.meta.env.VITE_WS_URL as string | undefined) || API_URL.replace(/^http/, 'ws'),
)

export function roomSocketUrl(code: string): string {
  return `${WS_URL}/rooms/${encodeURIComponent(code)}/ws`
}

export type RoomSummary = {
  id: number
  name: string
  code: string
  is_active: boolean
  created_by: number | null
}

export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

function detailFrom(body: unknown): string {
  if (typeof body !== 'object' || body === null) return ''
  const detail = (body as { detail?: unknown }).detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((item) =>
        typeof item === 'object' && item !== null && typeof (item as { msg?: unknown }).msg === 'string'
          ? (item as { msg: string }).msg
          : '',
      )
      .filter(Boolean)
      .join(', ')
  }
  return ''
}

async function request<T>(
  path: string,
  token: string | null,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  if (!token) throw new ApiError(401, 'Session expirée, reconnectez-vous.')

  const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
  if (init.body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  } catch {
    throw new ApiError(0, 'Serveur injoignable.')
  }

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    throw new ApiError(response.status, detailFrom(body) || `Erreur ${response.status}.`)
  }

  return (await response.json().catch(() => null)) as T
}

export function createRoom(token: string | null, name: string): Promise<RoomSummary> {
  return request<RoomSummary>('/rooms/', token, { method: 'POST', body: { name } })
}

export function getRoom(
  token: string | null,
  code: string,
): Promise<RoomSummary & { participants: Array<{ id: number; username: string; role: string }> }> {
  return request(`/rooms/${encodeURIComponent(code)}`, token)
}

/**
 * Join a room. The backend answers 409 when the account is already a
 * participant, which is a success for our purposes.
 */
export async function joinRoom(
  token: string | null,
  code: string,
): Promise<{ alreadyMember: boolean }> {
  try {
    await request(`/rooms/${encodeURIComponent(code)}/join`, token, { method: 'POST' })
    return { alreadyMember: false }
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) return { alreadyMember: true }
    throw error
  }
}

export function leaveRoom(token: string | null, code: string): Promise<unknown> {
  return request(`/rooms/${encodeURIComponent(code)}/leave`, token, { method: 'POST' })
}

export function transferHost(
  token: string | null,
  code: string,
  username: string,
): Promise<unknown> {
  return request(`/rooms/${encodeURIComponent(code)}/transfer`, token, {
    method: 'POST',
    body: { username },
  })
}

export function deleteRoom(token: string | null, code: string): Promise<unknown> {
  return request(`/rooms/${encodeURIComponent(code)}`, token, { method: 'DELETE' })
}

/** Turn an API or network failure into one readable sentence. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return 'Serveur injoignable.'
    if (error.status === 401) return 'Session expirée, reconnectez-vous.'
    if (error.status === 403) return 'Action refusée par le serveur.'
    if (error.status === 404) return 'Room introuvable.'
    if (error.status === 409) return 'Vous êtes déjà dans cette Room.'
    return error.detail || `Erreur ${error.status}.`
  }
  return error instanceof Error ? error.message : 'Action impossible.'
}
