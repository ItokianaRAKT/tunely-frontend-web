import { z } from 'zod'

/**
 * iTunes Search API client.
 *
 * The endpoint answers with `access-control-allow-origin: *`, so the browser
 * calls it directly. It is only used to turn what the user typed into the
 * official title, artist, duration and square artwork of a real release,
 * which the room then relies on to pick the right YouTube video.
 */

const SEARCH_URL = 'https://itunes.apple.com/search'
const LIMIT = 12

export type ITunesTrack = {
  id: number
  title: string
  artist: string
  /** Official length in whole seconds (from trackTimeMillis). */
  duration: number
  /** Square artwork upscaled to 600x600. */
  art?: string
}

const resultSchema = z.object({
  trackName: z.string().trim().min(1),
  artistName: z.string().trim().min(1),
  trackTimeMillis: z.number().finite().positive(),
  artworkUrl100: z.string().url().catch(''),
  trackId: z.number().finite().catch(0),
})

const responseSchema = z.object({ results: z.array(z.unknown()).catch([]) })

function toTrack(raw: unknown, index: number): ITunesTrack | null {
  const result = resultSchema.safeParse(raw)
  if (!result.success) return null
  const item = result.data
  const art = item.artworkUrl100.replace('100x100bb', '600x600bb') || undefined

  return {
    id: item.trackId || index,
    title: item.trackName,
    artist: item.artistName,
    duration: Math.round(item.trackTimeMillis / 1000),
    art,
  }
}

/**
 * Search official songs on iTunes. Rejects on network or HTTP failures so
 * callers can fall back to manual entry; an empty array means "no match".
 */
export async function searchITunes(
  term: string,
  signal?: AbortSignal,
): Promise<ITunesTrack[]> {
  const params = new URLSearchParams({ term, entity: 'song', limit: String(LIMIT) })
  const response = await fetch(`${SEARCH_URL}?${params.toString()}`, { signal })
  if (!response.ok) throw new Error(`iTunes search failed: ${response.status}`)

  const parsed = responseSchema.safeParse(await response.json())
  if (!parsed.success) return []

  const tracks: ITunesTrack[] = []
  for (const [index, raw] of parsed.data.results.entries()) {
    const track = toTrack(raw, index)
    if (track) tracks.push(track)
  }
  return tracks
}
