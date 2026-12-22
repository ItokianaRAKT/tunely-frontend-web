type LogoProps = {
  /** Small caption under the wordmark, hidden on narrow headers by CSS. */
  caption?: string
}

/** Tunely mark (frequency line + signal dot) and wordmark, as in public/favicon.svg. */
export function Logo({ caption }: LogoProps) {
  return (
    <div className="brand">
      <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true">
        <path
          d="M6 27h5.5M13.5 20v14M20.5 10v34M27.5 20v14M27.5 27c2.4 0 2.6-4.5 4.4-4.5s2.2 8 4.1 8 1.8-3.5 3.9-3.5H42"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="35" cy="13" r="5" fill="var(--red)" />
      </svg>
      <div>
        <span className="wordmark">
          TUNELY<i>.</i>
        </span>
        {caption && <small>{caption}</small>}
      </div>
    </div>
  )
}
