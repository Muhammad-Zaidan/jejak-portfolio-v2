'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { Kind } from '@/lib/capture'
import { capture } from './actions'
import { drop, waiting } from './queue'

/** Registers the service worker (notifications, offline page) and sends what was written without signal. */
export function Pwa() {
  const [sent, setSent] = useState(0)
  const signedIn = !usePathname().startsWith('/admin/login')
  useEffect(() => {
    navigator.serviceWorker?.register('/sw.js', { scope: '/admin', updateViaCache: 'none' }).catch(() => {})
  }, [])
  useEffect(() => {
    if (!signedIn) return
    let running = false
    const flush = async () => {
      if (running || !navigator.onLine) return
      running = true
      let n = 0
      for (const w of waiting())
        try {
          const r = await capture({ ...w, kind: w.kind as Kind | undefined })
          if (!r.ok) continue
          drop(w.id) // only once the server has it; the id keeps a repeat from being saved twice
          n++
        } catch {
          break // still no signal, or signed out: try again later
        }
      running = false
      if (n) setSent(n)
    }
    flush()
    addEventListener('online', flush)
    return () => removeEventListener('online', flush)
  }, [signedIn])
  return sent ? <p role="status" className="sent-note" onAnimationEnd={() => setSent(0)}>{sent} catatan offline sudah terkirim.</p> : null
}
