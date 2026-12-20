import { z } from 'zod'

/**
 * Wire contract of the Tunely API WebSocket (`/rooms/{code}/ws`).
 *
 * Every frame is `{ "event": string, "data": object }` and the server adds a
 * `serverTime` (epoch milliseconds) to every payload. Frames are validated
 * here so the rest of the app only sees typed values.
 */

export type RoomMode = 'PARTY' | 'REMOTE'

export type QueueTrack = {
  id: string
  title: string
  artist: string
  videoId: string | null
  artworkUrl: string | null
  durationSeconds: number
  /** Sum of the like (+1) and dislike (-1) votes. */
  score: number
}

export type RoomParticipant = {
  id: number
  username: string
  role: string
  /** Clerk user id of the participant's account. */
  userId: string | null
}

export type RoomState = {
  serverTime: number
  code: string
  id: number
  hostId: string | null
  playerUserId: string | null
  mode: RoomMode
  isPlaying: boolean
  startAt: number | null
  /** Playback position when paused, and the resume offset while playing. */
  pausedAtPosition: number
  currentTrack: QueueTrack | null
  /** The playing track first, then waiting tracks by score, then age. Played tracks are dropped. */
  queue: QueueTrack[]
  participants: RoomParticipant[]
}

export type SkipVotes = { count: number; required: number }

/** A command the server refused, sent only to its sender. */
export type CommandError = { action: string; code: string }

export type ServerEvent =
  | { event: 'ROOM_STATE'; data: RoomState }
  | { event: 'SYNC_PLAY'; data: { serverTime: number; videoId: string; startAt: number; pausedAtPosition: number } }
  | { event: 'SYNC_PAUSE'; data: { serverTime: number; pausedAtPosition: number } }
  | { event: 'QUEUE_SYNC'; data: { serverTime: number; queue: QueueTrack[] } }
  | { event: 'SKIP_VOTES_UPDATE'; data: { serverTime: number; count: number; required: number } }
  | {
      event: 'ROOM_SETTINGS_UPDATED'
      data: { serverTime: number; mode: RoomMode; playerUserId: string | null }
    }
  | {
      event: 'participant_joined'
      data: { serverTime: number; username: string; role: string; userId: string | null }
    }
  | { event: 'participant_left'; data: { serverTime: number; username: string } }
  | { event: 'participant_kicked'; data: { serverTime: number; username: string } }
  | { event: 'host_transferred'; data: { serverTime: number; username: string; role: string } }
  | { event: 'room_closed'; data: { serverTime: number; code: string } }
  | { event: 'ERROR'; data: { serverTime: number } & CommandError }
  /** Events the live room does not need to interpret (track_added, vote_changed, ...). */
  | { event: 'other'; data: Record<string, unknown> }

const OTHER_EVENTS = new Set([
  'track_added',
  'track_removed',
  'vote_changed',
  'queue_updated',
  'current_track_changed',
])

const nullableString = z
  .string()
  .min(1)
  .catch('')
  .transform((value) => value || null)

const serverTime = z
  .number()
  .finite()
  .catch(0)
  .transform((value) => value || Date.now())

const queueTrackSchema = z.object({
  id: z.string().min(1),
  title: z.string().catch('Titre inconnu'),
  artist: z.string().catch('Artiste inconnu'),
  videoId: nullableString,
  artworkUrl: nullableString,
  durationSeconds: z.number().finite().min(0).catch(0),
  score: z.number().finite().catch(0),
})

const participantSchema = z.object({
  id: z.number().finite().catch(0),
  username: z.string().min(1),
  role: z.string().catch('guest'),
  userId: nullableString,
})

function parseItems<T>(schema: z.ZodType<T>) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((raw) =>
      raw.flatMap((item) => {
        const result = schema.safeParse(item)
        return result.success ? [result.data] : []
      }),
    )
}

