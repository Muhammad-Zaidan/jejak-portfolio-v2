import type { Metadata } from 'next'
import { ViewTransition, type CSSProperties } from 'react'
import { notFound } from 'next/navigation'
import '../../globals.css'
import { fontVars } from '../../fonts'
import { Footer, Header } from '@/components/site'
import { SmoothScroll } from '@/components/smooth-scroll'
import { getSite } from '@/lib/content'
import { dict, hasLocale, locales, pageAlternates, site as env } from '@/lib/i18n'
import { ThemeScript } from '@/components/theme'

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }))
}

export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params
  const t = dict[hasLocale(lang) ? lang : 'id']
  const site = await getSite(hasLocale(lang) ? lang : 'id')
  return {
    metadataBase: new URL(env.url),
    title: { default: `${site.name} · ${t.role}`, template: `%s · ${site.name}` },
    description: t.intro,
    applicationName: site.name,
    authors: [{ name: site.name, url: env.url }],
    creator: site.name,
    // the home page's own; every other page sets its own canonical
    alternates: { ...pageAlternates(lang), types: { 'application/rss+xml': `/${lang}/rss.xml` } },
    openGraph: { type: 'website', siteName: site.name, images: [{ url: `/${lang}/card.png`, width: 1200, height: 630, alt: site.name }], locale: lang === 'en' ? 'en_US' : 'id_ID', alternateLocale: lang === 'en' ? 'id_ID' : 'en_US' },
    twitter: { card: 'summary_large_image', images: [`/${lang}/card.png`] },
    robots: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
    verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
  }
}

export default async function SiteLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params
  if (!hasLocale(lang)) notFound()
  const site = await getSite(lang)
  return (
    <html lang={lang} className={fontVars} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="v2 min-h-dvh overflow-x-clip" style={site.accent ? ({ '--orange': site.accent } as CSSProperties) : undefined}>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-3 focus:bg-[var(--bg)]">
          {lang === 'id' ? 'Lompat ke isi' : 'Skip to content'}
        </a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org', '@type': 'Person', name: site.name, url: env.url, jobTitle: dict[lang].role,
              sameAs: [site.github, site.linkedin, site.instagram].filter(Boolean),
            }).replace(/</g, '\\u003c'),
          }}
        />
        <Header lang={lang} name={site.name} />
        <SmoothScroll />
        {/* each page fades and rises in on navigation; the header and footer stay put */}
        <ViewTransition default="page">
          <main id="main">{children}</main>
        </ViewTransition>
        <Footer lang={lang} site={site} />
      </body>
    </html>
  )
}
