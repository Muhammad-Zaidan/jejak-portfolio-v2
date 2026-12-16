import type { CSSProperties } from 'react'
import type { Locale } from '@/lib/i18n'
import type { LiveSite } from '@/lib/site'

const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

/**
 * The live-sites grid, like a shelf of apps: each card carries the app's own icon, and on hover the icon lifts and
 * its colours bleed into the card behind it. The whole card opens the site in a new tab. The list is edited in
 * /admin/site; a site saved without an icon gets a tile with its first letter.
 */
export function Live({ lang, open, sites }: { lang: Locale; open: string; sites: LiveSite[] }) {
  return (
    <ul className="live-grid">
      {sites.map((s, i) => {
        const tag = s.tag[lang] || s.tag.id || s.tag.en
        const desc = s.desc[lang] || s.desc.id || s.desc.en
        return (
          <li key={`${s.url}-${i}`} style={{ '--i': i } as CSSProperties}>
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="live-card group" aria-label={`${s.name}${tag ? `: ${tag}` : ''} (${open})`}>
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
              {desc && <span className="live-desc">{desc}</span>}
              <span className="live-host"><span className="live-dot" aria-hidden />{host(s.url)}</span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}
