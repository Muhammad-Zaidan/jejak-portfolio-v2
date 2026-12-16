'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { splitMarks } from '@/lib/marks'

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
// smootherstep: starts and ends at rest, so a value settles instead of stopping
const ease = (v: number) => { const c = clamp(v); return c * c * c * (c * (c * 6 - 15) + 10) }

// Each value's signal on the scope line, and its little story: x 0..1, t a slowly running phase, s how far the story
// has got (0 the trouble, 1 the value at work). Returns roughly -1..1.
// a cheap repeatable random number in 0..1
const rnd = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v) }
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
    // The line is a closed loop. A touch is a disturbance: grab the line and it stretches under your finger like a
    // string; let go and that value's controller pulls it back onto its own shape, the faint dashed setpoint. Each value
    // answers in its own way: calm is overdamped, precise critically damped, hungry gets a stronger gain with every
    // touch, and fun is underdamped and rings. A short scope persistence trails the response and fades.
    // e is the bump's heat: how wild the line goes around it. Each trigger (a new touch, or the cursor crossing the
    // line) floods it to 1 for a short burst, then a fast loop of the value's own character pulls it back to 0, so the
    // line blows out for a moment and is clean again within about a second, even if the cursor stays put.
    type Bump = { x: number; a: number; v: number; held: boolean; e: number; ev: number; t: number }
    const BURST = 0.35
    const bumps: Bump[] = []
    const ghosts: Float32Array[] = []
    let grab: Bump | null = null, side = 0, pull = 0, grabs = 0, lineY = 0, touched = false, cur = 0, lastT = 0, tick = 0
    const en = location.pathname.startsWith('/en')
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
    // natural frequency (rad/s) and damping ratio of each value's loop
    const loop = (k: number): [number, number] => {
      if (k === 0) return [4.5, 1.8]
      if (k === 1) return [16, 1]
      if (k === 2) return [Math.min(30, 5 * 1.3 ** grabs), Math.max(0.35, 0.7 - 0.05 * grabs)]
      return [10, 0.12]
    }
    // the heat's loop: same characters, but quick, so every value has calmed its chaos within about a second
    const cool = (k: number): [number, number] => {
      if (k === 0) return [9, 1.3]
      if (k === 1) return [24, 1]
      if (k === 2) return [Math.min(26, 13 * 1.1 ** grabs), Math.max(0.3, 0.55 - 0.03 * grabs)]
      return [18, 0.22]
    }
    const local = (cx: number, cy: number) => { const r = stage.getBoundingClientRect(); return [cx - r.left, cy - r.top] }
    const near = (y: number) => Math.abs(y - lineY) < 56
    const add = (q: Bump) => { if (bumps.length >= 4) bumps.shift(); bumps.push(q) }
    const drag = (x: number, y: number) => {
      if (!grab) return
      const L = Math.min(170, H * 0.2)
      grab.x = x
      pull = L * Math.tanh(((y - lineY) * 1.4) / L)
      // crossing the line sets off a new burst; resting on it does not
      const now = Math.sign(y - lineY)
      if (now && side && now !== side) grab.t = BURST
      if (now) side = now
    }
    const take = (x: number, y: number) => {
      if (cur === 2) grabs++
      touched = true
      grab = { x, a: 0, v: 0, held: true, e: 0, ev: 0, t: BURST }
      side = Math.sign(y - lineY)
      add(grab)
      drag(x, y)
    }
    const drop = () => { if (grab) grab.held = false; grab = null }
    // with a mouse the line is pulled by hovering: it reaches for the cursor while the cursor is near it, and the
    // value's controller takes over the moment the cursor moves away
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const [x, y] = local(e.clientX, e.clientY)
      if (Math.abs(y - lineY) < 80) {
        if (!grab) take(x, y)
        else drag(x, y)
      } else if (grab) drop()
    }
    const onLeave = (e: PointerEvent) => { if (e.pointerType === 'mouse') drop() }
    const onTouchStart = (e: TouchEvent) => {
      const p = e.touches[0]
      if (!p || e.touches.length > 1) return
      const [x, y] = local(p.clientX, p.clientY)
      if (!near(y)) return
      e.preventDefault()
      take(x, y)
    }
    const onTouchMove = (e: TouchEvent) => {
      if (!grab) return
      e.preventDefault()
      const p = e.touches[0]
      if (p) { const [x, y] = local(p.clientX, p.clientY); drag(x, y) }
    }
    if (!still) {
      stage.addEventListener('pointermove', onMove)
      stage.addEventListener('pointerleave', onLeave)
      stage.addEventListener('touchstart', onTouchStart, { passive: false })
      stage.addEventListener('touchmove', onTouchMove, { passive: false })
      stage.addEventListener('touchend', drop)
      stage.addEventListener('touchcancel', drop)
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
      // the loop: each disturbance is a mass on a spring and damper, tuned to the value on screen
      const now = performance.now()
      const dt = Math.min(1 / 30, lastT ? (now - lastT) / 1000 : 0)
      lastT = now
      cur = Math.min(n - 1, Math.round(pos))
      const [wn, z] = loop(cur)
      const [cn, cz] = cool(cur)
      const h = dt / 4
      for (let s = 0; s < 4; s++) for (const q of bumps) {
        if (q.t > 0) {
          q.t -= h
          const ne = q.e + (1 - q.e) * Math.min(1, h * 28)
          q.ev = h ? (ne - q.e) / h : 0
          q.e = ne
        } else {
          q.ev += (-cn * cn * q.e - 2 * cz * cn * q.ev) * h
          q.e += q.ev * h
        }
        if (q.held) {
          const na = q.a + (pull - q.a) * Math.min(1, h * 30)
          q.v = h ? (na - q.a) / h : 0
          q.a = na
          continue
        }
        q.v += (-wn * wn * q.a - 2 * z * wn * q.v) * h
        q.a += q.v * h
      }
      for (let k = bumps.length - 1; k >= 0; k--) {
        const q = bumps[k]
        if (!q.held && Math.abs(q.a) < 0.15 && Math.abs(q.v) < 2 && Math.abs(q.e) < 0.004 && Math.abs(q.ev) < 0.05) bumps.splice(k, 1)
      }
      let E = 0
      for (const q of bumps) E = Math.max(E, Math.abs(q.a))
      // chaos: the hottest bump on screen, 0 calm to 1 blown out
      let C = 0
      const cs = bumps.map((q) => { const c = Math.min(1, Math.abs(q.e)); C = Math.max(C, c); return c })
      const show = clamp(Math.max(E / 8, C * 3))
      // the trace dips while one value hands over to the next, and breathes a little with the scroll's speed
      const amp = Math.min(H * 0.04, 38, room * 0.36) * (1 - Math.sin(Math.PI * f) * 0.55) * (1 + kick * 0.5)
      const step = 3, m = Math.floor(W / step) + 1
      const set = new Float32Array(m), ys = new Float32Array(m)
      // the disturbance blows the signal out of the screen: points along the line jump to random heights, up to most of
      // the screen above and below it, and change every few frames. It spreads across the whole width as it heats up,
      // and falls away as the value's loop pulls the heat back down.
      const seed = (Math.floor(tick / 3) * 7.31) % 9973
      const big = H * 0.88, knot = Math.max(18, W / 46)
      const spike = (K: number, qi: number) => {
        const r = rnd(K * 1.7 + seed + qi * 31) * 2 - 1
        return Math.sign(r) * Math.abs(r) ** 0.55 * (rnd(K * 3.1 + seed * 0.7 + qi) < 0.12 ? 1.25 : 1)
      }
      for (let k = 0; k < m; k++) {
        const px = k * step, x = px / W
        set[k] = y0 - (a(x, t, told[i]) * (1 - f) + b(x, t, told[j]) * f) * amp
        let o = 0
        bumps.forEach((q, qi) => {
          const c = cs[qi], A = Math.abs(q.a), w = 56 + 0.4 * A, d = px - q.x
          o += q.a * Math.exp(-((d / w) ** 2))
          if (c < 0.004) return
          const env = Math.exp(-((d / (w * 3 + c * W * 0.55)) ** 2))
          const K = Math.floor(px / knot), u = px / knot - K
          o += c ** 1.2 * env * big * (spike(K, qi) * (1 - u) + spike(K + 1, qi) * u)
        })
        ys[k] = set[k] + o
      }
      // glitch: now and then a slice of the line jumps sideways off the rest, like a scope losing its trigger
      if (C > 0.2 && bumps.length) for (let g = 0; g < 2; g++) {
        if (rnd(seed + 11 * g) > 0.6 * C) continue
        const q = bumps[bumps.length - 1]
        const from = Math.floor((q.x + (rnd(seed + 3 + g) - 0.5) * W * 0.8) / step)
        const len = Math.floor((60 + rnd(seed + 5 + g) * 260) / step)
        const jump = (rnd(seed + 7 + g) * 2 - 1) * H * 0.3 * C
        for (let k = Math.max(0, from); k < Math.min(m, from + len); k++) ys[k] += jump
      }
      const fade = ctx.createLinearGradient(0, 0, W, 0)
      const edge = 0.12 - 0.1 * C // blown out, the trace runs right to the screen's edges
      fade.addColorStop(0, 'transparent'); fade.addColorStop(edge, color); fade.addColorStop(1 - edge, color); fade.addColorStop(1, 'transparent')
      ctx.lineJoin = ctx.lineCap = 'round'
      const path = (pts: Float32Array) => {
        ctx.beginPath()
        for (let k = 0; k < pts.length; k++) {
          if (k) ctx.lineTo(k * step, pts[k])
          else ctx.moveTo(0, pts[k])
        }
        ctx.stroke()
      }
      // the setpoint: the value's own shape, dashed and steady, there only while the line is pushed off it
      if (show > 0.02) {
        ctx.globalAlpha = 0.55 * show
        ctx.strokeStyle = soft
        ctx.lineWidth = 1
        ctx.setLineDash([3, 5])
        path(set)
        ctx.setLineDash([])
      }
      // while it is shaken the whole trace shakes with it; the setpoint above stays put
      // torn scanlines: thin bands of the scope's colour flash across the whole screen while it is blown out
      if (C > 0.3) for (let g = 0; g < 4; g++) {
        if (rnd(seed + 51 + g) > C) continue
        ctx.globalAlpha = (0.05 + 0.1 * rnd(seed + 57 + g)) * C
        ctx.fillStyle = color
        ctx.fillRect(0, rnd(seed + 61 + g) * H, W, 1 + rnd(seed + 67 + g) * 10 * C)
      }
      ctx.save()
      if (C > 0.02) ctx.translate((rnd(seed + 21) - 0.5) * 48 * C, (rnd(seed + 23) - 0.5) * 36 * C)
      // scope persistence: a few earlier frames of the response, fading
      if (tick++ % 3 === 0) {
        // a cursor resting on the line leaves it bent but clean: trails only while it shakes or springs back
        if (C > 0.03 || (E > 0.6 && !bumps.some(b => b.held))) ghosts.push(ys.slice())
        else ghosts.shift()
        if (ghosts.length > 6) ghosts.shift()
      }
      ctx.strokeStyle = fade
      ctx.lineWidth = 1
      ghosts.forEach((g, k) => { if (g.length === m) { ctx.globalAlpha = (0.04 + 0.035 * k) * (1 + C); path(g) } })
      // colour split: the trace tears into cyan and blue copies that slide off it while it is disturbed
      if (C > 0.05) {
        ctx.lineWidth = 1.5
        for (const [hue, sx, sy] of [['#00d5ff', 1, -1], ['#3b4bff', -1, 1]] as const) {
          ctx.save()
          ctx.translate(sx * (3 + rnd(seed + 31) * 14) * C, sy * (2 + rnd(seed + 37) * 9) * C)
          ctx.globalAlpha = 0.7 * C
          ctx.strokeStyle = hue
          path(ys)
          ctx.restore()
        }
      }
      ctx.strokeStyle = fade
      const flick = C > 0.05 ? 0.75 + 0.25 * rnd(seed + 41) : 1
      for (const [width, alpha] of [[7 + 16 * C, 0.1 + 0.14 * C], [1.5 + 2.5 * C * rnd(seed + 43), 0.9 * flick]] as const) {
        ctx.globalAlpha = alpha
        ctx.lineWidth = width
        path(ys)
      }
      ctx.restore()
      // a quiet hint until the first touch
      if (!touched && !still) {
        ctx.globalAlpha = 0.9 * (1 - Math.sin(Math.PI * f))
        ctx.textAlign = 'right'
        ctx.font = `500 ${W < 700 ? 11 : 12}px ${mono}`
        ctx.fillStyle = soft
        ctx.fillText(fine ? (en ? 'HOVER THE LINE' : 'ARAHKAN KURSOR KE GARIS') : en ? 'PULL THE LINE' : 'TARIK GARISNYA', W - pad, y0 + Math.min(H * 0.04, 38, room * 0.36) + (W < 700 ? 42 : 30))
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
      stage.removeEventListener('pointerleave', onLeave)
      stage.removeEventListener('touchstart', onTouchStart)
      stage.removeEventListener('touchmove', onTouchMove)
      stage.removeEventListener('touchend', drop)
      stage.removeEventListener('touchcancel', drop)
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
