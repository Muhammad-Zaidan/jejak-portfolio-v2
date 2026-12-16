'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { splitMarks } from '@/lib/marks'

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
// smootherstep: starts and ends at rest, so a value settles instead of stopping
const ease = (v: number) => { const c = clamp(v); return c * c * c * (c * (c * 6 - 15) + 10) }

// Each value's signal on the scope line: x 0..1, t a slowly running phase; returns roughly -1..1.
const waves: ((x: number, t: number) => number)[] = [
  (x, t) => 0.55 * Math.sin(Math.PI * 2 * (1.1 * x - t)), // calm: one slow, low swell
  (x, t) => 0.7 * Math.tanh(9 * Math.sin(Math.PI * 2 * (3.5 * x - t))), // precise: a clean square
  (x, t) => (((((4 * x - t * 1.6) % 1) + 1) % 1) - 0.5) * (0.5 + 1.4 * x), // hungry: a sawtooth that keeps climbing
  (x, t) => 0.75 * Math.sin(Math.PI * 2 * (5 * x - t * 2)) * Math.sin(Math.PI * 2 * (0.6 * x + t * 0.5)), // fun: a playful beat
]

/**
 * What I hold to: one value per screen. The stage pins, a single word fills it, and scrolling carries that word up
 * out of view while the next one rises in. Each value holds still for a while before it moves, so it reads as a
 * sequence of calm scenes rather than a feed. Under the word, one plain line lights up as you read; beside it the story
 * is set as a statement in tall condensed capitals, its key moments in serif italic, and each line is pulled out from
 * behind a red bar that sweeps across it. A thin scope trace runs edge to edge under the word and changes shape with each value
 * (calm swell, precise square, hungry sawtooth, fun beat) as you scroll. Every move follows the inertial page scroll.
 */
