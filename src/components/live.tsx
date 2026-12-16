'use client'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import type { Locale } from '@/lib/i18n'
import type { LiveSite } from '@/lib/site'

const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

const hint = { id: 'Ketuk lagi untuk membuka', en: 'Tap again to open' }

/**
 * The live-sites grid, like a shelf of apps: each card shows the app's own icon, its name and a short line. Point at
 * a card (or focus it) and its description slides up over it; on a touch screen the first tap shows the description
 * and the second opens the site. The list, descriptions included, is edited in /admin/site; a site saved without an
 * icon gets a tile with its first letter.
 */
export function Live({ lang, open, sites }: { lang: Locale; open: string; sites: LiveSite[] }) {
  const [shown, setShown] = useState<number | null>(null)
  const grid = useRef<HTMLUListElement>(null)

  // A tap anywhere outside the grid puts the open card back.
  useEffect(() => {
    if (shown === null) return
    const away = (e: PointerEvent) => {
      if (!grid.current?.contains(e.target as Node)) setShown(null)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [shown])

  function tap(e: MouseEvent<HTMLAnchorElement>, i: number, hasDesc: boolean) {
    if (!hasDesc || shown === i) return
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    e.preventDefault()
    setShown(i)
  }

  return (
    <ul className="live-grid" ref={grid}>
      {sites.map((s, i) => {
        const tag = s.tag[lang] || s.tag.id || s.tag.en
        const desc = s.desc[lang] || s.desc.id || s.desc.en
        return (
          <li key={`${s.url}-${i}`} style={{ '--i': i } as CSSProperties}>
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`live-card group${shown === i ? ' is-shown' : ''}`}
              aria-label={`${s.name}${desc ? `: ${desc}` : tag ? `: ${tag}` : ''} (${open})`}
              onClick={(e) => tap(e, i, Boolean(desc))}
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
                  <span className="live-more-name">{s.name}</span>
                  <span className="live-desc">{desc}</span>
                  <span className="live-more-foot">
                    <span className="live-more-host">{host(s.url)} ↗</span>
                    <span className="live-more-tap">{hint[lang === 'en' ? 'en' : 'id']}</span>
                  </span>
                </span>
              )}
            </a>
          </li>
        )
      })}
    </ul>
  )
}
