import type { NextRequest } from 'next/server'
import { requireOwner, today } from '@/lib/owner'
import { allRows } from '@/lib/rows'

// text that starts like a formula would run in a spreadsheet; a leading quote keeps it text
const cell = (v: string | number | null) => {
  const s = String(v ?? '')
  const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** A download: everything as JSON, one past day's snapshot (?day=), or the transactions for a spreadsheet (?format=csv). */
export async function GET(req: NextRequest) {
  const db = await requireOwner()
  const q = req.nextUrl.searchParams
  const file = (body: string, name: string, type: string) =>
    new Response(body, { headers: { 'Content-Type': `${type}; charset=utf-8`, 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'private, no-store' } })

  if (q.get('format') === 'csv') {
    const { data, error } = await allRows(() => db.from('transactions').select('date, amount, note, merchant, source, accounts(name), categories(name, kind)').order('date').order('id'))
    if (error) return new Response(error.message, { status: 500 })
    type One = { name: string; kind?: string } | null
    const rows = data!.map((t) => {
      const account = t.accounts as unknown as One, category = t.categories as unknown as One
      return [t.date, category?.kind === 'income' ? 'Pemasukan' : 'Pengeluaran', Number(t.amount), t.note, category?.name ?? '', account?.name ?? '', t.merchant, t.source]
    })
    const csv = [['Tanggal', 'Jenis', 'Jumlah', 'Catatan', 'Kategori', 'Dompet', 'Merchant', 'Sumber'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
    return file(`﻿${csv}`, `transaksi-${today()}.csv`, 'text/csv') // the mark makes Excel read it as UTF-8
  }
  const day = q.get('day')
  if (day) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) return new Response('tanggal tidak valid', { status: 400 })
    const { data } = await db.from('snapshots').select('data').eq('day', day).maybeSingle()
    return data ? file(JSON.stringify(data.data), `personal-os-${day}.json`, 'application/json') : new Response('tidak ada', { status: 404 })
  }
  const { data, error } = await db.rpc('export_data')
  if (error) return new Response(error.message, { status: 500 })
  return file(JSON.stringify(data), `personal-os-${today()}.json`, 'application/json')
}
