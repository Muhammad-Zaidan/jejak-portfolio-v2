import { getSite } from '@/lib/content'
import { dict, hasLocale, type Locale } from '@/lib/i18n'
import { ogCard } from '@/lib/og'

// The card for every page without its own: the home page, Projects, Writing, About, Contact.

export async function GET(_req: Request, { params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params
  const lang: Locale = hasLocale(raw) ? raw : 'id'
  const site = await getSite(lang)
  return ogCard({ kicker: dict[lang].role, title: site.home.line || dict[lang].home.line, excerpt: dict[lang].intro, author: site.name })
}
