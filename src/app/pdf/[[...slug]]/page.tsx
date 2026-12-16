import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Fragment, Suspense, type CSSProperties, type ReactNode } from 'react'
import { LogoMark } from '@/components/logo'
import { getPdf, getSite, listProjects, tr, shownTags } from '@/lib/content'
import { dict, site as env } from '@/lib/i18n'
import { defaultLive } from '@/lib/live'
import { onlineLive } from '@/lib/site'
import { liveKey, presetsOf, rows, say, skillGroups, storiesOf, type BlockId, type Preset, type Story } from '@/lib/pdf'
import { Toolbar } from '../toolbar'

type Props = PageProps<'/pdf/[[...slug]]'>
type Lang = 'id' | 'en'

const L = {
  id: {
    folio: 'Portofolio', for: 'Untuk posisi', index: 'Isi', sheet: 'Lembar', profile: 'Profil', values: 'Nilai yang saya pegang',
    experience: 'Pengalaman', education: 'Pendidikan', skills: 'Keahlian', project: 'Proyek', problem: 'Masalah', approach: 'Cara',
    result: 'Hasil', role: 'Peran', year: 'Tahun', stack: 'Alat', link: 'Tautan', code: 'Kode', more: 'Yang juga sudah online',
    moreSub: 'Aplikasi lain yang bisa dibuka dan dicoba sekarang.', close: 'Penutup', web: 'Versi lengkap dan terbaru',
    cover: 'Sampul', live: 'Live', moreClose: 'Laman lain dan kontak',
  },
  en: {
    folio: 'Portfolio', for: 'For the role of', index: 'Contents', sheet: 'Sheet', profile: 'Profile', values: 'What I hold to',
    experience: 'Experience', education: 'Education', skills: 'Skills', project: 'Project', problem: 'Problem', approach: 'Approach',
    result: 'Result', role: 'Role', year: 'Year', stack: 'Tools', link: 'Link', code: 'Code', more: 'Also online',
    moreSub: 'Other apps to open and try right now.', close: 'Closing', web: 'Full and latest version',
    cover: 'Cover', live: 'Live', moreClose: 'More apps and contact',
  },
}

/** A project the PDF can show: a live app or a project article. */
type Item = { key: string; kind: 'live' | 'entry'; name: string; tag: string; desc: string; url: string; repo: string; icon: string; cover: string; tags: string[]; year: string }

