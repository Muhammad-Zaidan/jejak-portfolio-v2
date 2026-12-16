'use client'
import { useState } from 'react'
import { describe, parseCapture, type Kind } from '@/lib/capture'
import { capture, type Captured } from './actions'
import { drop, keep, stamp } from './queue'

/** Typing, reading back and saving one line. It is kept on the device until the server answers, so neither a lost
    connection nor an expired sign-in loses it: Pwa sends what is left. */
export function useCapture(accounts: string[], fixed?: Kind) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState<Kind | undefined>(fixed)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Captured | null>(null)

  const at = text.trim() ? stamp() : null
  const read = at && describe(parseCapture(text, { today: at.day, now: at.now, accounts, force: kind }), at.day)

  const save = async (line = text) => {
    if (!line.trim() || busy) return
    const input = { text: line, kind, ...stamp() }
    setBusy(true)
    keep(input)
    let result: Captured
    try {
      result = await capture(input)
      drop(input.id)
    } catch (e) {
      // no answer at all means no connection, a redirect means signed out: both stay queued
      if (!navigator.onLine || e instanceof TypeError) result = { ok: true, said: 'Tidak ada sinyal. Disimpan di perangkat ini, dikirim otomatis nanti.' }
      else if (String((e as { digest?: string }).digest).startsWith('NEXT_REDIRECT')) result = { ok: true, said: 'Sesi habis. Disimpan di perangkat ini, dikirim setelah masuk lagi.' }
      else {
        drop(input.id) // a real failure: the text stays in the box
        result = { ok: false, said: 'Gagal menyimpan. Coba lagi.' }
      }
    }
    setBusy(false)
    setDone(result)
    if (result.ok) setText('')
  }
  const type = (v: string) => {
    setText(v)
    if (done) setDone(null)
  }
  return { text, type, kind, setKind, read, save, busy, done }
}
