export type Participant = {
  id: string
  name: string
  initials: string
  color: string
  /** Backend username, present for live room participants (used to kick). */
  username?: string
}
