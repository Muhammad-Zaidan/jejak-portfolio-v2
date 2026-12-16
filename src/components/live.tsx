'use client'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import type { Locale } from '@/lib/i18n'
import type { LiveSite } from '@/lib/site'

const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app'

const hint = { id: 'Ketuk lagi untuk membuka', en: 'Tap again to open' }

// The site shows rung (a ladder rung that closes and lights its coil). ?gaya=osilo | pcb | ketik still shows the others.
type Style = 'ketik' | 'osilo' | 'rung' | 'pcb'
const STYLES: Style[] = ['ketik', 'osilo', 'rung', 'pcb']

/** A step response that overshoots and settles, drawn across the bottom of the scope. */
const STEP = 'M0 34 L22 34 L24 34 C30 34 32 6 40 6 C48 6 50 20 56 20 C62 20 64 12 70 12 C76 12 78 16 84 16 C90 16 92 14 98 14 L160 14'

function Overlay({ style, s, desc, on, lang, i }: { style: Style; s: LiveSite; desc: string; on: boolean; lang: Locale; i: number }) {
  const foot = (
    <span className="live-more-foot">
      <span className="live-more-host">{host(s.url)} ↗</span>
      <span className="live-more-tap">{hint[lang === 'en' ? 'en' : 'id']}</span>
    </span>
  )
  if (style === 'osilo')
    return (
      <span className="live-more v-osilo" aria-hidden>
        <span className="osc-grid" />
        <span className="osc-top">
          <span>CH1 · {slug(s.name)}</span>
          <span className="osc-trig">TRIG&apos;D</span>
        </span>
        <span className="live-desc osc-text">{desc}</span>
        <svg className="osc-trace" viewBox="0 0 160 40" preserveAspectRatio="none">
          <path d={STEP} pathLength={1} />
        </svg>
        <span className="osc-beam" />
        {foot}
      </span>
    )
  if (style === 'rung')
    return (
      <span className="live-more v-rung" aria-hidden>
        <span className="rung-rail rung-rail-l" />
        <span className="rung-rail rung-rail-r" />
        <span className="rung-line">
          <span className="rung-wire rung-w1" />
          <span className="rung-contact"><i /><i /><b>%I0.{i}</b></span>
          <span className="rung-wire rung-w2" />
          <span className="rung-coil"><b>{lang === 'en' ? 'OPEN' : 'BUKA'}</b></span>
          <span className="rung-wire rung-w3" />
        </span>
        <span className="live-desc rung-text">{desc}</span>
        {foot}
      </span>
    )
  if (style === 'pcb')
    return (
      <span className="live-more v-pcb" aria-hidden>
        <svg className="pcb-art" viewBox="0 0 320 220" preserveAspectRatio="xMidYMid slice">
          <g className="pcb-traces">
            <path pathLength={1} d="M0 24 H120 L134 10 H320" />
            <path pathLength={1} d="M0 34 H116 L130 20 H250 L264 34 H320" />
            <path pathLength={1} d="M0 196 H70 L84 210 H236 L250 196 H320" />
            <path pathLength={1} d="M0 206 H60 L74 220" />
            <path pathLength={1} d="M320 120 H300 L290 110 V60 L280 50 H262" />
          </g>
          <g className="pcb-pads">
            <circle cx="262" cy="50" r="4.5" />
            <circle cx="120" cy="24" r="3.5" />
            <circle cx="84" cy="210" r="3.5" />
          </g>
        </svg>
        <span className="pcb-silk">U{i + 1} · {s.name.toUpperCase()} · REV A</span>
        <span className="live-desc pcb-text">{desc}</span>
        <span className="pcb-led"><i />D{i + 1}</span>
        {foot}
      </span>
    )
  return (
    <span className="live-more" aria-hidden>
      <span className="live-prompt">~/{slug(s.name)} $ cat {lang === 'en' ? 'about' : 'tentang'}.txt</span>
      <span className="live-desc"><TypeOut text={desc} on={on} /></span>
      {foot}
    </span>
  )
}

/** Types the text out a character or two at a time while `on`; shows it whole for people who ask for less motion. */
function TypeOut({ text, on }: { text: string; on: boolean }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!on) return setN(0)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setN(text.length)
    let i = 0
    const t = setInterval(() => {
      i += 1 + Math.round(Math.random())
      setN(Math.min(i, text.length))
      if (i >= text.length) clearInterval(t)
    }, 16)
    return () => clearInterval(t)
  }, [on, text])
  return (
    <>
      <span>{text.slice(0, n)}</span>
      <span className="live-caret" aria-hidden />
      <span className="live-ghost" aria-hidden>{text.slice(n)}</span>
    </>
  )
}

/**
 * The live-sites grid, a shelf of apps: each card shows the app's own icon, its name and a short line. Point at a
 * card (or focus it) and the card turns into a small terminal that types its description out; on a touch screen the first
 * tap shows the description and the second opens the site. The list, descriptions included, is edited in
 * /admin/site; a site saved without an icon gets a tile with its first letter.
 */
export function Live({ lang, open, sites }: { lang: Locale; open: string; sites: LiveSite[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const [shown, setShown] = useState<number | null>(null)
  const grid = useRef<HTMLUListElement>(null)
  const [style, setStyle] = useState<Style>('rung')
  useEffect(() => {
    const g = new URLSearchParams(location.search).get('gaya') as Style | null
    if (g && STYLES.includes(g)) setStyle(g)
  }, [])

  // A tap anywhere outside the grid puts the open card back.
  useEffect(() => {
    if (shown === null) return
    const away = (e: PointerEvent) => {
      if (!grid.current?.contains(e.target as Node)) setShown(null)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [shown])

  const fine = () => matchMedia('(hover: hover) and (pointer: fine)').matches

  function tap(e: MouseEvent<HTMLAnchorElement>, i: number, hasDesc: boolean) {
    if (!hasDesc || shown === i || fine()) return
    e.preventDefault()
    setShown(i)
  }

  return (
    <ul className={`live-grid live-${style}`} ref={grid}>
      {sites.map((s, i) => {
        const tag = s.tag[lang] || s.tag.id || s.tag.en
        const desc = s.desc[lang] || s.desc.id || s.desc.en
        const on = hover === i || shown === i
        return (
          <li key={`${s.url}-${i}`} style={{ '--i': i } as CSSProperties}>
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`live-card group${on && desc ? ' is-on' : ''}`}
              aria-label={`${s.name}${desc ? `: ${desc}` : tag ? `: ${tag}` : ''} (${open})`}
              onClick={(e) => tap(e, i, Boolean(desc))}
              onMouseEnter={() => fine() && setHover(i)}
              onMouseLeave={() => setHover((h) => (h === i ? null : h))}
              onFocus={() => setHover(i)}
              onBlur={() => setHover((h) => (h === i ? null : h))}
            >
              {s.icon && <img src={s.icon} alt="" aria-hidden className="live-glow" />}
              <span className="live-head">
                {s.icon ? (
                  <img src={s.icon} alt="" width={64} height={64} className="live-icon" />
                ) : (
                  <span className="live-icon live-letter" aria-hidden>{s.name.slice(0, 1)}</span>
                )}
                <span className="live-arrow" aria-hidden>↗</span>
              </span>
              <span className="live-name">{s.name}</span>
              {tag && <span className="live-tag">{tag}</span>}
              <span className="live-host"><span className="live-dot" aria-hidden />{host(s.url)}</span>
              {desc && <Overlay style={style} s={s} desc={desc} on={on} lang={lang} i={i} />}
            </a>
          </li>
        )
      })}
    </ul>
  )
}
