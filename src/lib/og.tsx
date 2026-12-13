// Share cards (Open Graph): what WhatsApp, X, LinkedIn and friends show when a link is pasted.
import { ImageResponse } from 'next/og'
import { site } from './i18n'

export const ogSize = { width: 1200, height: 630 }

/** One weight of a Google font, cut down to the letters it has to draw (Satori needs TTF/OTF, not woff2). */
async function font(family: string, weight: number, text?: string) {
  // text: subset to just these letters (small and fast); without it the whole face, whose spacing is more even
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}:wght@${weight}${text ? `&text=${encodeURIComponent(text)}` : ''}`)).text()
  const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1]
  if (!url) throw new Error(`font ${family} ${weight} not available`)
  return (await fetch(url)).arrayBuffer()
}

/** A cover photo as a data URL, only if it is a format the renderer draws; anything else is left out. */
async function photo(url: string | null) {
  if (!url) return null
  try {
    const res = await fetch(url)
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !/^image\/(png|jpe?g)$/.test(type)) return null
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
  } catch {
    return null
  }
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/**
 * The card: paper background, the red mark and name on top, the title large in the display face, a line of summary,
 * and the address with date and reading time at the foot. A cover photo, when there is one, sits on the right.
 */
export async function ogCard({ kicker, title, excerpt = '', meta = '', cover = null, author }: { kicker: string; title: string; excerpt?: string; meta?: string; cover?: string | null; author: string }) {
  const host = new URL(site.url).host
  title = clip(title, 110)
  excerpt = clip(excerpt, 150)
  const img = await photo(cover)
  const [display, regular, medium] = await Promise.all([font('Bricolage Grotesque', 700, title), font('Geist', 400), font('Geist', 500)])
  const size = title.length < 36 ? 84 : title.length < 64 ? 68 : 56
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#f7f6f3', color: '#121212', padding: '60px 68px', fontFamily: 'Geist' }}>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 26, fontWeight: 500 }}>
            <div style={{ width: 22, height: 22, borderRadius: 999, background: '#ff3b30' }} />
            <span>{author}</span>
            {kicker && <span style={{ color: '#ff3b30' }}>· {kicker}</span>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div style={{ fontFamily: 'Bricolage', fontSize: size, lineHeight: 1.02, letterSpacing: -2, display: 'block', lineClamp: 3 }}>{title}</div>
            {excerpt && <div style={{ fontSize: 28, lineHeight: 1.35, color: '#6a6863', display: 'block', lineClamp: 2, maxWidth: 900 }}>{excerpt}</div>}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(18,18,18,0.14)', paddingTop: 22, fontSize: 24, color: '#6a6863' }}>
            <span>{host}</span>
            <span style={{ color: '#121212' }}>{meta}</span>
          </div>
        </div>
        {img && (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img src={img} width={380} height={510} style={{ marginLeft: 56, objectFit: 'cover', borderRadius: 28 }} />
        )}
      </div>
    ),
    {
      ...ogSize,
      fonts: [
        { name: 'Bricolage', data: display, weight: 700, style: 'normal' },
        { name: 'Geist', data: regular, weight: 400, style: 'normal' },
        { name: 'Geist', data: medium, weight: 500, style: 'normal' },
      ],
    },
  )
}
