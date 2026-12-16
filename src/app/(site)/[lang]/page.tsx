import Link from 'next/link'
import { ViewTransition, type CSSProperties } from 'react'
import { Cover } from '@/components/cover'
import { Marquee } from '@/components/marquee'
import { Hologram } from '@/components/hologram'
import { Rail } from '@/components/rail'
import { Traits } from '@/components/traits'
import { Talk } from '@/components/talk'
import { Live } from '@/components/live'
import { defaultLive } from '@/lib/live'
import { onlineLive } from '@/lib/site'
import { Preloader } from '@/components/preloader'
import { Scrub } from '@/components/scrub'
import { Process } from '@/components/process'
import { catName, listCategories, getSite, listProjects, listPublicEntries, readMinutes, tr, type Entry } from '@/lib/content'
import { dict, hasLocale, type Locale } from '@/lib/i18n'
import { configured } from '@/lib/supabase'
import { pad, socials } from '@/components/site'

type Row = { href: string; title: string; meta: string; excerpt?: string; tags?: string[]; entry?: Entry }

export default async function Home({ params }: PageProps<'/[lang]'>) {
  const { lang: raw } = await params
  const lang: Locale = hasLocale(raw) ? raw : 'id'
  const t = dict[lang]
  const [site, projects, entries, cats] = await Promise.all([getSite(lang), listProjects(), listPublicEntries(), listCategories()])
  const h = site.home
  const shown = (id: string) => !site.hide.includes(id)
  // selected work: project articles the owner featured, or all of them if none is picked yet
  const picked = projects.some((p) => p.featured) ? projects.filter((p) => p.featured) : projects

  // Until Supabase is connected the page shows labelled samples, so the design can be judged full.
  const demo = !configured
  const projectRows: Row[] = demo
    ? [
        { href: '#', title: 'Monitor panel surya', meta: 'Hardware' },
        { href: '#', title: 'HMI lini produksi', meta: 'Industri' },
        { href: '#', title: 'Personal OS', meta: 'Software' },
        { href: '#', title: 'Pengendali motor STM32', meta: 'Embedded' },
        { href: '#', title: 'Dashboard energi gedung', meta: 'Software' },
        { href: '#', title: 'Sensor kualitas udara', meta: 'Hardware' },
      ]
    : picked.slice(0, 8).map((p) => ({
        href: `/${lang}/writing/${p.slug}`,
        title: tr(p, 'title', lang),
        meta: p.tags.find((x) => x !== 'contoh') ?? p.published_at?.slice(0, 4) ?? '',
        excerpt: tr(p, 'excerpt', lang),
        tags: p.tags.filter((x) => x !== 'contoh').slice(0, 3),
        entry: p,
      }))
  const posts = entries.filter((e) => e.category !== 'project').slice(0, 8)
  const now = site.now || (demo ? 'Personal OS' : picked[0] ? tr(picked[0], 'title', lang) : null)
  const nowHref = !site.now && picked[0] ? `/${lang}/writing/${picked[0].slug}` : `/${lang}/projects`

  return (
    <div className="home">
      <Preloader name={site.name} />

      <div id="home-main">
        {/* Hero: giant type drifting behind the figure; the pointer turns the 3D figure into a hologram. */}
        <section className="hero relative h-[100svh] min-h-[620px] overflow-hidden">
          <h1 className="sr-only">{site.name}. {h.line}</h1>
          <Hologram hint={h.hint} />
          <div className="hero-name">
            <Marquee rows={[`${site.name} — `]} />
          </div>
          <p className="hero-locate">
            <span className="max-w-[6.5em]">{h.located}</span>
            <span className="hero-globe" aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 3 2.6 15 0 18M12 3c-2.6 3-2.6 15 0 18" />
              </svg>
            </span>
          </p>
          <p className="hero-role">{h.roles}</p>
        </section>

        {shown('siapa') && (
        <Chapter id="siapa" label={h.who}>
          {/* who I am: a headline with serif accents, a quieter line set off to the side, and what is on the desk now */}
          <div className="who-intro">
            <p className="who-head display-font rise">
              {h.whoBody.split(/(\*[^*]+\*)/).map((part, i) => (part.startsWith('*') ? <em key={i}>{part.slice(1, -1)}</em> : <span key={i}>{part}</span>))}
            </p>
            <p className="who-sub rise">{h.whoSub}</p>
            {now && (
              <Link href={nowHref} className="now-card">
                <span className="now-eq" aria-hidden><i /><i /><i /><i /><i /></span>
                <span className="now-text">
                  <span className="now-label">{h.now}</span>
                  <span className="now-title">{now}</span>
                </span>
                <span className="now-arrow" aria-hidden>↗</span>
              </Link>
            )}
          </div>
        </Chapter>
        )}
        {shown('siapa') && <Traits words={h.words as [string, string][]} stories={h.stories as [string, string][]} hints={h.eggs} label={h.values} />}

        {shown('apa') && projectRows.length > 0 && (
        <Chapter id="apa" label={h.what}>
          <p className="rise max-w-[30ch] text-[clamp(1.35rem,2.4vw,2rem)] leading-[1.25]">{h.whatIntro}</p>
          {demo && <p className="mt-3 text-sm text-[var(--soft)]">{h.sample}</p>}
          {/* Selected work as a stack of large cards: each one slides up and settles over the last as you scroll. */}
          {projectRows.length > 0 && (
            <>
              <ol className="showcase" aria-label={h.projects}>
                {projectRows.map((r, i) => (
                  <li key={r.title} className="show-card" style={{ '--i': i } as CSSProperties}>
                    <Link href={r.href} className="show-inner group">
                      <span className="show-cover" aria-hidden>{r.entry ? <Cover e={r.entry} label={catName(cats, 'project', lang)} /> : <span className="show-cover-empty">{r.title[0]}</span>}</span>
                      <span className="show-body">
                        <span className="show-top">
                          <span className="show-num">{String(i + 1).padStart(2, '0')}</span>
                          <span className="show-tags">{(r.tags?.length ? r.tags : [r.meta]).filter(Boolean).map((tag) => <span key={tag}>{tag}</span>)}</span>
                        </span>
                        <span className="show-title display-font">{r.title}</span>
                        {r.excerpt && <span className="show-excerpt">{r.excerpt}</span>}
                        <span className="show-cta">{h.viewProject} <span className="show-arrow" aria-hidden>→</span></span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
              <Link href={`/${lang}/projects`} className="show-all link">{t.allProjects} →</Link>
            </>
          )}
        </Chapter>
        )}

        {/* Sites that are already online: a grid of cards, each opening the site itself. */}
        {shown('live') && onlineLive(site.live, defaultLive).length > 0 && (
        <Chapter id="live" label={h.live}>
          <p className="rise max-w-[30ch] text-[clamp(1.35rem,2.4vw,2rem)] leading-[1.25]">{h.liveIntro}</p>
          <Live lang={lang} open={h.liveOpen} sites={onlineLive(site.live, defaultLive)} />
        </Chapter>
        )}

        {/* Writing on show: the section pins while big cards glide past sideways. */}
        {shown('tulisan') && posts.length > 0 && (
          <Rail label={h.writing}>
            <div className="rail-intro">
              <h2 className="display-font text-[clamp(3.4rem,8vw,7.5rem)] leading-[0.88]!">{h.writing}</h2>
              <p className="mt-6 max-w-[26ch] text-[clamp(1.15rem,1.7vw,1.45rem)] leading-snug text-[var(--soft)]">{h.writingLine}</p>
              <p className="mt-8 flex flex-wrap gap-2">
                {cats.map((x) => x.slug).filter((c) => c !== 'project' && entries.some((e) => e.category === c)).map((c) => (
                  <span key={c} className="rounded-full border border-[var(--line)] px-3 py-1 text-sm">
                    {catName(cats, c, lang)} <span className="text-[var(--orange)]">{entries.filter((e) => e.category === c).length}</span>
                  </span>
                ))}
              </p>
            </div>
            {posts.map((e, i) => (
              <Link key={e.id} href={`/${lang}/writing/${e.slug}`} className="rail-card group" style={{ '--i': i } as CSSProperties}>
                <ViewTransition name={`cover-${e.slug}`} share="morph" default="none">
                  <span className="rail-thumb"><Cover e={e} /></span>
                </ViewTransition>
                <span className="mt-4 flex justify-between gap-4 text-sm text-[var(--soft)]">
                  <span>{catName(cats, e.category, lang)}</span>
                  <span className="text-[var(--orange)]">{readMinutes(tr(e, 'body', lang))} {t.readMin}</span>
                </span>
                <span className="display-font mt-2 block text-[clamp(1.7rem,2.4vw,2.4rem)] leading-[1]! transition-colors group-hover:text-[var(--orange)]">{tr(e, 'title', lang)}</span>
                {tr(e, 'excerpt', lang) && <span className="mt-3 line-clamp-2 text-[var(--soft)]">{tr(e, 'excerpt', lang)}</span>}
              </Link>
            ))}
            <Link href={`/${lang}/writing`} className="rail-end group">
              <span className="rail-end-circle">→</span>
              <span className="display-font mt-6 text-3xl transition-colors group-hover:text-[var(--orange)]">{h.allWriting}</span>
            </Link>
          </Rail>
        )}

        {/* How I work, acted out by the page as the visitor scrolls. */}
        {shown('bagaimana') && (
        <Chapter id="bagaimana" label={h.how}>
          <p className="max-w-[34ch] text-[clamp(1.35rem,2.4vw,2rem)] leading-[1.25]">{h.howIntro}</p>
          <Process steps={h.steps} />
        </Chapter>
        )}

        {shown('kenapa') && (
        <Chapter id="kenapa" label={h.why}>
          <Scrub
            text={`${h.whyText} ${h.whyAccent}`}
            className="display-font max-w-[22ch] text-[clamp(2.2rem,5.4vw,5rem)] leading-[1.02]!"
          />
        </Chapter>
        )}

        {shown('bicara') && (
        <section id="bicara" className={`${pad} talk py-28 sm:py-40`}>
          <Talk email={site.email} socials={socials(site)} formHref={`/${lang}/contact`} t={h} />
        </section>
        )}
      </div>
    </div>
  )
}

/** One chapter of the story: its name stays pinned on the left with a bar that fills as you read. */
function Chapter({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className={`chapter ${pad} grid gap-8 py-24 sm:py-36 lg:grid-cols-[16rem_1fr]`}>
      <div className="lg:sticky lg:top-10 lg:self-start">
        <h2 id={`${id}-t`} className="display-font text-4xl sm:text-5xl">{label}</h2>
        <div className="mt-6 hidden h-40 w-[3px] bg-[var(--line)] lg:block" aria-hidden>
          <div className="chapter-bar h-full w-full bg-[var(--orange)]" />
        </div>
      </div>
      <div>{children}</div>
    </section>
  )
}
