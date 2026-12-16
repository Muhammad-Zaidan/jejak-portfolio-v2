import type { NextRequest } from 'next/server'
import { idr, requireOwner, today } from '@/lib/owner'
import { dayLabel } from '@/lib/tasks'

type Hit = { kind: 'task' | 'entry' | 'tx' | 'debt'; id: string; title: string; meta: string; day: string | null }
const entryType: Record<string, string> = { note: 'Catatan', idea: 'Ide', article: 'Tulisan', journal: 'Jurnal' }

/** For the Ctrl+K box: the same words looked up in to-dos, writing, money and bills. */
export async function GET(req: NextRequest) {
  const db = await requireOwner()
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 100)
  if (q.length < 2) return Response.json([])
  const { data, error } = await db.rpc('search_all', { q })
  if (error) return Response.json({ error: error.message }, { status: 500 })
  const d0 = today()
  const row = (h: Hit) => {
    const day = h.day ? dayLabel(h.day, d0) : ''
    if (h.kind === 'task') return { href: '/admin/tasks', title: h.title, meta: ['Tugas', h.meta || day].filter(Boolean).join(' · ') }
    if (h.kind === 'entry') return { href: `/admin/entries/${h.id}`, title: h.title, meta: entryType[h.meta] ?? 'Tulisan' }
    if (h.kind === 'debt') return { href: '/admin/finance/debts', title: h.title, meta: `${idr(Number(h.meta))} · ${day}` }
    return { href: `/admin/finance?m=${h.day!.slice(0, 7)}`, title: h.title, meta: `${idr(Number(h.meta))} · ${day}` }
  }
  return Response.json((data as Hit[]).map((h) => ({ id: h.kind + h.id, ...row(h) })))
}
