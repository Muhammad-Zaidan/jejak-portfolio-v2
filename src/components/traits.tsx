'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
// smootherstep: starts and ends at rest, so a value settles instead of stopping
const ease = (v: number) => { const c = clamp(v); return c * c * c * (c * (c * 6 - 15) + 10) }

/**
 * What I hold to: one value per screen. The stage pins, a single word fills it, and scrolling carries that word up
 * out of view while the next one rises in. Each value holds still for a while before it moves, so it reads as a
 * sequence of calm scenes rather than a feed. Under the word, one line lights up as you read; the small story beside
 * it settles in after. Nothing runs on a timer: every move follows the (already inertial) page scroll.
 */
export function Traits({ words, stories, label }: { words: [string, string][]; stories: [string, string][]; hints?: string[]; label: string }) {
  const box = useRef<HTMLElement>(null)
  const [active, setActive] = useState(0)
  const n = words.length

  useEffect(() => {
    const el = box.current!
    const stage = el.querySelector<HTMLElement>('.vals-stage')!
    const scenes = [...el.querySelectorAll<HTMLElement>('.val')]
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0, seen = false, smooth = -1, shown = -1

    const frame = () => {
      const r = el.getBoundingClientRect(), vh = innerHeight
      // a short hold before the first move and after the last one
      const span = Math.max(1, r.height - vh * 1.4)
      const target = clamp(((-r.top - vh * 0.15) / span) * (n - 1), 0, n - 1)
      smooth = smooth < 0 || still ? target : smooth + (target - smooth) * 0.2
      // each value holds for the first 40% of its stretch, then eases into the next one
      const i = Math.floor(smooth), f = smooth - i
      const pos = i + ease((f - 0.4) / 0.6)
      stage.style.setProperty('--pos', pos.toFixed(4))
      stage.style.setProperty('--prog', (smooth / Math.max(1, n - 1)).toFixed(4))
      scenes.forEach((s, k) => {
        const d = clamp(pos - k, -1, 1)
        // the line reads in as the value arrives and finishes during its hold; the last one has no hold, so it
        // finishes as it lands. The story follows a beat behind.
        const last = k === n - 1
        s.style.setProperty('--d', d.toFixed(4))
        s.style.setProperty('--read', ease((smooth - k + 0.35) / (last ? 0.35 : 0.55)).toFixed(4))
        s.style.setProperty('--note', ease((smooth - k + 0.1) / (last ? 0.1 : 0.35)).toFixed(4))
        s.style.visibility = Math.abs(d) >= 1 ? 'hidden' : ''
      })
      const a = Math.round(pos)
      if (a !== shown) setActive((shown = a))
      raf = seen ? requestAnimationFrame(frame) : 0
    }
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      if (seen && !raf) raf = requestAnimationFrame(frame)
    })
    io.observe(el)
    frame()
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [n])

  return (
    <section ref={box} className="vals" aria-label={label} style={{ height: `${(n - 1) * 115 + 140}vh` }}>
      <div className="vals-stage">
        <header className="vals-top">
          <p className="vals-kicker">{label}</p>
          <p className="vals-count" aria-hidden>
            <span className="vals-roll">
              {words.map((_, k) => <span key={k}>{String(k + 1).padStart(2, '0')}</span>)}
            </span>
            <span className="vals-of">/ {String(n).padStart(2, '0')}</span>
          </p>
        </header>

        {words.map(([word, line], k) => {
          const story = stories[k]
          const parts = line.split(' ')
          return (
            <article key={word} className="val" aria-hidden={k !== active}>
              <h3 className="val-word">
                <span className="val-mask">
                  {/* --i counts from the left, --j from the right: letters arrive left first and leave left first */}
                  {[...word, '.'].map((ch, j) => (
                    <span key={j} className={j === word.length ? 'val-dot' : undefined} style={{ '--i': j, '--j': word.length - j } as CSSProperties}>{ch}</span>
                  ))}
                </span>
              </h3>
              <div className="val-foot">
                <p className="val-line" style={{ '--wn': parts.length } as CSSProperties}>
                  {parts.map((w, j) => <span key={j} style={{ '--w': j } as CSSProperties}>{w} </span>)}
                </p>
                {story && (
                  <div className="val-note">
                    <p className="val-when">{story[0]}</p>
                    <p className="val-story">{story[1].replace(/\*/g, '')}</p>
                  </div>
                )}
              </div>
            </article>
          )
        })}

        <div className="vals-progress" aria-hidden><i /></div>
      </div>
    </section>
  )
}
