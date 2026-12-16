import Link from 'next/link'
import { after } from 'next/server'
import { syncBankMail } from '@/lib/gmail'
import { eventDay, eventTime, listEvents, type CalEvent } from '@/lib/gcal'
import { idr, requireOwner, today, TZ } from '@/lib/owner'
import { allRows } from '@/lib/rows'
import { allowances, beforeNextPay, debtMatches, debtDues, goalOutlook, planFrom, planHorizon } from '@/lib/plan'
import { summarize } from '@/lib/money'
import { dayLabel } from '@/lib/tasks'
import { addTransaction, syncMailNow } from './actions'
import { CaptureBox } from './capture-box'
import { TaskCheck } from './tasks/task-row'

/**
 * The page opened every morning: the day's agenda, money so far, what is waiting for an answer, and the two things
 * done most often (jot something down, log a purchase) right here, without opening another page.
 */
export default async function Today({ searchParams }: PageProps<'/admin'>) {
  const db = await requireOwner()
  const { logged, synced, jajan: rawJajan } = await searchParams
  const d0 = today()
  const d1 = today(1)
  const month = d0.slice(0, 7)
  const nextMonth = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 1)).toISOString().slice(0, 10)

  const [events, tx, budgets, drafts, notes, comments, messages, accounts, categories, allTx, allAccounts, allCategories, incomes, goals, debts, settings, debtChanges, unlinked, unclear, tasks, google] = await Promise.all([
    listEvents(db, d0, d1).catch((e: Error) => e),
    db.from('transactions').select('amount, date, account_id, categories!inner(kind)').eq('categories.kind', 'expense').gte('date', `${month}-01`).lt('date', nextMonth).order('created_at', { ascending: false }),
    db.from('budgets').select('amount').eq('month', `${month}-01`),
    db.from('entries').select('id, title_id, title_en, updated_at').eq('type', 'article').eq('visibility', 'draft').order('updated_at', { ascending: false }).limit(4),
    db.from('entries').select('id, title_id, title_en, type').in('type', ['note', 'idea', 'journal']).order('updated_at', { ascending: false }).limit(4),
    db.from('comments').select('id, parent_id, name, body, by_owner, created_at, entries(title_id)').order('created_at', { ascending: false }).limit(60),
    db.from('messages').select('id, name, body, created_at').order('created_at', { ascending: false }).limit(3),
    db.from('accounts').select('id, name').order('name'),
    db.from('categories').select('id, name').eq('kind', 'expense').order('name'),
    // for today's spending allowance
    allRows(() => db.from('transactions').select('amount, date, account_id, category_id').order('id')),
    db.from('accounts').select('id, name, opening_balance').order('name'),
    db.from('categories').select('id, kind, name'),
    db.from('incomes').select('amount, day, starts, ends'),
    db.from('goals').select('id, name, price, deadline'),
    db.from('debts').select('id, name, monthly, day, left, next').gt('left', 0),
    db.from('finance_settings').select('horizon').maybeSingle(),
    db.from('debt_changes').select('amount').gt('amount', 0).gte('date', `${month}-01`).lt('date', nextMonth),
    db.from('transactions').select('id, amount, date, categories!inner(kind)').eq('categories.kind', 'expense').is('debt_id', null).eq('not_debt', false).gte('date', today(-60)),
    db.from('transactions').select('id', { count: 'exact', head: true }).eq('reviewed', false),
    db.from('tasks').select('id, title, due, at, done_at').is('done_at', null).lte('due', d1).order('due').order('at', { nullsFirst: false }).limit(50),
    db.from('integrations').select('error').eq('provider', 'google').maybeSingle(),
  ])
  // new bank emails are read after this page is sent, so opening the app never waits on Gmail
  after(() => syncBankMail(db).catch((e: Error) => console.error('bank mail sync:', e.message)))

  const spent = (tx.data ?? []).reduce((a, t) => a + Number(t.amount), 0)
  const spentToday = (tx.data ?? []).filter((t) => t.date === d0).reduce((a, t) => a + Number(t.amount), 0)
  const budget = (budgets.data ?? []).reduce((a, b) => a + Number(b.amount), 0)
  const monthEnd = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).toISOString().slice(0, 10)
  const { balance } = summarize(allTx.data ?? [], allCategories.data ?? [], allAccounts.data ?? [], month)
  const total = [...balance.values()].reduce((a, b) => a + b, 0)
  const P = planFrom({ tx: allTx.data ?? [], categories: allCategories.data ?? [], accounts: allAccounts.data ?? [], incomes: incomes.data ?? [], goals: goals.data ?? [], debts: debts.data ?? [], horizon: planHorizon(settings.data?.horizon, incomes.data ?? []), today: d0, until: beforeNextPay(incomes.data ?? [], d0) ?? monthEnd })
  const spans = allowances(P, incomes.data ?? [], debts.data ?? [], d0)
  const jajan = /^\d{1,9}$/.test(String(rawJajan ?? '').replace(/[.\s]/g, '')) ? Number(String(rawJajan).replace(/[.\s]/g, '')) : 25000
  const outlook = goalOutlook(P, incomes.data ?? [], debts.data ?? [], d0, jajan)
  const owed = (debts.data ?? []).reduce((a, d) => a + Number(d.monthly) * d.left, 0)
  const newDebt = (debtChanges.data ?? []).reduce((a, c) => a + Number(c.amount), 0)
  const answered = new Set((comments.data ?? []).filter((c) => c.by_owner && c.parent_id).map((c) => c.parent_id))
  const waiting = (comments.data ?? []).filter((c) => !c.by_owner && !answered.has(c.id))
  const hasGoals = outlook.goals.length > 0
  const soon = tasks.data ?? []
  const bills = debtDues(debts.data ?? []).filter((b) => b.date <= today(3))
  const agendaBusy = Array.isArray(events) ? events.some((e) => [d0, d1].includes(eventDay(e))) : true
  const quiet: [string, string, string][] = [
    ...(soon.length + bills.length ? [] : [['Tugas', 'beres sampai besok', '/admin/tasks'] as [string, string, string]]),
    ...(agendaBusy ? [] : [['Agenda', 'kosong hari ini & besok', '/admin/calendar'] as [string, string, string]]),
    ...(waiting.length ? [] : [['Komentar', 'semua sudah dibalas', '/admin/comments'] as [string, string, string]]),
    ...((drafts.data ?? []).length ? [] : [['Draft', 'tidak ada', '/admin/entries?visibility=draft'] as [string, string, string]]),
    ...((notes.data ?? []).length ? [] : [['Catatan', 'belum ada', '/admin/entries?kind=notes'] as [string, string, string]]),
    ...((messages.data ?? []).length ? [] : [['Pesan', 'belum ada', '/admin/messages'] as [string, string, string]]),
  ]
  // the quick expense form starts on the account used last
  const lastAccount = tx.data?.[0]?.account_id
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }))
  const greeting = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam'
  const dateLabel = new Date().toLocaleDateString('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="note">{dateLabel}</p>
          <h1>{greeting}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/entries/new?type=article" className="btn">+ Tulisan</Link>
          <Link href="/admin/finance" className="btn-quiet btn">Keuangan</Link>
        </div>
      </header>

      {google.data?.error && (
        <p role="alert" className="card text-accent">
          Sinkron email bank gagal, jadi saldo di bawah bisa belum lengkap. {google.data.error} <Link href="/admin/devices" className="link">Periksa koneksi →</Link>
        </p>
      )}

      <section className="dash-quick grid gap-4 lg:grid-cols-2">
        <CaptureBox accounts={(accounts.data ?? []).map((a) => a.name)} label="Catat apa saja" placeholder="kopi 25rb · bayar kos besok jam 9 · ide: …" />

        <form id="catat" action={addTransaction} className="card grid gap-2">
          <input type="hidden" name="to" value="/admin?logged=1" />
          <p className="card-title">Catat pengeluaran</p>
          <div className="grid grid-cols-2 gap-2">
            <input name="amount" inputMode="numeric" className="field" placeholder="Jumlah, mis. 25000" aria-label="Jumlah" required />
            <input name="note" className="field" placeholder="Untuk apa?" aria-label="Catatan" />
            <select name="category_id" className="field" aria-label="Kategori" required>
              {(categories.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select name="account_id" className="field" aria-label="Akun" defaultValue={lastAccount} required>
              {(accounts.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-3">
            {logged && <p role="status" className="note">Tercatat.</p>}
            <button className="btn ml-auto">Catat</button>
          </div>
        </form>
      </section>

      {/* money is checked most, so it gets the wide card; the rest only take room when they have something to show */}
      <section className="dash-cards">
        <div className="card dash-money">
          <CardHead title="Uang bulan ini" href="/admin/finance" />
          <div className="dash-balance">
            <span className="note">Saldo sekarang</span>
            <span className={`text-3xl font-semibold tabular-nums ${total < 0 ? 'text-accent' : ''}`}>{idr(total)}</span>
            <span className="note">{(allAccounts.data ?? []).map((a) => `${a.name} ${idr(balance.get(a.id) ?? 0)}`).join(' · ')}</span>
          </div>
          <div className="dash-money-grid">
          <div>
          <p className="note mt-3">Sisa jatah jajan hari ini</p>
          <p className={`text-4xl tabular-nums ${P.leftToday < 0 ? 'text-accent' : ''}`}>{idr(P.leftToday)}</p>
          <p className="note">dari {idr(P.perDay)}/hari sampai {P.until === monthEnd ? 'akhir bulan' : 'gajian berikutnya'}{hasGoals ? ', setelah menyisihkan untuk target' : ', setelah menyisihkan cicilan'}</p>
          <table className="dash-spans">
            <thead><tr><th scope="col">Jatah jajan per hari</th>{hasGoals ? <><th scope="col">Tanpa target</th><th scope="col">Dengan target</th></> : <th scope="col">Per hari</th>}</tr></thead>
            <tbody>
              {([['Sampai gajian', spans.now], ['Setelah gajian', spans.next], ['Rata-rata sampai akhir rencana', spans.all]] as const).map(([label, x]) => x && (
                <tr key={label}>
                  <th scope="row">{label}<span className="note">{shortDate(x.from)} – {shortDate(x.to)}</span></th>
                  <td>{idr(x.plain)}</td>
                  {hasGoals && <td className={x.goals > 0 ? '' : 'text-accent'}>{idr(x.goals)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {outlook.goals.length > 0 && (
            <div className="dash-goals">
              <p className={outlook.short > 0 ? 'text-accent' : ''}>{outlook.short > 0 ? `Target kurang ${idr(outlook.short)} sampai ${shortDate(outlook.end)}` : `Semua target tercapai sebelum ${shortDate(outlook.end)}`}</p>
              <form className="flex items-center gap-2">
                <label htmlFor="jajan" className="note">kalau jajan per hari</label>
                <input id="jajan" name="jajan" inputMode="numeric" defaultValue={jajan} key={jajan} className="field w-24!" />
                <button className="btn btn-quiet">Hitung</button>
              </form>
              <ul>
                {outlook.goals.map((g) => (
                  <li key={g.id}>
                    <span>{g.name} <span className="note">{idr(g.price)}</span></span>
                    <span className={g.date && (!g.deadline || g.date <= g.deadline) ? '' : 'text-accent'}>{g.date ? `${shortDate(g.date)}${g.deadline && g.date > g.deadline ? ', lewat tenggat' : ''}` : 'belum tercapai'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          </div>
          <div>
          <dl className="dash-stats">
            <div><dt className="note">Keluar hari ini</dt><dd className="text-2xl">{idr(spentToday)}</dd></div>
            <div><dt className="note">Keluar bulan ini</dt><dd className="text-2xl">{idr(spent)}</dd></div>
            <div><dt className="note">Utang bertambah bulan ini</dt><dd className={`text-2xl ${newDebt > 0 ? 'text-accent' : ''}`}>{idr(newDebt)}</dd></div>
            <div><dt className="note">Total utang</dt><dd className="text-2xl"><Link href="/admin/finance/debts" className="lift">{idr(owed)}</Link></dd></div>
          </dl>
          <form action={syncMailNow} className="mt-3 flex flex-wrap items-center gap-3">
            <input type="hidden" name="to" value="/admin" />
            <button className="btn btn-quiet">Sinkron email bank</button>
            {typeof synced === 'string' && <span role="status" className="note">{synced === 'not-connected' ? 'Google belum terhubung.' : synced === '0' ? 'Tidak ada transaksi baru.' : `${synced} transaksi baru masuk.`}</span>}
          </form>
          {debtMatches(debts.data ?? [], unlinked.data ?? []).length > 0 && (
            <Link href="/admin/finance/debts" className="mt-2 flex items-center gap-2 text-sm"><span className="badge">{debtMatches(debts.data ?? [], unlinked.data ?? []).length}</span> transaksi mungkin bayar tagihan →</Link>
          )}
          {(unclear.count ?? 0) > 0 && (
            <Link href="/admin/finance/review" className="mt-2 flex items-center gap-2 text-sm"><span className="badge">{unclear.count}</span> transaksi dari email perlu judul →</Link>
          )}
          {budget > 0 && (
            <div className="mt-4">
              <p className="note">Sisa anggaran <span className={spent > budget ? 'text-accent' : 'text-[var(--fg)]'}>{idr(budget - spent)}</span></p>
              <div className="meter mt-2"><span style={{ width: `${Math.min(100, (spent / budget) * 100)}%` }} className={spent > budget ? 'is-over' : ''} /></div>
            </div>
          )}
          </div>
          </div>
        </div>

        <div className="dash-side">
          {soon.length + bills.length > 0 && (
            <div className="card">
              <CardHead title="Harus beres" href="/admin/tasks" count={soon.length + bills.length} />
              <ul className="mt-2">
                {bills.map((b) => (
                  <li key={b.debt.id + b.date} className="task">
                    <span className="task-bill" aria-hidden>Rp</span>
                    <Link href="/admin/finance/debts" className="grid hover:text-[var(--orange)]">
                      <span>Bayar {b.debt.name}</span>
                      <span className={`note ${b.date < d0 ? 'text-accent' : ''}`}>{idr(b.amount)} · {dayLabel(b.date, d0)}</span>
                    </Link>
                  </li>
                ))}
                {soon.slice(0, 6).map((t) => (
                  <li key={t.id} className="task" data-row>
                    <TaskCheck t={t} to="/admin" />
                    <Link href="/admin/tasks" className="grid min-w-0 hover:text-[var(--orange)]">
                      <span>{t.title}</span>
                      <span className={`note ${t.due < d0 ? 'text-accent' : ''}`}>{dayLabel(t.due, d0)}{t.at && ` ${t.at.slice(0, 5).replace(':', '.')}`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {soon.length > 6 && <Link href="/admin/tasks" className="note link">{soon.length - 6} lagi →</Link>}
            </div>
          )}
          {agendaBusy && (
            <div className="card">
              <CardHead title="Agenda" href="/admin/calendar" />
              <Agenda events={events} d0={d0} d1={d1} />
            </div>
          )}
          {waiting.length > 0 && (
            <div className="card">
              <CardHead title="Menunggu balasan" href="/admin/comments" count={waiting.length} />
              <List empty="" rows={waiting.slice(0, 3).map((c) => ({ href: '/admin/comments', title: `${c.name}: ${c.body}`, meta: (c.entries as unknown as { title_id: string } | null)?.title_id ?? '' }))} />
            </div>
          )}
          {(drafts.data ?? []).length > 0 && (
            <div className="card">
              <CardHead title="Lanjutkan menulis" href="/admin/entries?visibility=draft" />
              <List empty="" rows={(drafts.data ?? []).map((d) => ({ href: `/admin/entries/${d.id}`, title: d.title_id || d.title_en || '(tanpa judul)', meta: new Date(d.updated_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) }))} />
            </div>
          )}
          {(notes.data ?? []).length > 0 && (
            <div className="card">
              <CardHead title="Catatan terbaru" href="/admin/entries?kind=notes" />
              <List empty="" rows={(notes.data ?? []).map((n) => ({ href: `/admin/entries/${n.id}`, title: n.title_id || n.title_en || '(tanpa judul)', meta: n.type === 'idea' ? 'Ide' : n.type === 'journal' ? 'Jurnal' : 'Catatan' }))} />
            </div>
          )}
          {(messages.data ?? []).length > 0 && (
            <div className="card">
              <CardHead title="Pesan" href="/admin/messages" />
              <List empty="" rows={(messages.data ?? []).map((m) => ({ href: '/admin/messages', title: `${m.name}: ${m.body}`, meta: new Date(m.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) }))} />
            </div>
          )}
          {/* everything with nothing to show, in one quiet card */}
          {quiet.length > 0 && (
            <div className="card">
              <p className="card-title">Semua tenang</p>
              <ul className="dash-quiet">
                {quiet.map(([label, state, href]) => (
                  <li key={label}><Link href={href}><span>{label}</span><span className="note">{state}</span></Link></li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

const shortDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })

function CardHead({ title, href, count }: { title: string; href: string; count?: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="card-title">
        {title}
        {!!count && <span className="badge">{count}</span>}
      </h2>
      <Link href={href} className="note link whitespace-nowrap">Buka →</Link>
    </div>
  )
}

function List({ rows, empty }: { rows: { href: string; title: string; meta: string }[]; empty: string }) {
  if (!rows.length) return <p className="mt-3 text-muted">{empty}</p>
  return (
    <ul className="mt-2 divide-y divide-[var(--line)]">
      {rows.map((r, i) => (
        <li key={i}>
          <Link href={r.href} className="flex items-baseline justify-between gap-3 py-2 hover:text-[var(--orange)]">
            <span className="min-w-0 truncate">{r.title}</span>
            <span className="note shrink-0">{r.meta}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Agenda({ events, d0, d1 }: { events: CalEvent[] | null | Error; d0: string; d1: string }) {
  if (events instanceof Error) return <p className="mt-3 text-accent">{events.message}</p>
  if (!events) return <p className="mt-3 text-muted">Kalender belum terhubung (perlu pengaturan Google).</p>
  return (
    <div className="mt-3 grid gap-3">
      {[[d0, 'Hari ini'], [d1, 'Besok']].map(([day, label]) => {
        const list = events.filter((e) => eventDay(e) === day)
        return (
          <div key={day}>
            <p className="note">{label}</p>
            {list.length ? (
              <ul>
                {list.map((e) => (
                  <li key={e.id} className="flex gap-3 border-t border-[var(--line)] py-1.5">
                    <span className="note w-24 shrink-0 pt-0.5">{eventTime(e)}</span>
                    <span>{e.summary ?? '(tanpa judul)'}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">Kosong</p>
            )}
          </div>
        )
      })}
    </div>
  )
}

// Reads the session and the URL on every request; no instant-navigation shell for the back office.
export const instant = false
