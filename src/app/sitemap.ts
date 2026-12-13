import type { MetadataRoute } from 'next'
import { listPublicEntries, listTags } from '@/lib/content'
import { locales, site } from '@/lib/i18n'

/** Every public page in both languages, each pointing at its twin, with when it last changed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [entries, tags] = await Promise.all([listPublicEntries(), listTags()])
  const newest = entries[0]?.updated_at
  const pages: { path: string; modified?: string; priority: number }[] = [
    { path: '', modified: newest, priority: 1 },
    { path: '/projects', modified: newest, priority: 0.8 },
    { path: '/writing', modified: newest, priority: 0.8 },
    { path: '/about', priority: 0.6 },
    { path: '/contact', priority: 0.4 },
    ...entries.map((e) => ({ path: `/writing/${e.slug}`, modified: e.updated_at, priority: 0.7 })),
    ...tags.map((t) => ({ path: `/tags/${t.slug}`, priority: 0.4 })),
  ]
  return pages.flatMap((p) =>
    locales.map((l) => ({
      url: `${site.url}/${l}${p.path}`,
      lastModified: p.modified,
      priority: p.priority,
      alternates: { languages: Object.fromEntries(locales.map((x) => [x, `${site.url}/${x}${p.path}`])) },
    })),
  )
}
