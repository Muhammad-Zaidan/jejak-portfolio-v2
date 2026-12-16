import Link from 'next/link'
import { idr, requireOwner, today } from '@/lib/owner'
import { debtDues } from '@/lib/plan'
import { dayLabel, groupNames, groupOf, type Task } from '@/lib/tasks'
import { CaptureBox } from '../capture-box'
import { TaskRow } from './task-row'

export const instant = false

/**
 * Everything to be done, by when. Bills sit between the to-dos on their due date but are not kept here: they come from
 * the debts, so paying one (by hand or seen in a bank email) takes it off this list by itself.
 */
export default async function Tasks() {
  const db = await requireOwner()
  const [open, done, debts, accounts, push] = await Promise.all([
    db.from('tasks').select('*').is('done_at', null).order('due', { nullsFirst: false }).order('at', { nullsFirst: false }).order('created_at').limit(500),
    db.from('tasks').select('*').not('done_at', 'is', null).order('done_at', { ascending: false }).limit(20),
    db.from('debts').select('id, name, monthly, day, left, next').gt('left', 0),
    db.from('accounts').select('name').order('name'),
    db.from('push_subscriptions').select('endpoint', { count: 'exact', head: true }),
  ])
  const failed = open.error ?? done.error ?? debts.error
  if (failed) throw new Error(failed.message)
  const d0 = today()
  const bills = debtDues(debts.data!).filter((b) => b.date <= today(30))
  const groups = groupNames.map((name) => ({
    name,
    tasks: (open.data as Task[]).filter((t) => groupOf(t.due, d0) === name),
    bills: bills.filter((b) => groupOf(b.date, d0) === name),
  })).filter((g) => g.tasks.length + g.bills.length)

  return (
    <div className="grid max-w-4xl gap-8">
      <header>
        <p className="note">Pribadi</p>
        <h1>Tugas</h1>
      </header>

      <CaptureBox accounts={(accounts.data ?? []).map((a) => a.name)} fixed="task" label="Tugas baru" placeholder="kirim laporan ke dosen besok jam 9 · bayar wifi tiap tanggal 5" />
      {!push.count && <p className="card note">Pengingat belum bisa muncul karena belum ada perangkat yang mengizinkan notifikasi. <Link href="/admin/devices#notifikasi" className="link">Aktifkan →</Link></p>}

      {groups.map((g) => (
        <section key={g.name}>
          <h2 className={`task-group ${g.name === 'Terlambat' ? 'text-accent' : ''}`}>{g.name} <span className="note">{g.tasks.length + g.bills.length}</span></h2>
          <ul>
            {g.bills.map((b) => (
              <li key={b.debt.id + b.date} className="task">
                <span className="task-bill" aria-hidden>Rp</span>
                <Link href="/admin/finance/debts" className="grid gap-[0.1rem] hover:text-[var(--orange)]">
                  <span>Bayar {b.debt.name}</span>
                  <span className="note">{idr(b.amount)} · {dayLabel(b.date, d0)} · tagihan</span>
                </Link>
              </li>
            ))}
            {g.tasks.map((t) => <TaskRow key={t.id} t={t} today={d0} />)}
          </ul>
        </section>
      ))}
      {groups.length === 0 && <p className="card py-8 text-center text-lg">Tidak ada yang menunggu. 🎉</p>}

      {done.data!.length > 0 && (
        <details>
          <summary className="task-group cursor-pointer">Selesai <span className="note">20 terakhir</span></summary>
          <ul>{(done.data as Task[]).map((t) => <TaskRow key={t.id} t={t} today={d0} />)}</ul>
        </details>
      )}
    </div>
  )
}
