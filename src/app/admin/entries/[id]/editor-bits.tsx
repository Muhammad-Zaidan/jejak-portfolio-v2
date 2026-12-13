'use client'
import { useEffect, useRef, useState } from 'react'
import { suggestTags, tagSlug } from '@/lib/tags'

/** Tags by tapping: the ones already in use, suggestions from what is written, and a box for a new one. */
export function TagPicker({ value, known }: { value: string[]; known: string[] }) {
  const [chosen, setChosen] = useState(value)
  const [draft, setDraft] = useState('')
  const [hints, setHints] = useState<string[]>([])
  const here = useRef<HTMLDivElement>(null)
  const add = (t: string) => {
    t = t.trim().replace(/^#/, '').slice(0, 40)
    if (!tagSlug(t)) return
    // the spelling already in use wins, so ESP32 never turns into esp32 and Esp-32
    const same = known.find((k) => tagSlug(k) === tagSlug(t)) ?? t
    setChosen((c) => (c.some((x) => tagSlug(x) === tagSlug(t)) ? c : [...c, same]))
  }
  const drop = (t: string) => setChosen((c) => c.filter((x) => x !== t))
  // re-read the title and body every few seconds, so suggestions follow the writing
  useEffect(() => {
    const read = () => {
      const f = here.current?.closest('form')
      if (!f) return
      const d = new FormData(f)
      const text = ['title_id', 'title_en', 'excerpt_id', 'excerpt_en', 'body_id', 'body_en'].map((k) => String(d.get(k) ?? '')).join('\n')
      setHints(suggestTags(text, known, chosen))
    }
    read()
    const t = setInterval(read, 2500)
    return () => clearInterval(t)
  }, [known, chosen])
  const rest = known.filter((k) => !chosen.some((c) => tagSlug(c) === tagSlug(k)) && !hints.includes(k))

  return (
    <div ref={here} className="grid gap-2">
      <span className="note">Tag · dipakai untuk halaman topik dan pencarian Google</span>
      <input type="hidden" name="tags" value={chosen.join(', ')} />
      <div className="tag-box">
        {chosen.map((t) => (
          <button key={t} type="button" className="tag-chip is-on" onClick={() => drop(t)} aria-label={`Lepas tag ${t}`}>#{t} ×</button>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              add(draft)
              setDraft('')
            } else if (e.key === 'Backspace' && !draft && chosen.length) drop(chosen[chosen.length - 1])
          }}
          onBlur={() => { if (draft) { add(draft); setDraft('') } }}
          placeholder={chosen.length ? '' : 'Ketik lalu Enter'}
          className="tag-input"
          aria-label="Tag baru"
        />
      </div>
      {hints.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5">
          <span className="note">Saran:</span>
          {hints.map((t) => <button key={t} type="button" className="tag-chip is-hint" onClick={() => add(t)}>+ {t}</button>)}
        </p>
      )}
      {rest.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5">
          <span className="note">Sudah dipakai:</span>
          {rest.slice(0, 24).map((t) => <button key={t} type="button" className="tag-chip" onClick={() => add(t)}>{t}</button>)}
        </p>
      )}
    </div>
  )
}

/** Word count for the language being written, and a warning before leaving with unsaved changes. */
export function DraftState() {
  const here = useRef<HTMLSpanElement>(null)
  const [dirty, setDirty] = useState(false)
  const [words, setWords] = useState(0)
  const dirtyRef = useRef(false)
  useEffect(() => {
    const f = here.current?.closest('form')
    if (!f) return
    const count = () => {
      const lang = (f.querySelector('input[name="edlang"]:checked') as HTMLInputElement | null)?.value ?? 'id'
      const html = String(new FormData(f).get(`body_${lang}`) ?? '')
      setWords(html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length)
    }
    // the editor updates its hidden field a moment after the keystroke
    const onInput = (e: Event) => { if ((e.target as HTMLInputElement).name !== 'edlang') { dirtyRef.current = true; setDirty(true) } requestAnimationFrame(count) }
    const onSubmit = () => { dirtyRef.current = false; setDirty(false) }
    const onLeave = (e: BeforeUnloadEvent) => { if (dirtyRef.current) e.preventDefault() }
    count()
    f.addEventListener('input', onInput)
    f.addEventListener('change', onInput)
    f.addEventListener('submit', onSubmit)
    addEventListener('beforeunload', onLeave)
    return () => {
      f.removeEventListener('input', onInput)
      f.removeEventListener('change', onInput)
      f.removeEventListener('submit', onSubmit)
      removeEventListener('beforeunload', onLeave)
    }
  }, [])
  return (
    <span ref={here} className="note tabular-nums" role="status">
      {words} kata · {words ? Math.max(1, Math.ceil(words / 200)) : 0} mnt baca{dirty && <span className="text-accent"> · belum disimpan</span>}
    </span>
  )
}