const host = (u: string) => u.replace(/^https?:\/\//, '').replace(/\/$/, '')
/** *word* marks the accent words in the owner's copy. */
const accent = (s: string) => s.split(/\*([^*]+)\*/g).map((p, i) => (i % 2 ? <em key={i}>{p}</em> : <Fragment key={i}>{p}</Fragment>))

async function load(slug: string | undefined) {
  const pdf = await getPdf()
  const presets = presetsOf(pdf)
  const preset = slug ? presets.find((p) => p.slug === slug) : presets[0]
  if (!preset) return null
  const lang = preset.lang
  const [site, projects] = await Promise.all([getSite(lang), listProjects()])
  const items = new Map<string, Item>()
  for (const s of onlineLive(site.live, defaultLive))
    items.set(liveKey(s.name), { key: liveKey(s.name), kind: 'live', name: s.name, tag: say(s.tag, lang), desc: say(s.desc, lang), url: s.url, repo: s.repo ?? '', icon: s.icon, cover: '', tags: [], year: '' })
  for (const e of projects) {
    const key = `entry:${e.id}`
    items.set(key, {
      key, kind: 'entry', name: tr(e, 'title', lang), tag: tr(e, 'excerpt', lang), desc: tr(e, 'excerpt', lang),
      url: `${env.url}/${lang}/writing/${e.slug ?? ''}`, repo: '', icon: '', cover: e.cover_url ?? '', tags: shownTags(e),
      year: e.published_at ? e.published_at.slice(0, 4) : '',
    })
  }
  return { pdf, presets, preset, lang, site, items, stories: storiesOf(pdf) }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const d = await load(slug?.[0])
  if (!d) return {}
  // the browser names the saved PDF after the title
  return { title: [d.site.name, L[d.lang].folio, d.preset.target].filter(Boolean).join(' · ') }
}

export default function PdfPage(props: Props) {
  return (
    <Suspense fallback={null}>
      <Sheets {...props} />
    </Suspense>
  )
}

type Sheet = { id: string; title: string; body: ReactNode }

async function Sheets({ params }: Props) {
  const { slug } = await params
  if (slug && slug.length > 1) notFound()
  const d = await load(slug?.[0])
  if (!d) notFound()
  const { preset, lang, site, items, stories, pdf } = d
  const l = L[lang]
  const t = dict[lang]
  const picked = preset.picks.map((k) => items.get(k)).filter((x): x is Item => Boolean(x))
  const rest = [...items.values()].filter((i) => i.kind === 'live' && !preset.picks.includes(i.key))
  const prof = pdf.profile[lang] ?? { experience: '', education: '', skills: '' }

  const sheets: Sheet[] = []
  const together = preset.blocks.includes('laman') && preset.blocks.includes('penutup') && rest.length > 0
  const add = (b: BlockId) => {
    if (b === 'profil') sheets.push({ id: 'profil', title: l.profile, body: <ProfileSheet lang={lang} site={site} prof={prof} /> })
    if (b === 'proyek')
      picked.forEach((it, i) =>
        sheets.push({ id: it.key, title: it.name, body: <ProjectSheet lang={lang} item={it} story={stories.get(it.key)} n={i + 1} /> }),
      )
    // with a closing page too, the other apps sit on it instead of on a page of their own
    if (b === 'laman' && rest.length && !together) sheets.push({ id: 'laman', title: l.more, body: <MoreSheet lang={lang} items={rest} /> })
    if (b === 'penutup')
      sheets.push({ id: 'penutup', title: together ? l.moreClose : l.close, body: <CloseSheet lang={lang} site={site} line={site.home.talkLine} more={together ? rest : []} /> })
  }
  preset.blocks.forEach(add)
  const all: Sheet[] = [{ id: 'sampul', title: l.cover, body: null }, ...sheets]
  const total = all.length
  all[0].body = <CoverSheet lang={lang} site={site} preset={preset} pitch={preset.pitch || site.home.line.replace(/\*/g, '')} index={sheets.map((s, i) => ({ title: s.title, n: i + 2 }))} />

  return (
    <>
      <Toolbar presets={d.presets.map((p) => ({ slug: p.slug, name: p.name }))} current={preset.slug} lang={lang} />
      <div className="sheets" lang={lang} style={site.accent ? ({ '--pdf-accent': site.accent } as CSSProperties) : undefined}>
        {all.map((s, i) => (
          <section key={s.id} id={`lembar-${i + 1}`} className={`sheet sheet-${s.id === 'sampul' ? 'cover' : s.id.split(':')[0]}`} aria-label={`${l.sheet} ${i + 1}: ${s.title}`}>
            <Frame />
            <div className="sheet-body">{s.body}</div>
            <footer className="tb">
              <span className="tb-mark"><LogoMark /></span>
              <span className="tb-cell tb-who">
                <small>{l.folio}</small>
                {site.name}
              </span>
              <span className="tb-cell tb-what">
                <small>{i === 0 ? (preset.target ? l.for : l.folio) : l.sheet}</small>
                {i === 0 ? preset.target || host(env.url) : s.title}
              </span>
              <span className="tb-cell tb-n">
                <small>{l.sheet}</small>
                <span>{String(i + 1).padStart(2, '0')}<i>/{String(total).padStart(2, '0')}</i></span>
              </span>
            </footer>
          </section>
        ))}
      </div>
    </>
  )
}

/** The drawing-sheet border: zone numbers across, letters down, as on an engineering drawing. */
function Frame() {
  return (
    <div className="frame" aria-hidden>
      <div className="frame-x">{[1, 2, 3, 4].map((n) => <span key={n}>{n}</span>)}</div>
      <div className="frame-x frame-b">{[1, 2, 3, 4].map((n) => <span key={n}>{n}</span>)}</div>
      <div className="frame-y">{['A', 'B', 'C', 'D', 'E'].map((n) => <span key={n}>{n}</span>)}</div>
      <div className="frame-y frame-r">{['A', 'B', 'C', 'D', 'E'].map((n) => <span key={n}>{n}</span>)}</div>
    </div>
  )
}

type SiteT = Awaited<ReturnType<typeof getSite>>

/** Contacts as links that still work inside the PDF. */
function contacts(site: SiteT) {
  const wa = site.whatsapp.match(/(\d{8,})/)?.[1]
  return [
    ['Email', site.email, `mailto:${site.email}`],
    wa ? ['WhatsApp', `+${wa.replace(/^(\d{2})(\d{3})(\d{4})(\d+)$/, '$1 $2-$3-$4')}`, site.whatsapp] : null,
    site.linkedin ? ['LinkedIn', host(site.linkedin).replace(/^www\./, ''), site.linkedin] : null,
    site.github ? ['GitHub', host(site.github), site.github] : null,
    ['Web', host(env.url), env.url],
  ].filter((x): x is string[] => Boolean(x))
}

function CoverSheet({ lang, site, preset, pitch, index }: { lang: Lang; site: SiteT; preset: Preset; pitch: string; index: { title: string; n: number }[] }) {
  const l = L[lang]
  const [first, ...last] = site.name.split(' ')
  return (
    <div className="cover">
      <p className="cover-kicker">
        <span>{l.folio}</span>
        <span>{site.home.roles}</span>
      </p>
      <h1 className="cover-name">
        {first}
        {last.length > 0 && <span>{last.join(' ')}</span>}
      </h1>
      {preset.target && (
        <p className="cover-for">
          <small>{l.for}</small>
          {preset.target}
        </p>
      )}
      <p className="cover-pitch">{pitch}</p>

      {/* the index drawn as a ladder: each rung a page, its coil the sheet number */}
      <div className="ladder" role="list" aria-label={l.index}>
        <p className="ladder-head">{l.index}</p>
        {index.map((x, i) => (
          <a key={i} role="listitem" className="rung" href={`#lembar-${x.n}`}>
            <span className="rung-tag">%I0.{i}</span>
            <span className="rung-contact" aria-hidden />
            <span className="rung-name">{x.title}</span>
            <span className="rung-wire" aria-hidden />
            <span className="rung-coil">{String(x.n).padStart(2, '0')}</span>
          </a>
        ))}
      </div>

      <ul className="cover-contacts">
        {contacts(site).map(([k, v, href]) => (
          <li key={k}>
            <small>{k}</small>
            <a href={href}>{v}</a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ProfileSheet({ lang, site, prof }: { lang: Lang; site: SiteT; prof: { experience: string; education: string; skills: string } }) {
  const l = L[lang]
  const exp = rows(prof.experience)
  const edu = rows(prof.education)
  const skills = skillGroups(prof.skills)
  const solo = !exp.length && !edu.length && !skills.length
  return (
    <div className={`profile${solo ? ' profile-solo' : ''}`}>
      <Head n="P" label={l.profile} />
      <p className="profile-lead">{accent(site.home.whoBody)}</p>
      <p className="profile-sub">{site.home.whoSub}</p>
      <ol className="profile-values" aria-label={l.values}>
        {site.home.words.map(([w, line], i) => (
          <li key={i}>
            <span className="pv-n">0{i + 1}</span>
            <b>{w}.</b>
            <span>{line}</span>
          </li>
        ))}
      </ol>
      <div className="profile-cols">
        {exp.length > 0 && (
          <section>
            <h3>{l.experience}</h3>
            {exp.map(([role, org, when, line], i) => (
              <div key={i} className="cv-row">
                <p className="cv-top"><b>{role}</b>{when && <span className="cv-when">{when}</span>}</p>
                {org && <p className="cv-org">{org}</p>}
                {line && <p className="cv-line">{line}</p>}
              </div>
            ))}
          </section>
        )}
        {edu.length > 0 && (
          <section>
            <h3>{l.education}</h3>
            {edu.map(([what, where, when, line], i) => (
              <div key={i} className="cv-row">
                <p className="cv-top"><b>{what}</b>{when && <span className="cv-when">{when}</span>}</p>
                {where && <p className="cv-org">{where}</p>}
                {line && <p className="cv-line">{line}</p>}
              </div>
            ))}
          </section>
        )}
        {skills.length > 0 && (
          <section className="cv-skills">
            <h3>{l.skills}</h3>
            {skills.map((g, i) => (
              <div key={i} className="skill-row">
                {g.group && <p className="skill-group">{g.group}</p>}
                <p className="skill-items">{g.items.map((x) => <span key={x}>{x}</span>)}</p>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}

function Head({ n, label, right }: { n: string; label: string; right?: string }) {
  return (
    <p className="sheet-head">
      <span className="sh-n">{n}</span>
      <span>{label}</span>
      {right && <span className="sh-right">{right}</span>}
    </p>
  )
}

function ProjectSheet({ lang, item, story, n }: { lang: Lang; item: Item; story?: Story; n: number }) {
  const l = L[lang]
  const s = (p?: { id: string; en: string }) => (p ? say(p, lang) : '')
  const problem = s(story?.problem)
  const approach = s(story?.approach)
  const result = s(story?.result)
  const parts = [[l.problem, problem || item.desc], [l.approach, approach], [l.result, result]].filter(([, v]) => v)
  const image = story?.image || item.cover
  const stack = story?.stack || item.tags.join(', ')
  const meta = [
    [l.role, s(story?.role)],
    [l.year, story?.year || item.year],
    [l.stack, stack],
  ].filter(([, v]) => v)
  return (
    <div className="project">
      <Head n={`P/${String(n).padStart(2, '0')}`} label={l.project} right={item.kind === 'live' ? `● ${l.live}` : undefined} />
      <div className="project-title">
        {item.icon && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="project-icon" src={item.icon} alt="" />
        )}
        <div>
          <h2>{item.name}</h2>
          {item.tag && <p className="project-tag">{item.tag}</p>}
        </div>
      </div>

      <figure className="shot">
        <div className="shot-bar" aria-hidden>
          <i /><i /><i />
          <span>{host(item.url)}</span>
        </div>
        <div className="shot-view">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt={item.name} />
          ) : item.kind === 'live' ? (
            // the live app itself, scaled down; printing keeps what it shows
            <iframe src={item.url} title={item.name} loading="eager" tabIndex={-1} scrolling="no" sandbox="allow-scripts allow-same-origin" />
          ) : (
            <span className="shot-empty">{item.name}</span>
          )}
        </div>
      </figure>

      <div className="story">
        {parts.map(([k, v], i) => (
          <section key={k}>
            <h3><span>0{i + 1}</span>{k}</h3>
            <p>{v}</p>
          </section>
        ))}
      </div>

      <dl className="spec">
        {meta.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
        <div className="spec-link">
          <dt>{l.link}</dt>
          <dd><a href={item.url}>{host(item.url)} ↗</a></dd>
        </div>
        {item.repo && (
          <div className="spec-link">
            <dt>{l.code}</dt>
            <dd><a href={item.repo}>{host(item.repo).replace(/^github\.com\//, 'github/')} ↗</a></dd>
          </div>
        )}
      </dl>
    </div>
  )
}

function MoreList({ items }: { items: Item[] }) {
  return (
    <ul className="more-grid">
      {items.map((it) => (
        <li key={it.key}>
          {it.icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.icon} alt="" />
          ) : (
            <span className="more-letter">{it.name.slice(0, 1)}</span>
          )}
          <div>
            <p className="more-name">{it.name}</p>
            <p className="more-tag">{it.tag}</p>
            <a href={it.url}>{host(it.url)} ↗</a>
          </div>
        </li>
      ))}
    </ul>
  )
}

function MoreSheet({ lang, items }: { lang: Lang; items: Item[] }) {
  const l = L[lang]
  return (
    <div className="more">
      <Head n="L" label={l.more} />
      <p className="more-sub">{l.moreSub}</p>
      <MoreList items={items} />
    </div>
  )
}

function CloseSheet({ lang, site, line, more }: { lang: Lang; site: SiteT; line: string; more: Item[] }) {
  const l = L[lang]
  return (
    <div className="close">
      {more.length > 0 ? (
        <>
          <Head n="L" label={l.more} />
          <p className="more-sub">{l.moreSub}</p>
          <MoreList items={more} />
        </>
      ) : (
        <Head n="—" label={l.close} />
      )}
      <p className="close-line">{line}</p>
      <a className="close-mail" href={`mailto:${site.email}`}>{site.email}</a>
      <ul className="cover-contacts close-contacts">
        {contacts(site).filter(([k]) => k !== 'Email').map(([k, v, href]) => (
          <li key={k}>
            <small>{k === 'Web' ? l.web : k}</small>
            <a href={href}>{v}</a>
          </li>
        ))}
      </ul>
    </div>
  )
}
