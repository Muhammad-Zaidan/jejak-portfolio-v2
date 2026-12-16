'use client'
import { useState } from 'react'
import { describe, parseCapture, type Kind } from '@/lib/capture'
import { capture, type Captured } from './actions'
import { keep, stamp } from './queue'

/** Typing, reading back and saving one line; with no connection it is kept on the device and sent later. */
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
    let result: Captured
    try {
      result = await capture(input)
    } catch (e) {
      // no answer at all means no connection; anything else is a real failure and the text stays in the box
      if (!navigator.onLine || e instanceof TypeError) {
        keep(input)
        result = { ok: true, said: 'Tidak ada sinyal. Disimpan di perangkat ini, dikirim otomatis nanti.' }
      } else result = { ok: false, said: 'Gagal menyimpan. Coba lagi.' }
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
