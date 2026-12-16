// Site settings edited in /admin/site. Anything left empty there falls back to the defaults in i18n.ts.
// Pure on purpose (no runtime imports) so the merge rules can be tested directly; loading lives in content.ts.
import type { dict, site } from './i18n'
import type { PdfData } from './pdf'

/** Home-page chapters the owner can switch off. */
export const sections = [
  ['siapa', 'Siapa'],
  ['apa', 'Apa'],
  ['live', 'Laman live'],
  ['tulisan', 'Tulisan'],
  ['bagaimana', 'Bagaimana'],
  ['kenapa', 'Kenapa'],
  ['bicara', 'Mari bicara'],
] as const

/** Per-language copy the owner can override. */
export const copyKeys = ['line', 'roles', 'now', 'whoBody', 'whoSub', 'whatIntro', 'howIntro', 'whyText', 'whyAccent', 'talkLine', 'footer'] as const
type CopyKey = (typeof copyKeys)[number]

export type Copy = Partial<Record<CopyKey, string>> & {
  words?: [string, string][]
  steps?: string[]
  about?: string // HTML from the editor
}

/**
 * One card in the home page's "Laman live" grid. An empty url means "not online yet": the row is kept (so the admin
 * can prepare it) but nothing public shows it until it has an address. repo is the source code, shown in the PDF.
 */
export type LiveSite = { name: string; url: string; icon: string; repo?: string; tag: { id: string; en: string }; desc: { id: string; en: string } }

export type SiteData = {
  name?: string
  email?: string
  github?: string
  linkedin?: string
  instagram?: string
  whatsapp?: string
  accent?: string
  hide?: string[]
  live?: LiveSite[] // absent: the built-in list in live.ts
  pdf?: PdfData // the job-application PDF, set up in /admin/pdf
  id?: Copy
  en?: Copy
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/**
 * A saved live-sites list made safe to render: rows need a name and an http(s) address; an icon must be an https
 * address or one of the bundled /live/ files. Not a list at all means nothing was saved yet (null: use the defaults).
 */
export function cleanLive(v: unknown): LiveSite[] | null {
  if (!Array.isArray(v)) return null
  return v
    .map((r): LiveSite => {
      const o = (r ?? {}) as Record<string, unknown>
      const pair = (x: unknown, max: number) => {
        const p = (x ?? {}) as Record<string, unknown>
        return { id: text(p.id, max), en: text(p.en, max) }
      }
      const icon = text(o.icon, 500)
      const url = text(o.url, 500)
      const repo = text(o.repo, 300)
      return {
        name: text(o.name, 60),
        url: /^https?:\/\/[^\s"'<>]+$/.test(url) ? url : '',
        ...(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(repo) ? { repo } : {}),
        icon: /^https:\/\/[^\s"'<>]+$/.test(icon) || /^\/live\/[\w.-]+$/.test(icon) ? icon : '',
        tag: pair(o.tag, 80),
        desc: pair(o.desc, 240),
      }
    })
    .filter((r) => r.name)
    .slice(0, 24)
}

/**
 * The live list as the public sees it. A row with no address follows the built-in row of the same name, so a site
 * prepared before it went online appears by itself once its address is added to the defaults; rows that still have
 * no address stay hidden.
 */
export function onlineLive(saved: LiveSite[] | null | undefined, defaults: LiveSite[]): LiveSite[] {
  const byName = new Map(defaults.map((d) => [d.name.toLowerCase(), d]))
  return (saved ?? defaults)
    .map((r) => {
      if (r.url) return r
      const d = byName.get(r.name.toLowerCase())
      return d?.url ? { ...r, url: d.url, repo: r.repo || d.repo } : r
    })
    .filter((r) => r.url)
}

const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.trim() !== '' : v != null)

/** Stored settings over the built-in defaults; empty fields keep the default. */
export function mergeSite(data: SiteData, lang: 'id' | 'en', t: (typeof dict)['id'], env: typeof site) {
  const copy = data[lang] ?? {}
  const pick = <T,>(v: T | undefined, fallback: T): T => (filled(v) ? (v as T) : fallback)
  return {
    name: pick(data.name, env.name),
    email: pick(data.email, env.email),
    github: pick(data.github, env.github),
    linkedin: pick(data.linkedin, env.linkedin),
    instagram: pick(data.instagram, env.instagram),
    whatsapp: pick(data.whatsapp, env.whatsapp),
    accent: /^#[0-9a-f]{6}$/i.test(data.accent ?? '') ? data.accent! : '',
    hide: data.hide ?? [],
    live: cleanLive(data.live),
    now: copy.now?.trim() ?? '',
    footer: pick(copy.footer, t.footer),
    about: copy.about?.trim() ? copy.about : t.about.map((p) => `<p>${p}</p>`).join(''),
    home: {
      ...t.home,
      ...Object.fromEntries(copyKeys.filter((k) => k in t.home && filled(copy[k])).map((k) => [k, copy[k]])),
      words: pick(copy.words?.filter(([w]) => w.trim()), t.home.words),
      steps: copy.steps?.filter((s) => s.trim()).length === 5 ? copy.steps : t.home.steps, // the process scene has exactly five phases
    },
  }
}

export type Site = ReturnType<typeof mergeSite>
