import { cronDb } from '@/lib/cron'
import { eventDay, eventTime, listEvents } from '@/lib/gcal'
import { clock, idr, today, type Db } from '@/lib/owner'
import { debtDues } from '@/lib/plan'
import { notify } from '@/lib/push'
import { dayLabel } from '@/lib/tasks'

// Called by pg_cron (migration 0016): every 5 minutes while a task is due, and once each morning with ?digest=1.
export async function GET(req: Request) {
  const db = await cronDb(req)
  if (!db) return new Response('unauthorized', { status: 401 })
  return Response.json({ sent: new URL(req.url).searchParams.has('digest') ? await digest(db) : await remind(db) })
}

async function remind(db: Db) {
  const { data, error } = await db.from('tasks').select('id, title, due, at').is('done_at', null).is('reminded_at', null).not('at', 'is', null).lte('due', today())
  if (error) throw new Error(error.message)
  let sent = 0
  for (const t of data.filter((t) => t.due < today() || t.at.slice(0, 5) <= clock())) {
    // claimed before sending, so two overlapping runs remind once; given back if no device took it
    const { data: mine } = await db.from('tasks').update({ reminded_at: new Date().toISOString() }).eq('id', t.id).is('reminded_at', null).select('id')
    if (!mine?.length) continue
    const ok = await notify(db, { title: t.title, body: `${dayLabel(t.due, today())} ${t.at.slice(0, 5).replace(':', '.')}`, url: '/admin/tasks', tag: t.id })
    if (ok) sent++
    else await db.from('tasks').update({ reminded_at: null }).eq('id', t.id)
  }
  return sent
}

/** The morning summary: to-dos, bills close by, the calendar, and anything that stopped working. Quiet days send nothing. */
async function digest(db: Db) {
  const d0 = today()
  const [tasks, debts, events, unclear, links] = await Promise.all([
    db.from('tasks').select('title').is('done_at', null).lte('due', d0).order('due'),
    db.from('debts').select('name, monthly, day, left, next').gt('left', 0),
    listEvents(db, d0, d0).catch(() => null), // a broken Google connection is reported below
    db.from('transactions').select('id', { count: 'exact', head: true }).eq('reviewed', false),
    db.from('integrations').select('provider, error, synced_at').in('provider', ['google', 'drive']),
  ])
  const lines: string[] = []
  const google = links.data?.find((l) => l.provider === 'google')
  if (google?.error) lines.push('⚠ Sinkron email bank berhenti, saldo bisa tidak lengkap')
  else if (google?.synced_at && Date.now() - Date.parse(google.synced_at) > 24 * 3600e3) lines.push('⚠ Email bank belum dicek lebih dari sehari')
  if (links.data?.find((l) => l.provider === 'drive')?.error) lines.push('⚠ Cadangan ke Drive gagal')
  const todo = tasks.data ?? []
  if (todo.length) lines.push(`${todo.length} tugas: ${todo.slice(0, 3).map((t) => t.title).join(', ')}${todo.length > 3 ? ', …' : ''}`)
  for (const b of debtDues(debts.data ?? []).filter((x) => x.date <= today(3))) lines.push(`${b.debt.name} ${idr(b.amount)}, ${b.date < d0 ? 'lewat jatuh tempo' : dayLabel(b.date, d0)}`)
  for (const e of (events ?? []).filter((e) => eventDay(e) === d0).slice(0, 3)) lines.push(`${eventTime(e)} ${e.summary ?? 'Acara'}`)
  if (unclear.count) lines.push(`${unclear.count} transaksi perlu judul`)
  return lines.length ? notify(db, { title: 'Hari ini', body: lines.join('\n'), url: '/admin', tag: 'digest' }) : 0
}