export function Traits({ words, stories, label }: { words: [string, string][]; stories: [string, string][]; hints?: string[]; label: string }) {
  const box = useRef<HTMLElement>(null)
  const [active, setActive] = useState(0)
  const n = words.length

  useEffect(() => {
    const el = box.current!
    const stage = el.querySelector<HTMLElement>('.vals-stage')!
    const scenes = [...el.querySelectorAll<HTMLElement>('.val')]
    const heads = scenes.map((s) => s.querySelector<HTMLElement>('.val-word')!)
    const cv = el.querySelector<HTMLCanvasElement>('.vals-wave')!
    const ctx = cv.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0, seen = false, smooth = -1, shown = -1, W = 0, H = 0, color = '#ff3b30'
    // where the scope line sits in each scene: in the gap under that scene's word (layout only, transforms ignored)
    let rows: number[] = [], room = 60

    const resize = () => {
      const dpr = Math.min(2, devicePixelRatio)
      W = stage.clientWidth; H = stage.clientHeight
      cv.width = W * dpr; cv.height = H * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      color = getComputedStyle(stage).getPropertyValue('--orange').trim() || color
      room = parseFloat(getComputedStyle(heads[0].parentElement!).rowGap || '0') || room
      rows = heads.map((h) => h.offsetTop + h.offsetHeight + room / 2)
    }
    // Find each story's lines as laid out: a word's line, and its span along that line from 0 to 1 (up to where the
    // next word starts, so the bar runs on through the space). CSS turns these and --tell into the sweeping bars.
    const said = [...el.querySelectorAll<HTMLElement>('.val-story')]
    const lines = () => {
      for (const p of said) {
        const ws = [...p.querySelectorAll<HTMLElement>('.vs-w')]
        if (!ws.length) continue
        const left = p.getBoundingClientRect().left
        const rs = ws.map((w) => w.getBoundingClientRect())
        const at: number[] = [], ends: number[] = []
        let li = -1, top = -Infinity
        rs.forEach((r, k) => {
          if (Math.abs(r.top - top) > r.height * 0.5) { li++; top = r.top }
          at[k] = li
          ends[li] = Math.max(ends[li] ?? 0, r.right - left)
        })
        ws.forEach((w, k) => {
          const len = ends[at[k]] || 1
          const x1 = at[k + 1] === at[k] ? (rs[k + 1].left - left) / len : 1
          w.style.setProperty('--li', String(at[k]))
          w.style.setProperty('--x0', ((rs[k].left - left) / len).toFixed(4))
          w.style.setProperty('--x1', Math.max(x1, (rs[k].right - left) / len, 0.0001).toFixed(4))
        })
        // lines start a little under half a line apart, so the next bar is already on its way as one leaves
        p.style.setProperty('--tot', (li * 0.45 + 1).toFixed(3))
      }
    }
    const ro = new ResizeObserver(() => { resize(); lines() })
    ro.observe(stage)
    resize()
    lines()
    document.fonts?.ready.then(lines)

    const draw = (pos: number, t: number, kick: number) => {
      ctx.clearRect(0, 0, W, H)
      const i = Math.min(n - 1, Math.floor(pos)), f = pos - i, j = Math.min(n - 1, i + 1)
      const a = waves[i % waves.length], b = waves[j % waves.length]
      const y0 = rows[i] + (rows[j] - rows[i]) * f
      // the trace dips while one value hands over to the next, and breathes a little with the scroll's speed
      const amp = Math.min(H * 0.035, 30, room * 0.28) * (1 - Math.sin(Math.PI * f) * 0.55) * (1 + kick * 0.5)
      const fade = ctx.createLinearGradient(0, 0, W, 0)
      fade.addColorStop(0, 'transparent'); fade.addColorStop(0.12, color); fade.addColorStop(0.88, color); fade.addColorStop(1, 'transparent')
      ctx.strokeStyle = fade
      ctx.lineJoin = ctx.lineCap = 'round'
      for (const [width, alpha] of [[7, 0.1], [1.5, 0.9]] as const) {
        ctx.globalAlpha = alpha
        ctx.lineWidth = width
        ctx.beginPath()
        for (let px = 0; px <= W; px += 2) {
          const x = px / W
          const y = y0 - (a(x, t) * (1 - f) + b(x, t) * f) * amp
          if (px) ctx.lineTo(px, y)
          else ctx.moveTo(px, y)
        }
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }

    const frame = () => {
      const r = el.getBoundingClientRect(), vh = innerHeight
      // a short hold before the first move and after the last one
      const span = Math.max(1, r.height - vh * 1.4)
      const target = clamp(((-r.top - vh * 0.15) / span) * (n - 1), 0, n - 1)
      const kick = smooth < 0 || still ? 0 : Math.min(0.6, Math.abs(target - smooth) * 3)
      smooth = smooth < 0 || still ? target : smooth + (target - smooth) * 0.2
      // each value holds for the first 40% of its stretch, then eases into the next one
      const i = Math.floor(smooth), f = smooth - i
      const pos = i + ease((f - 0.4) / 0.6)
      stage.style.setProperty('--pos', pos.toFixed(4))
      stage.style.setProperty('--prog', (smooth / Math.max(1, n - 1)).toFixed(4))
      // how far the section has come up into view, 0 when its top meets the bottom of the screen, 1 once it pins
      const entry = clamp(1 - r.top / vh)
      scenes.forEach((s, k) => {
        const d = clamp(pos - k, -1, 1)
        // the line reads in as the value arrives and finishes during its hold, and the story follows a beat behind.
        // The first value reads in while the section scrolls up into view, so it is whole by the time it pins; the
        // last one has no hold after it, so it finishes just before it lands.
        const last = k === n - 1
        let read = ease((smooth - k + 0.35) / (last ? 0.3 : 0.55))
        let note = ease((smooth - k + (last ? 0.3 : 0.15)) / (last ? 0.15 : 0.2))
        // the story is the part to linger on: it lights up word by word through the value's hold
        let tell = ease((smooth - k + (last ? 0.3 : 0.15)) / (last ? 0.3 : 0.5))
        if (k === 0) {
          read = Math.max(read, ease((entry - 0.35) / 0.45))
          note = Math.max(note, ease((entry - 0.5) / 0.3))
          tell = Math.max(tell, ease((entry - 0.5) / 0.5))
        }
        s.style.setProperty('--d', d.toFixed(4))
        s.style.setProperty('--read', read.toFixed(4))
        s.style.setProperty('--note', note.toFixed(4))
        s.style.setProperty('--tell', tell.toFixed(4))
        s.style.visibility = Math.abs(d) >= 1 ? 'hidden' : ''
      })
      // the trace drifts slowly on its own and slides along as you scroll
      draw(pos, still ? 0 : performance.now() / 9000 + smooth * 0.6, kick)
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
    return () => { io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf) }
  }, [n])

  return (
    <section ref={box} className="vals" aria-label={label} style={{ height: `${(n - 1) * 115 + 140}vh` }}>
      <div className="vals-stage">
        <canvas className="vals-wave" aria-hidden />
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
          const parts = splitMarks(line)
          // "02.14 · production server down": the time is the stamp, the rest its caption
          const [when, ...about] = (story?.[0] ?? '').split(' · ')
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
                  {parts.map(({ word: w }, j) => <span key={j} style={{ '--w': j } as CSSProperties}>{w} </span>)}
                </p>
                {story && (
                  <div className="val-note">
                    <p className="val-when">
                      <span className="val-time">{when}</span>
                      {about.length > 0 && <span className="val-tag">{about.join(' · ')}</span>}
                    </p>
                    {(() => {
                      const said = splitMarks(story[1])
                      // a statement: each word carries its line and where it sits on that line (filled in once laid out),
                      // so one bar per line can sweep across and pull the words out from behind it
                      return (
                        <p className="val-story">
                          {said.map(({ word: w, accent }, j) => {
                            const Text = accent ? 'em' : 'span'
                            return (
                              <span key={j} className="vs-w" style={{ '--li': 0, '--x0': 0, '--x1': 1 } as CSSProperties}>
                                <Text className="vs-t">{w} </Text>
                                <i className="vs-b" aria-hidden />
                              </span>
                            )
                          })}
                        </p>
                      )
                    })()}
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
