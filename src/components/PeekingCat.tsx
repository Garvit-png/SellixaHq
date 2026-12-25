import { useEffect, useRef } from 'react'

/**
 * A small black cat (with Sellixa-yellow eyes) peeking from behind a button.
 * Head renders BEHIND the button, paws render IN FRONT of its top edge.
 * Eyes blink, an ear twitches, and pupils follow the pointer.
 */
export function PeekingCat() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect()
        const dx = e.clientX - (r.left + r.width / 2)
        const dy = e.clientY - (r.top + r.height / 2)
        const d = Math.hypot(dx, dy) || 1
        const k = Math.min(1, d / 220)
        el.style.setProperty('--px', `${((dx / d) * 2.6 * k).toFixed(2)}px`)
        el.style.setProperty('--py', `${((dy / d) * 2.2 * k).toFixed(2)}px`)
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  return (
    <>
      <div className="cat" ref={ref} aria-hidden="true">
        <svg viewBox="0 0 100 70" width="100%" height="100%">
          <g className="ear ear-l">
            <path d="M17 34 L23 4 L44 22 Z" fill="#111" />
            <path d="M23 26 L25.5 11 L36 21 Z" fill="#3b3b3b" />
          </g>
          <g className="ear ear-r">
            <path d="M83 34 L77 4 L56 22 Z" fill="#111" />
            <path d="M77 26 L74.5 11 L64 21 Z" fill="#3b3b3b" />
          </g>
          <ellipse cx="50" cy="46" rx="37" ry="30" fill="#111" />
          <g className="eye">
            <ellipse cx="35" cy="41" rx="8.5" ry="9" fill="var(--accent)" />
            <ellipse className="pupil" cx="35" cy="41" rx="3.1" ry="6.2" fill="#111" />
            <circle cx="38" cy="37.5" r="1.8" fill="#fff" />
          </g>
          <g className="eye">
            <ellipse cx="65" cy="41" rx="8.5" ry="9" fill="var(--accent)" />
            <ellipse className="pupil" cx="65" cy="41" rx="3.1" ry="6.2" fill="#111" />
            <circle cx="68" cy="37.5" r="1.8" fill="#fff" />
          </g>
          <path d="M47 53 h6 l-3 3.4 z" fill="#ff9db0" />
          <path d="M45.5 58.5 q2.3 2.4 4.5 0 q2.2 2.4 4.5 0" fill="none" stroke="#6a6a6a" strokeWidth="1.3" strokeLinecap="round" />
          <g stroke="#5a5a5a" strokeWidth="1" strokeLinecap="round">
            <path d="M28 54 L10 51" />
            <path d="M28 57.5 L11 59" />
            <path d="M72 54 L90 51" />
            <path d="M72 57.5 L89 59" />
          </g>
        </svg>
      </div>
      <div className="paws" aria-hidden="true">
        <svg viewBox="0 0 100 16" width="100%" height="100%">
          {[27, 73].map((x) => (
            <g key={x}>
              <rect x={x - 11} y="1" width="22" height="14" rx="7" fill="#111" />
              <path d={`M${x - 3.5} 9 v5 M${x + 3.5} 9 v5`} stroke="#444" strokeWidth="1.2" strokeLinecap="round" />
            </g>
          ))}
        </svg>
      </div>
    </>
  )
}
