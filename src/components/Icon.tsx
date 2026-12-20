import type { CSSProperties } from 'react'

export type IconName =
  | 'plus'
  | 'users'
  | 'exit'
  | 'skip'
  | 'trash'
  | 'broadcast'
  | 'speaker'
  | 'arrow'
  | 'up'
  | 'down'

type IconProps = {
  name: IconName
  className?: string
  style?: CSSProperties
}

export function Icon({ name, className, style }: IconProps) {
  return (
    <svg
      className={className === undefined ? 'i' : `i ${className}`}
      style={style}
      aria-hidden="true"
    >
      <use href={`#${name}`} />
    </svg>
  )
}

export function IconSprite() {
  return (
    <svg
      width="0"
      height="0"
      style={{ position: 'absolute' }}
      aria-hidden="true"
    >
      <symbol id="skip" viewBox="0 0 24 24">
        <path d="M18 6v12M5 6l9 6-9 6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"  />
      </symbol>
      <symbol id="trash" viewBox="0 0 24 24">
        <path
          d="M4 7h16M10 11v6M14 11v6M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="plus" viewBox="0 0 24 24">
        <path d="M12 5v14M5 12h14" />
      </symbol>
      <symbol id="users" viewBox="0 0 24 24">
        <path d="M16 20v-1.500a3.500 3.500 0 0 0-3.500-3.500h-4A3.500 3.500 0 0 0 5 18.500V20M10.500 12a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M21 20v-1.500a3.500 3.500 0 0 0-2.500-3.300M16 5.200a3.500 3.500 0 0 1 0 6.600" />
      </symbol>
      <symbol id="exit" viewBox="0 0 24 24">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
      </symbol>
      <symbol id="broadcast" viewBox="0 0 24 24">
        <path d="M4.5 9.5a10 10 0 0 1 15 0" />
        <path d="M7.5 12.5a6 6 0 0 1 9 0" />
        <path d="M10.5 15.5a2.5 2.5 0 0 1 3 0" />
        <path d="M12 19h.01" />
      </symbol>
      <symbol id="up" viewBox="0 0 24 24">
        <path d="M12 6l7 11H5z" fill="currentColor" />
      </symbol>
      <symbol id="down" viewBox="0 0 24 24">
        <path d="M12 18L5 7h14z" fill="currentColor" />
      </symbol>
      <symbol id="arrow" viewBox="0 0 24 24">
        <path d="M5 12h14M13 6l6 6-6 6" />
      </symbol>
      <symbol id="speaker" viewBox="0 0 24 24">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" />
        <path d="M15.5 9.5a4 4 0 0 1 0 5" />
        <path d="M18 7a7.5 7.5 0 0 1 0 10" />
      </symbol>
    </svg>
  )
}