const trackListSchema = parseItems(queueTrackSchema)
const participantListSchema = parseItems(participantSchema)

const roomStateSchema = z.object({
  serverTime,
  code: z.string().min(1),
  id: z.number().finite().catch(0),
  hostId: nullableString,
  playerUserId: nullableString,
  mode: z.enum(['REMOTE', 'PARTY']).catch('PARTY'),
  isPlaying: z.boolean().catch(false),
  startAt: z.number().finite().nullable().catch(null),
  pausedAtPosition: z.number().finite().min(0).catch(0),
  currentTrack: queueTrackSchema.nullable().catch(null),
  queue: trackListSchema,
  participants: participantListSchema,
})

const syncPlaySchema = z.object({
  serverTime,
  videoId: z.string().catch(''),
  startAt: z.number().finite().catch(0),
  pausedAtPosition: z.number().finite().min(0).catch(0),
})

const syncPauseSchema = z.object({
  serverTime,
  pausedAtPosition: z.number().finite().min(0).catch(0),
})

const queueSyncSchema = z.object({ serverTime, queue: trackListSchema })

const skipVotesSchema = z.object({
  serverTime,
  count: z.number().finite().catch(0),
  required: z.number().finite().catch(0),
})

const settingsSchema = z.object({
  serverTime,
  mode: z.enum(['REMOTE', 'PARTY']).catch('PARTY'),
  playerUserId: nullableString,
})

const joinedSchema = z.object({
  serverTime,
  username: z.string().catch(''),
  role: z.string().catch('guest'),
  userId: nullableString,
})

const leftSchema = z.object({ serverTime, username: z.string().catch('') })

const transferredSchema = z.object({
  serverTime,
  username: z.string().catch(''),
  role: z.string().catch('host'),
})

const closedSchema = z.object({ serverTime, code: z.string().catch('') })

const errorSchema = z.object({
  serverTime,
  action: z.string().catch(''),
  code: z.string().catch(''),
})

const envelopeSchema = z.object({
  event: z.string().min(1),
  data: z.record(z.string(), z.unknown()).catch({}),
})

export function parseTrack(raw: unknown): QueueTrack | null {
  const result = queueTrackSchema.safeParse(raw)
  return result.success ? result.data : null
}

export function parseTrackList(raw: unknown): QueueTrack[] {
  return trackListSchema.parse(raw)
}

export function parseParticipant(raw: unknown): RoomParticipant | null {
  const result = participantSchema.safeParse(raw)
  return result.success ? result.data : null
}

export function parseRoomState(raw: unknown): RoomState | null {
  const result = roomStateSchema.safeParse(raw)
  return result.success ? result.data : null
}

/** Parse a raw WebSocket frame; returns null for anything not understood. */
export function parseServerMessage(raw: string): ServerEvent | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  const envelope = envelopeSchema.safeParse(parsed)
  if (!envelope.success) return null

  const { event } = envelope.data
  const data = envelope.data.data

  switch (event) {
    case 'ROOM_STATE': {
      const result = roomStateSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'SYNC_PLAY': {
      const result = syncPlaySchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'SYNC_PAUSE': {
      const result = syncPauseSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'QUEUE_SYNC': {
      const result = queueSyncSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'SKIP_VOTES_UPDATE': {
      const result = skipVotesSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'ROOM_SETTINGS_UPDATED': {
      const result = settingsSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'participant_joined': {
      const result = joinedSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'participant_left':
    case 'participant_kicked': {
      const result = leftSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'host_transferred': {
      const result = transferredSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'room_closed': {
      const result = closedSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    case 'ERROR': {
      const result = errorSchema.safeParse(data)
      return result.success ? { event, data: result.data } : null
    }
    default:
      return OTHER_EVENTS.has(event) ? { event: 'other', data } : null
  }
}

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed'

export type CloseReason = 'kicked' | 'room-closed' | 'lost' | 'auth' | 'left'
