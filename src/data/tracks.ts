export type Track = {
  title: string
  artist: string
  duration: number
  gradient: string
  youtubeId?: string
  /** Square artwork picked up from the iTunes search result. */
  art?: string
}

/** What the add-track dialog hands over to the room. */
export type NewTrack = {
  title: string
  artist: string
  /** Official duration in seconds, present only for iTunes selections. */
  duration?: number
  art?: string
}

export const GRADIENTS = [
  'linear-gradient(135deg,#d8d6cf,#3a3b3d 60%,#111315)',
  'linear-gradient(180deg,#c9cbc8,#7a7d80 50%,#222)',
  'linear-gradient(160deg,#244CFF,#15182a 60%,#B8B9B5)',
  'linear-gradient(135deg,#B8B9B5,#111315)',
  'radial-gradient(circle at 30% 85%,#244CFF 0 26%,transparent 27%),linear-gradient(135deg,#e2e0d8,#555)',
]


