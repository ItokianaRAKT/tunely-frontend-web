import type { Page } from '@playwright/test'

const roomState = {
  serverTime: Date.now(),
  code: 'ABC123',
  id: 1,
  hostId: 'host',
  playerUserId: 'host',
  mode: 'REMOTE',
  isPlaying: false,
  startAt: null,
  pausedAtPosition: 0,
  currentTrack: {
    id: 't1',
    title: '505',
    artist: 'Arctic Monkeys',
    videoId: '',
    artworkUrl: null,
    durationSeconds: 253,
    score: 0,
  },
  queue: [
    {
      id: 't1',
      title: '505',
      artist: 'Arctic Monkeys',
      videoId: '',
      artworkUrl: null,
      durationSeconds: 253,
      score: 0,
    },
    {
      id: 't2',
      title: 'Midnight City',
      artist: 'M83',
      videoId: '',
      artworkUrl: null,
      durationSeconds: 243,
      score: 0,
    },
  ],
  participants: [{ id: 1, username: 'tester', role: 'host', userId: 'host' }],
}

/** Stub the room lifecycle HTTP calls and feed a fixed live state over a fake socket. */
export async function mockRoomBackend(page: Page) {
  await page.route('**/rooms/**', async (route) => {
    const url = new URL(route.request().url())
    const created = route.request().method() === 'POST' && url.pathname === '/rooms/'
    await route.fulfill({
      status: created ? 201 : 200,
      contentType: 'application/json',
      body: JSON.stringify(
        created
          ? {
              id: 1,
              name: 'Room de test',
              code: 'ABC123',
              is_active: true,
              created_by: 1,
            }
          : {},
      ),
    })
  })

  await page.addInitScript((state: unknown) => {
    class FakeWebSocket {
      static OPEN = 1
      readyState = 0
      onopen: (() => void) | null = null
      onmessage: ((event: { data: string }) => void) | null = null
      onclose: ((event: { code: number }) => void) | null = null
      onerror: (() => void) | null = null

      constructor() {
        window.setTimeout(() => {
          this.readyState = FakeWebSocket.OPEN
          this.onopen?.()
          this.onmessage?.({
            data: JSON.stringify({ event: 'ROOM_STATE', data: state }),
          })
        }, 0)
      }

      send() {
        return true
      }

      close() {
        this.readyState = 3
      }
    }
    window.WebSocket = FakeWebSocket as unknown as typeof WebSocket
  }, roomState)
}
