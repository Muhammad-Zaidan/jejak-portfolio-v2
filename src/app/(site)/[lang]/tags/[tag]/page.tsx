import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { PageHead, PostCard, wrap } from '@/components/site'
import { catName, listCategories, listPublicEntries, listTags, shownTags, tagSlug } from '@/lib/content'
import { dict, hasLocale, type Locale } from '@/lib/i18n'

type Props = PageProps<'/[lang]/tags/[tag]'>

async function find(slug: string) {
  return (await listTags()).find((t) => t.slug === slug)
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, tag } = await params
  const lang: Locale = hasLocale(raw) ? raw : 'id'
  const t = await find(tag)
  if (!t) return {}
  const description = lang === 'id' ? `${t.count} tulisan dan proyek tentang ${t.tag}.` : `${t.count} posts and projects about ${t.tag}.`
  return {
    title: `#${t.tag}`,
    description,
    alternates: { canonical: `/${lang}/tags/${t.slug}`, languages: { id: `/id/tags/${t.slug}`, en: `/en/tags/${t.slug}` } },
    openGraph: { title: `#${t.tag}`, description, url: `/${lang}/tags/${t.slug}`, images: [`/${lang}/card.png`] },
  }
}

/** Every public post carrying one tag, plus the other tags to wander on to. */
async function TagView({ params }: Props) {
  const { lang: raw, tag } = await params
  const lang: Locale = hasLocale(raw) ? raw : 'id'
  const [t, all, entries, cats] = await Promise.all([find(tag), listTags(), listPublicEntries(), listCategories()])
  if (!t) notFound()
  const posts = entries.filter((e) => shownTags(e).some((x) => tagSlug(x) === t.slug))
  return (
    <>
      <PageHead index={`${posts.length} ${dict[lang].nav.writing.toLowerCase()}`} title={`#${t.tag}`}>
        {lang === 'id' ? 'Semua tulisan dan proyek dengan tag ini.' : 'Every post and project with this tag.'}
      </PageHead>
      <section className={`${wrap} mt-14 pb-28`}>
        <ul className="post-grid">
          {posts.map((e, i) => <PostCard key={e.id} e={e} lang={lang} cat={catName(cats, e.category, lang)} n={posts.length - i} />)}
        </ul>
        {all.length > 1 && (
          <p className="mt-16 flex flex-wrap gap-2">
            {all.filter((x) => x.slug !== t.slug).map((x) => (
              <Link key={x.slug} href={`/${lang}/tags/${x.slug}`} className="tag-chip">#{x.tag} <span className="text-[var(--orange)]">{x.count}</span></Link>
            ))}
          </p>
        )}
      </section>
    </>
  )
}

export default function TagPage(props: Props) {
  return (
    <Suspense fallback={<div className={`${wrap} pt-24 note`}>…</div>}>
      <TagView {...props} />
    </Suspense>
  )
}
