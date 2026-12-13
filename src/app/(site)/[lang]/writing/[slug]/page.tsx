import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense, ViewTransition } from 'react'
import { Cover } from '@/components/cover'
import { Comments } from './comments'
import { wrap } from '@/components/site'
import { catName, getSharedEntry, getSite, hasLang, listCategories, readMinutes, shownTags, tagSlug, tr } from '@/lib/content'
import { dict, hasLocale, site as env, type Locale } from '@/lib/i18n'

type Props = PageProps<'/[lang]/writing/[slug]'>

/** The summary search engines and share cards show: the excerpt, or else the opening of the body. */
function summary(e: Parameters<typeof tr>[0], l: Locale) {
  const text = tr(e, 'excerpt', l) || tr(e, 'body', l).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params
  const e = await getSharedEntry(slug)
  if (!e) return {}
  const l: Locale = hasLocale(lang) ? lang : 'id'
  const [site, cats] = await Promise.all([getSite(l), listCategories()])
  const title = tr(e, 'title', l)
  const description = summary(e, l)
  const card = `/${l}/writing/${slug}/card.png`
  return {
    title,
    description,
    keywords: shownTags(e),
    authors: [{ name: site.name, url: env.url }],
    robots: e.visibility === 'unlisted' ? { index: false, follow: false } : undefined,
    alternates: { canonical: `/${l}/writing/${slug}`, languages: { id: `/id/writing/${slug}`, en: `/en/writing/${slug}`, 'x-default': `/id/writing/${slug}` } },
    openGraph: {
      type: 'article', url: `/${l}/writing/${slug}`, images: [{ url: card, width: 1200, height: 630, alt: title }], title, description, siteName: site.name, locale: l === 'id' ? 'id_ID' : 'en_US',
      publishedTime: e.published_at ?? undefined, modifiedTime: e.updated_at, authors: [site.name], tags: shownTags(e), section: catName(cats, e.category, l) || undefined,
    },
    twitter: { card: 'summary_large_image', title, description, images: [card] },
  }
}

async function ArticleView({ params }: Props) {
  const { lang: raw, slug } = await params
  const lang: Locale = hasLocale(raw) ? raw : 'id'
  const t = dict[lang]
  const [e, site, cats] = await Promise.all([getSharedEntry(slug), getSite(lang), listCategories()])
  if (!e) notFound()
  const body = tr(e, 'body', lang)
  const other = lang === 'id' ? 'en' : 'id'
  const date = e.published_at
    ? new Date(e.published_at).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : ''

  const cat = catName(cats, e.category, lang)
  const tags = shownTags(e)
  const url = `${env.url}/${lang}/writing/${e.slug}`
  // structured data: lets search engines show the post as an article with its author, date and image
  const ld = {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: tr(e, 'title', lang), description: summary(e, lang),
    datePublished: e.published_at ?? undefined, dateModified: e.updated_at, inLanguage: lang, mainEntityOfPage: url, url,
    image: e.cover_url ?? `${url}/card.png`, keywords: tags.join(', ') || undefined, articleSection: cat || undefined,
    wordCount: body.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length,
    author: { '@type': 'Person', name: site.name, url: env.url }, publisher: { '@type': 'Person', name: site.name, url: env.url },
  }
  return (
    <article className="pt-10 sm:pt-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <header className={`${wrap} max-w-[1200px]`}>
        <p className="text-sm text-[var(--soft)]">
          <Link href={`/${lang}/${e.category === 'project' ? 'projects' : 'writing'}`} className="link">
            {e.category === 'project' ? t.nav.projects : t.nav.writing}
          </Link>
          {cat && e.category !== 'project' && <> / {cat}</>}
        </p>
        <h1 className="display-font mt-5 text-[clamp(2.8rem,7.5vw,7rem)] leading-[0.9]!">{tr(e, 'title', lang)}</h1>
        {tr(e, 'excerpt', lang) && (
          <p className="mt-8 max-w-[34ch] text-[clamp(1.25rem,2.2vw,1.75rem)] leading-snug text-[var(--soft)]">{tr(e, 'excerpt', lang)}</p>
        )}
        <p className="mt-8 flex flex-wrap gap-x-6 gap-y-1 text-sm text-[var(--soft)]">
          <span>{site.name}</span>
          <span>{date}</span>
          <span className="text-[var(--orange)]">{readMinutes(body)} {t.readMin}</span>
        </p>
      </header>
      <div className={`${wrap} mt-12 max-w-[1200px]`}>
        <ViewTransition name={`cover-${e.slug}`} share="morph" default="none">
          <div className="aspect-[16/8] overflow-hidden bg-[var(--tint)]">
            <Cover e={e} label={cat} />
          </div>
        </ViewTransition>
      </div>
      <div className={`${wrap} max-w-[1200px]`}>
        {!hasLang(e, lang) && (
          <p className="mt-10 max-w-[66ch] bg-[var(--tint)] p-4">
            {t.onlyIn} {t.langName[other]}.
          </p>
        )}
        <div className="article mx-auto mt-14 max-w-[68ch]" dangerouslySetInnerHTML={{ __html: body }} />
        {tags.length > 0 && (
          <p className="mx-auto mt-16 flex max-w-[68ch] flex-wrap gap-2">
            {tags.map((x) => (
              <Link key={x} href={`/${lang}/tags/${tagSlug(x)}`} className="tag-chip">#{x}</Link>
            ))}
          </p>
        )}
        {/* comments load on their own, so the article never waits for them */}
        <Suspense fallback={null}>
          <Comments entry={e.id} lang={lang} />
        </Suspense>
      </div>
    </article>
  )
}

export default function ArticlePage(props: Props) {
  return (
    <Suspense fallback={<div className={`${wrap} pt-24 note`}>…</div>}>
      <ArticleView {...props} />
    </Suspense>
  )
}
