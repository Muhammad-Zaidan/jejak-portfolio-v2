'use client'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import type { Locale } from '@/lib/i18n'
import type { LiveSite } from '@/lib/site'

const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app'

const hint = { id: 'Ketuk lagi untuk membuka', en: 'Tap again to open' }

/** How a card shows its description. Picked with ?gaya= while the owner compares them; "ketik" otherwise. */
type Style = 'ketik' | 'sapu' | 'buka'
const styles: Style[] = ['ketik', 'sapu', 'buka']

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
 * card (or focus it) and its description comes up in one of three ways (see `Style`); on a touch screen the first
 * tap shows the description and the second opens the site. The list, descriptions included, is edited in
 * /admin/site; a site saved without an icon gets a tile with its first letter.
 */
export function Live({ lang, open, sites }: { lang: Locale; open: string; sites: LiveSite[] }) {
  const [style, setStyle] = useState<Style>('ketik')
  const [hover, setHover] = useState<number | null>(null)
  const [shown, setShown] = useState<number | null>(null)
  const grid = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const g = new URLSearchParams(location.search).get('gaya') as Style | null
    if (g && styles.includes(g)) setStyle(g)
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
              {desc && (
                <span className="live-more" aria-hidden>
                  {style === 'ketik' ? (
                    <>
                      <span className="live-prompt">~/{slug(s.name)} $ cat {lang === 'en' ? 'about' : 'tentang'}.txt</span>
                      <span className="live-desc"><TypeOut text={desc} on={on} /></span>
                    </>
                  ) : (
                    <>
                      <span className="live-more-name">{s.name}</span>
                      <span className="live-desc">{desc}</span>
                    </>
                  )}
                  <span className="live-more-foot">
                    <span className="live-more-host">{host(s.url)} ↗</span>
                    <span className="live-more-tap">{hint[lang === 'en' ? 'en' : 'id']}</span>
                  </span>
                </span>
              )}
              {style === 'sapu' && <span className="live-scan" aria-hidden />}
            </a>
          </li>
        )
      })}
    </ul>
  )
}
