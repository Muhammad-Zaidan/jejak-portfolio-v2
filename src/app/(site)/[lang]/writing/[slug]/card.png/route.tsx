import { catName, getSharedEntry, getSite, listCategories, readMinutes, tr } from '@/lib/content'
import { dict, hasLocale, type Locale } from '@/lib/i18n'
import { ogCard } from '@/lib/og'


export async function GET(_req: Request, { params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang: raw, slug } = await params
  const lang: Locale = hasLocale(raw) ? raw : 'id'
  const [e, site, cats] = await Promise.all([getSharedEntry(slug), getSite(lang), listCategories()])
  if (!e) return ogCard({ kicker: '', title: site.name, excerpt: dict[lang].intro, author: site.name })
  const date = e.published_at ? new Date(e.published_at).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
  return ogCard({
    kicker: catName(cats, e.category, lang),
    title: tr(e, 'title', lang),
    excerpt: tr(e, 'excerpt', lang),
    meta: [date, `${readMinutes(tr(e, 'body', lang))} ${dict[lang].readMin}`].filter(Boolean).join(' · '),
    cover: e.cover_url,
    author: site.name,
  })
}
