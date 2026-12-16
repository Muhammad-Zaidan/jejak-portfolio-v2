'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { items } from './nav'
import { useCapture } from './use-capture'

const actions = [
  ['/admin/entries/new?type=article', 'Tulisan baru'],
  ['/admin/entries/new?type=article&category=project', 'Proyek baru'],
  ['/admin/entries/new?type=note', 'Catatan baru'],
  ['/', 'Lihat situs'],
] as const
/** A row goes to `href`, or without one saves what is typed. */
type Row = { id: string; title: string; meta?: string; href?: string }

/** Opens the box below from a button, for phones, which have no Ctrl+K. */
export function PaletteButton() {
  return (
    <button type="button" className="palette-open" onClick={() => dispatchEvent(new Event('os-palette'))}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 4 4" /></svg>
      <span>Cari atau catat</span>
      <kbd>Ctrl K</kbd>
    </button>
  )
}

/**
 * One box for the whole back office: save what is typed ("kopi 25rb", "bayar kos besok"), find anything already in it,
 * or go to a page.
 */
export function CommandPalette({ accounts }: { accounts: string[] }) {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const c = useCapture(accounts)
  const [sel, setSel] = useState(0)
  const [hits, setHits] = useState<{ q: string; rows: { id: string; href: string; title: string; meta: string }[] }>({ q: '', rows: [] })
  const q = c.text.trim()

  useEffect(() => {
    const open = () => {
      if (!dialog.current?.open) dialog.current?.showModal()
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open()
      }
    }
    addEventListener('keydown', onKey)
    addEventListener('os-palette', open)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('os-palette', open)
    }
  }, [])

  // looked up once typing pauses; an answer to an older word is thrown away
  useEffect(() => {
    if (q.length < 2) return
    const stop = new AbortController()
    const wait = setTimeout(async () => {
      try {
        const res = await fetch(`/admin/search?q=${encodeURIComponent(q)}`, { signal: stop.signal })
        if (res.ok) setHits({ q, rows: await res.json() })
      } catch {
        // offline or replaced by a newer word: saving and pages still work
      }
    }, 180)
    return () => {
      clearTimeout(wait)
      stop.abort()
    }
  }, [q])

  const run = (r: Row) => {
    if (!r.href) return c.save()
    dialog.current?.close()
    c.type('')
    router.push(r.href)
  }
  const pages: Row[] = [...actions, ...items]
    .filter(([, l]) => l.toLowerCase().includes(q.toLowerCase()))
    .map(([href, l]) => ({ id: href + l, title: l, meta: q ? 'Buka' : undefined, href }))
  // what matches the latest word; an older answer stays up while its replacement is on the way
  const found: Row[] = q.length < 2 ? [] : hits.rows
  const save: Row[] = c.read ? [{ id: 'save', title: c.read, meta: 'Simpan' }] : []
  // a word that names a page or finds something is a search first; anything else is something to write down
  const list = q && (pages.length || found.length) && !/\d|\s/.test(q) ? [...pages, ...found, ...save] : [...save, ...found, ...pages]

  return (
    <dialog ref={dialog} className="palette" aria-label="Cari atau catat" onClick={(e) => e.target === dialog.current && dialog.current?.close()} onClose={() => setSel(0)}>
      <input
        autoFocus
        value={c.text}
        onChange={(e) => {
          c.type(e.target.value)
          setSel(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setSel((s) => Math.min(s + 1, list.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setSel((s) => Math.max(s - 1, 0))
          } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            if (list[sel]) run(list[sel])
          }
        }}
        placeholder="Cari, atau tulis: kopi 25rb · bayar kos besok"
        aria-label="Cari atau catat"
        className="palette-input"
      />
      {c.done && <p role="status" className={`palette-said ${c.done.ok ? '' : 'text-accent'}`}>{c.done.ok && '✓ '}{c.done.said}</p>}
      <ul role="listbox" aria-label="Hasil">
        {list.map((r, i) => (
          <li key={r.id} role="option" aria-selected={i === sel}>
            <button type="button" disabled={c.busy} onMouseEnter={() => setSel(i)} onClick={() => run(r)}>
              <span>{r.title}</span>
              {r.meta && <span className="note">{r.meta}</span>}
            </button>
          </li>
        ))}
      </ul>
      <p className="note palette-keys">↑ ↓ pilih · Enter jalankan · Esc tutup</p>
    </dialog>
  )
}

/** Ctrl/Cmd+S submits the form it sits in, so an editor saves the way every other editor does. */
export function SaveShortcut() {
  const here = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        here.current?.closest('form')?.requestSubmit()
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  return <span ref={here} hidden />
}
