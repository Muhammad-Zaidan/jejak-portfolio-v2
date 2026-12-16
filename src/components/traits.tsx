'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { splitMarks } from '@/lib/marks'

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
// smootherstep: starts and ends at rest, so a value settles instead of stopping
const ease = (v: number) => { const c = clamp(v); return c * c * c * (c * (c * 6 - 15) + 10) }

// Each value's signal on the scope line, and its little story: x 0..1, t a slowly running phase, s how far the story
// has got (0 the trouble, 1 the value at work). Returns roughly -1..1.
const jitter = (x: number, t: number) =>
  0.5 * Math.sin(Math.PI * 2 * (17 * x - 20 * t)) + 0.3 * Math.sin(Math.PI * 2 * (29 * x + 31 * t)) + 0.2 * Math.sin(Math.PI * 2 * (53 * x - 47 * t))
const waves: ((x: number, t: number, s: number) => number)[] = [
  // calm: a panicking, jagged signal settles into one slow, low swell
  (x, t, s) => s * 0.55 * Math.sin(Math.PI * 2 * (1.1 * x - t)) + (1 - s) * 0.95 * jitter(x, t),
  // precise: a square wave with noise riding on it, cleaned until the line is quiet
  (x, t, s) => 0.7 * Math.tanh(9 * Math.sin(Math.PI * 2 * (3.5 * x - t))) + (1 - s) * 0.55 * jitter(x * 1.3, t * 1.2),
  // hungry: one small tooth that keeps growing and multiplying
  (x, t, s) => (((((1 + 3 * s) * x - t * 1.6) % 1) + 1) % 1 - 0.5) * (0.5 + 1.4 * x) * (0.2 + 0.8 * s),
  // fun: a flat, idle line that breaks into a playful beat
  (x, t, s) => (0.06 + 0.94 * s) * 0.75 * Math.sin(Math.PI * 2 * (5 * x - t * 2)) * Math.sin(Math.PI * 2 * (0.6 * x + t * 0.5)),
]

/**
 * What I hold to: one value per screen. The stage pins, a single word fills it, and scrolling carries that word up
 * out of view while the next one rises in. Each value holds still for a while before it moves, so it reads as a
 * sequence of calm scenes rather than a feed. Under the word, one plain line lights up as you read; beside it the story
 * tells its story without asking you to read it: the scope trace under the word starts as the trouble (panic, noise, one
 * small tooth, a flat line) and, as you hold on the value, turns into the value at work, with one short caption beside it. A thin scope trace runs edge to edge under the word and changes shape with each value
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
    let rows: number[] = [], room = 60, pad = 20, soft = '#6a6863', mono = 'monospace'
    // a touch or a pass of the pointer shakes the line where it lands; the shake dies away and the value's own shape returns
    let hit = 0, hx = -1, lineY = 0, touched = false
    const en = location.pathname.startsWith('/en')
    const poke = (cx: number, cy: number, force: number) => {
      const b = stage.getBoundingClientRect()
      const y = cy - b.top
      if (Math.abs(y - lineY) > Math.max(70, room)) return
      hx = cx - b.left
      hit = Math.min(1, hit + force)
      touched = true
    }
    let lx = 0, ly = 0
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const v = Math.hypot(e.clientX - lx, e.clientY - ly)
      lx = e.clientX; ly = e.clientY
      poke(e.clientX, e.clientY, Math.min(0.35, v * 0.012))
    }
    const onTouch = (e: TouchEvent) => { const p = e.touches[0]; if (p) poke(p.clientX, p.clientY, e.type === 'touchstart' ? 0.9 : 0.25) }
    if (!still) {
      stage.addEventListener('pointermove', onMove)
      stage.addEventListener('touchstart', onTouch, { passive: true })
      stage.addEventListener('touchmove', onTouch, { passive: true })
    }

    const resize = () => {
      const dpr = Math.min(2, devicePixelRatio)
      W = stage.clientWidth; H = stage.clientHeight
      cv.width = W * dpr; cv.height = H * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      color = getComputedStyle(stage).getPropertyValue('--orange').trim() || color
      room = parseFloat(getComputedStyle(heads[0].parentElement!).rowGap || '0') || room
      rows = heads.map((h) => h.offsetTop + h.offsetHeight + room / 2)
      const cs = getComputedStyle(stage)
      soft = cs.getPropertyValue('--soft').trim() || soft
      mono = cs.getPropertyValue('--font-plex-mono').trim() || mono
      pad = parseFloat(getComputedStyle(el.querySelector('.vals-top')!).paddingLeft) || pad
    }
    // how far each value's story has got, read by the trace
    const told = scenes.map(() => 1)
    const ro = new ResizeObserver(resize)
    ro.observe(stage)
    resize()

    const draw = (pos: number, t: number, kick: number) => {
      ctx.clearRect(0, 0, W, H)
      const i = Math.min(n - 1, Math.floor(pos)), f = pos - i, j = Math.min(n - 1, i + 1)
      const a = waves[i % waves.length], b = waves[j % waves.length]
      const y0 = rows[i] + (rows[j] - rows[i]) * f
      lineY = y0
      const now = performance.now()
      // the trace dips while one value hands over to the next, and breathes a little with the scroll's speed
      const amp = Math.min(H * 0.04, 38, room * 0.36) * (1 - Math.sin(Math.PI * f) * 0.55) * (1 + kick * 0.5)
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
          const dx = px - hx
          const shake = hit > 0.003 ? hit * 1.3 * Math.exp(-((dx / 120) ** 2)) * Math.sin(dx / 11 - now / 45) : 0
          const y = y0 - (a(x, t, told[i]) * (1 - f) + b(x, t, told[j]) * f + shake) * amp
          if (px) ctx.lineTo(px, y)
          else ctx.moveTo(px, y)
        }
        ctx.stroke()
      }
      // a quiet hint until the first touch
      if (!touched && !still) {
        ctx.globalAlpha = 0.9 * (1 - Math.sin(Math.PI * f))
        ctx.textAlign = 'right'
        ctx.font = `500 ${W < 700 ? 11 : 12}px ${mono}`
        ctx.fillStyle = soft
        ctx.fillText(en ? 'TOUCH THE LINE' : 'SENTUH GARISNYA', W - pad, y0 + Math.min(H * 0.04, 38, room * 0.36) + (W < 700 ? 42 : 30))
      }
      ctx.globalAlpha = 1
      hit *= 0.965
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
        // the trace tells the story: it is still the trouble as the value lands, and resolves during its hold
        let tell = ease((smooth - k + (last ? 0.32 : 0.02)) / (last ? 0.28 : 0.36))
        if (k === 0) {
          read = Math.max(read, ease((entry - 0.35) / 0.45))
          note = Math.max(note, ease((entry - 0.5) / 0.3))
        }
        s.style.setProperty('--d', d.toFixed(4))
        s.style.setProperty('--read', read.toFixed(4))
        s.style.setProperty('--note', note.toFixed(4))
        told[k] = still ? 1 : tell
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
    return () => {
      io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf)
      stage.removeEventListener('pointermove', onMove)
      stage.removeEventListener('touchstart', onTouch)
      stage.removeEventListener('touchmove', onTouch)
    }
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
                {story && <p className="val-cap">{story[0]}</p>}
              </div>
            </article>
          )
        })}

        <div className="vals-progress" aria-hidden><i /></div>
      </div>
    </section>
  )
}
