import Link from 'next/link'
import { eventDay, eventTime, listEvents, type CalEvent } from '@/lib/gcal'
import { idr, requireOwner, today, TZ } from '@/lib/owner'
import { debtDues } from '@/lib/plan'
import { addEvent, changeEvent, removeEvent } from '../actions'
import { TaskCheck } from '../tasks/task-row'

const DAYS = 14

/** The event's fields as the form shows them; the time of day is empty for an all-day event. */
const fields = (e: CalEvent) => {
  const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : '')
  return { date: eventDay(e), start: clock(e.start.dateTime), end: clock(e.end.dateTime) }
}

/** The two weeks ahead: Google Calendar's events with the to-dos and bills that fall on the same days. */
export default async function Calendar() {
  const db = await requireOwner()
  const days = Array.from({ length: DAYS }, (_, i) => today(i))
  const [found, tasks, debts] = await Promise.all([
    listEvents(db, days[0], days.at(-1)!).catch((e: Error) => e),
    db.from('tasks').select('id, title, due, at, done_at').is('done_at', null).gte('due', days[0]).lte('due', days.at(-1)!).order('at', { nullsFirst: true }),
    db.from('debts').select('id, name, monthly, day, left, next').gt('left', 0),
  ])
  const failure = found instanceof Error ? found.message : null
  const events = found instanceof Error ? null : found
  const bills = debtDues(debts.data ?? [])

  return (
    <div className="grid gap-10">
      <h1 className="text-5xl font-semibold tracking-tight">Kalender</h1>

      <form action={addEvent} className="card grid gap-3 sm:grid-cols-[1fr_10rem_7rem_7rem_auto] sm:items-end">
        <label className="grid gap-1"><span className="note">Acara</span><input name="summary" className="field" required /></label>
        <label className="grid gap-1"><span className="note">Tanggal</span><input type="date" name="date" defaultValue={days[0]} className="field" required /></label>
        <label className="grid gap-1"><span className="note">Mulai</span><input type="time" name="start" className="field" /></label>
        <label className="grid gap-1"><span className="note">Selesai</span><input type="time" name="end" className="field" /></label>
        <button className="btn" disabled={!events}>Tambah</button>
        <p className="note sm:col-span-5">Kosongkan jam untuk acara sepanjang hari. Masuk ke Google Calendar utama Anda.</p>
      </form>

      {failure && <p role="alert" className="text-accent">{failure}</p>}
      {!failure && !events && <p className="bg-surface p-4">Kalender belum terhubung. <Link className="link" href="/admin/google" prefetch={false}>Hubungkan Google</Link> (sekali klik, sekalian untuk email transaksi bank).</p>}

      {/* only the days that have something; an empty fortnight says so in one line */}
      {(() => {
        const busy = days
          .map((day) => ({ day, list: (events ?? []).filter((e) => eventDay(e) === day), todo: (tasks.data ?? []).filter((t) => t.due === day), due: bills.filter((b) => b.date === day) }))
          .filter((d) => d.list.length + d.todo.length + d.due.length)
        if (!busy.length) return <p className="card text-muted">Tidak ada acara, tugas, atau tagihan dalam {DAYS} hari ke depan.</p>
        return (
          <div className="grid gap-6">
            {busy.map(({ day, list, todo, due }) => {
              const label = new Date(`${day}T12:00:00Z`).toLocaleDateString('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })
              const near = day === days[0] ? 'Hari ini' : day === days[1] ? 'Besok' : ''
              return (
                <section key={day} className="grid gap-2 sm:grid-cols-[14rem_1fr]">
                  <h2 className="capitalize">{near && <span className="block note normal-case">{near}</span>}{label}</h2>
                  <ul>
                    {list.map((e) => {
                      const f = fields(e)
                      return (
                        <li key={e.id} className="border-t border-[var(--line)] py-1.5">
                          <details className="fin-edit">
                            <summary className="cal-row"><span className="note">{eventTime(e)}</span><span>{e.summary ?? '(tanpa judul)'}</span></summary>
                            <form action={changeEvent} className="fin-edit-form">
                              <input type="hidden" name="id" value={e.id} />
                              {Object.entries(f).map(([k, v]) => <input key={k} type="hidden" name={`was_${k}`} value={v} />)}
                              <label className="grid gap-1"><span className="note">Acara</span><input name="summary" defaultValue={e.summary} className="field" required /></label>
                              <div className="grid gap-2 sm:grid-cols-3">
                                <label className="grid gap-1"><span className="note">Tanggal</span><input type="date" name="date" defaultValue={f.date} className="field" required /></label>
                                <label className="grid gap-1"><span className="note">Mulai</span><input type="time" name="start" defaultValue={f.start} className="field" /></label>
                                <label className="grid gap-1"><span className="note">Selesai</span><input type="time" name="end" defaultValue={f.end} className="field" /></label>
                              </div>
                              <div className="flex flex-wrap items-center gap-3">
                                <button className="btn">Simpan</button>
                                <a href={e.htmlLink} target="_blank" rel="noreferrer" className="note link">Buka di Google ↗</a>
                                <button formAction={removeEvent} className="note lift ml-auto text-accent" data-confirm={`Hapus "${e.summary ?? 'acara'}" dari Google Calendar?`}>hapus</button>
                              </div>
                            </form>
                          </details>
                        </li>
                      )
                    })}
                    {due.map((b) => (
                      <li key={b.debt.id} className="task"><span className="task-bill" aria-hidden>Rp</span><Link href="/admin/finance/debts" className="lift">Bayar {b.debt.name} <span className="note">{idr(b.amount)}</span></Link></li>
                    ))}
                    {todo.map((t) => (
                      <li key={t.id} className="task" data-row><TaskCheck t={t} to="/admin/calendar" /><Link href="/admin/tasks" className="lift">{t.title}{t.at && <span className="note"> {t.at.slice(0, 5).replace(':', '.')}</span>}</Link></li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        )
      })()}
    </div>
  )
}

// Reads the session and the URL on every request; no instant-navigation shell for the back office.
export const instant = false
