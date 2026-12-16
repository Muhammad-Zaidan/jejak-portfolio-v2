'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { LangSwitch } from './lang-switch'
import { ThemeToggle } from './theme'

type Item = readonly [href: string, label: string]

/**
 * Hides the header while reading down, brings it back on the way up, and gives it a backing once the page moves.
 * Works on the server-rendered `.site-header`, so the header itself stays a server component.
 */
export function HeaderScroll() {
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('.site-header')
    if (!el) return
    let last = scrollY
    let raf = 0
    const tick = () => {
      raf = 0
      const y = scrollY
      el.dataset.moved = y > 24 ? 'true' : 'false'
      if (Math.abs(y - last) > 6) {
        el.dataset.hidden = y > last && y > 160 ? 'true' : 'false'
        last = y
      }
    }
    const on = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }
    tick()
    addEventListener('scroll', on, { passive: true })
    return () => {
      removeEventListener('scroll', on)
      cancelAnimationFrame(raf)
    }
  }, [])
  return null
}

/**
 * The middle of the header: where you are. On the home page it follows the chapter in view; elsewhere it names the
 * page. The words roll over like a split-flap when they change.
 */
export function NavNow({ lang, items, home }: { lang: 'id' | 'en'; items: readonly Item[]; home: string }) {
  const path = usePathname()
  const page = items.find(([href]) => path.startsWith(`/${lang}/${href}`))?.[1] ?? home
  const [here, setHere] = useState(page)

  useEffect(() => {
    setHere(page)
    if (page !== home) return
    const sections = [...document.querySelectorAll<HTMLElement>('main section[aria-labelledby]')]
    if (!sections.length) return
    const seen = new Map<Element, boolean>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target, e.isIntersecting)
        const now = sections.find((s) => seen.get(s))
        const label = now && document.getElementById(now.getAttribute('aria-labelledby') ?? '')?.textContent?.trim()
        setHere(label || home)
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    sections.forEach((s) => io.observe(s))
    return () => io.disconnect()
  }, [page, home, path])

  return (
    <span className="nav-now" aria-live="off">
      <span className="nav-now-dot" aria-hidden />
      <span className="nav-now-roll">
        <span key={here} className="nav-now-word">{here}</span>
      </span>
    </span>
  )
}

const clock = () =>
  new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date()).replace(':', '.')

/** The "Indeks" button and the full-screen index it opens. Esc, the close button or a link closes it. */
export function NavIndex({ lang, items, home, notes }: { lang: 'id' | 'en'; items: readonly Item[]; home: string; notes: readonly string[] }) {
  const [open, setOpen] = useState(false)
  const [time, setTime] = useState('')
  const [mounted, setMounted] = useState(false)
  const [point, setPoint] = useState<number | null>(null)
  const path = usePathname()
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = lang === 'id'
  const all: readonly Item[] = [['', home], ...items]

  // the sheet lives on <body>: the header's own transform and blur would otherwise trap a fixed child inside it
  useEffect(() => setMounted(true), [])
  // close on navigation
  useEffect(() => setOpen(false), [path])

  useEffect(() => {
    const root = document.documentElement
    if (!open) {
      // only give scrolling back if this sheet took it (the intro holds it too)
      if ('index' in root.dataset) {
        delete root.dataset.index
        dispatchEvent(new Event('scroll:unlock'))
      }
      return
    }
    root.dataset.index = ''
    dispatchEvent(new Event('scroll:lock'))
    setTime(clock())
    const t = setInterval(() => setTime(clock()), 20_000)
    panel.current?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btn.current?.focus()
      }
      // keep Tab inside the index while it is open
      if (e.key === 'Tab' && panel.current) {
        const f = [...panel.current.querySelectorAll<HTMLElement>('a, button')]
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    addEventListener('keydown', key)
    return () => {
      clearInterval(t)
      removeEventListener('keydown', key)
    }
  }, [open])

  const current = (href: string) => (href ? path.startsWith(`/${lang}/${href}`) : path === `/${lang}` || path === `/${lang}/`)
  const here = Math.max(0, all.findIndex(([href]) => current(href)))
  const note = point ?? here

  return (
    <>
      <button
        ref={btn}
        type="button"
        className="nav-index-btn"
        aria-expanded={open}
        aria-controls="site-index"
        onClick={() => setOpen(true)}
      >
        {id ? 'Indeks' : 'Index'}
        <sup>{String(all.length).padStart(2, '0')}</sup>
      </button>
      {mounted && createPortal(
      <div
        ref={panel}
        id="site-index"
        className="site-index"
        role="dialog"
        aria-modal="true"
        aria-label={id ? 'Indeks situs' : 'Site index'}
        data-open={open}
        inert={!open}
      >
        <div className="site-index-top">
          <span className="site-index-tag">{id ? 'Indeks' : 'Index'} / {String(all.length).padStart(2, '0')}</span>
          <button type="button" className="site-index-close" onClick={() => (setOpen(false), btn.current?.focus())}>
            {id ? 'Tutup' : 'Close'} <span aria-hidden>×</span>
          </button>
        </div>
        <ol className="site-index-list">
          {all.map(([href, label], i) => (
            <li key={href || 'home'} style={{ '--i': i } as CSSProperties} onMouseEnter={() => setPoint(i)} onMouseLeave={() => setPoint(null)}>
              <Link onFocus={() => setPoint(i)} href={`/${lang}${href ? `/${href}` : ''}`} aria-current={current(href) ? 'page' : undefined} onClick={() => setOpen(false)}>
                <span className="site-index-n">{String(i + 1).padStart(2, '0')}</span>
                <span className="site-index-label">{label}</span>
              </Link>
            </li>
          ))}
        </ol>
        {/* what each page holds, beside the list: follows the pointer, rests on the page you are on */}
        <p className="site-index-note" aria-hidden>
          <span className="site-index-note-n">{String(note + 1).padStart(2, '0')}</span>
          <span key={note} className="site-index-note-t">{notes[note]}</span>
        </p>
        <div className="site-index-foot">
          <span>Indonesia{time && ` · ${time} WIB`}</span>
          <span className="site-index-tools">
            <LangSwitch lang={lang} />
            <ThemeToggle />
          </span>
          <span className="site-index-esc">{id ? 'Esc untuk tutup' : 'Esc to close'}</span>
        </div>
      </div>,
      document.body,
      )}
    </>
  )
}
