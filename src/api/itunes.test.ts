import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchITunes } from './itunes'

afterEach(() => {
  vi.unstubAllGlobals()
})

function jsonResponse(body: unknown, ok = true) {
  return {
    ok,
    json: async () => body,
  } as Response
}

describe('searchITunes', () => {
  it('keeps valid results and drops malformed ones', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          results: [
            {
              trackName: '505',
              artistName: 'Arctic Monkeys',
              trackTimeMillis: 253_000,
              artworkUrl100: 'https://img/100x100bb.jpg',
              trackId: 42,
            },
            { trackName: 'Broken' },
          ],
        }),
      ),
    )

    expect(await searchITunes('505')).toEqual([
      {
        id: 42,
        title: '505',
        artist: 'Arctic Monkeys',
        duration: 253,
        art: 'https://img/600x600bb.jpg',
      },
    ])
  })

  it('rejects HTTP failures so callers can fall back to manual entry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({}, false)))
    await expect(searchITunes('anything')).rejects.toThrow('iTunes search failed')
  })
})
