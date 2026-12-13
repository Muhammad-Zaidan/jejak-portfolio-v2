import { idr, requireOwner, today } from '@/lib/owner'
import { debtDues, debtMatches } from '@/lib/plan'
import { addDebt, answerDebtMatch, deleteDebt, markDebtDone, markDebtPaid, payDebt, updateDebt } from '../../actions'

export const instant = false

type Debt = { id: string; name: string; kind: 'cicilan' | 'paylater'; monthly: number | string; day: number; left: number; next: string }
const longDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

/** The fields of a debt, empty for a new one. */
function Fields({ d }: { d?: Debt }) {
  return (
    <>
      <label className="col-span-full grid gap-1"><span className="note">Nama</span><input name="name" defaultValue={d?.name} placeholder="Kredivo HP" className="field" required /></label>
      <label className="grid gap-1"><span className="note">Jenis</span>
        <select name="kind" defaultValue={d?.kind ?? 'cicilan'} className="field"><option value="cicilan">Cicilan online</option><option value="paylater">Paylater</option></select>
      </label>
      <label className="grid gap-1"><span className="note">Per bulan</span><input name="monthly" inputMode="numeric" defaultValue={d ? Number(d.monthly) : undefined} placeholder="500000" className="field" required /></label>
      <label className="grid gap-1"><span className="note">Sisa kali bayar</span><input name="left" type="number" min={0} defaultValue={d?.left ?? 1} className="field" required /></label>
      <label className="grid gap-1"><span className="note">Jatuh tempo berikutnya</span><input name="next" type="date" defaultValue={d?.next ?? today()} className="field" required /></label>
      <label className="grid gap-1"><span className="note">Tanggal tiap bulan</span><input name="day" type="number" min={1} max={31} defaultValue={d?.day ?? 5} className="field" required /></label>
    </>
  )
}

/**
 * Online installments and paylater. Each one says what is left and when the next bill is due; the daily allowance
 * already sets those bills aside. "Bayar" logs the payment as a transaction and moves the bill on a month.
 */
export default async function Debts() {
  const db = await requireOwner()
  const [{ data, error }, accounts, recent] = await Promise.all([
    db.from('debts').select('*').order('next'),
    db.from('accounts').select('id, name').order('name'),
    // spending not yet tied to a bill, for "is this a payment?"
    db.from('transactions').select('id, amount, date, note, categories!inner(kind)').eq('categories.kind', 'expense').is('debt_id', null).eq('not_debt', false).gte('date', today(-60)),
  ])
  if (error || accounts.error || recent.error) throw new Error((error ?? accounts.error ?? recent.error)!.message)
  const usual = accounts.data!.find((a) => a.name === 'Mandiri')?.id ?? accounts.data![0]?.id
  const debts = data as Debt[]
  const open = debts.filter((d) => d.left > 0)
  const done = debts.filter((d) => d.left === 0)
  const now = today()
  const owed = open.reduce((a, d) => a + Number(d.monthly) * d.left, 0)
  // what falls due in each month, from each debt's tenor and due day (bills of different months never add up)
  const byMonth = new Map<string, { date: string; amount: number; debt: Debt }[]>()
  for (const x of debtDues(open)) byMonth.set(x.date.slice(0, 7), [...(byMonth.get(x.date.slice(0, 7)) ?? []), x])
  const months = [...byMonth.entries()]
  const sum = (list: { amount: number }[]) => list.reduce((a, x) => a + x.amount, 0)
  const monthName = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const matches = debtMatches(open, recent.data!)

  return (
    <div className="grid max-w-4xl gap-10">
      <header>
        <p className="note">Keuangan</p>
        <h1 className="text-5xl font-semibold tracking-tight">Hutang</h1>
      </header>

      <dl className="fin-stats grid gap-6 sm:grid-cols-3">
        <div><dt className="note">Sisa hutang</dt><dd className="text-3xl tabular-nums">{idr(owed)}</dd></div>
        <div><dt className="note">Tagihan {months[0] ? monthName(months[0][0]) : 'berikutnya'}</dt><dd className="text-3xl tabular-nums">{idr(months[0] ? sum(months[0][1]) : 0)}</dd></div>
        <div><dt className="note">Lunas semua</dt><dd className="text-3xl">{months.length ? monthName(months.at(-1)![0]) : '—'}</dd></div>
      </dl>

      {months.length > 0 && (
        <section className="card">
          <h2 className="text-xl font-semibold">Jadwal per bulan</h2>
          <ul className="mt-3">
            {months.map(([m, list], i) => (
              // the next three months open; later ones fold to one line until tapped
              <li key={m} className="border-t border-[var(--line)]">
                <details open={i < 3} className="debt-month">
                  <summary><span className="capitalize">{monthName(m)}</span><span className="note">{list.length} tagihan</span><span className="tabular-nums font-semibold">{idr(sum(list))}</span></summary>
                  <ul>
                    {[...list].sort((a, b) => a.date.localeCompare(b.date)).map((x) => (
                      <li key={x.debt.id + x.date}><span className="note tabular-nums">tgl {+x.date.slice(8)}</span><span>{x.debt.name}</span><span className="tabular-nums">{idr(x.amount)}</span></li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      {matches.length > 0 && (
        <section className="card grid gap-3">
          <h2 className="text-xl font-semibold">Ini bayar tagihan?</h2>
          {matches.map(({ debt, tx }) => (
            <form key={tx.id} action={answerDebtMatch} className="grid gap-2 border-t border-ink/15 pt-3">
              <input type="hidden" name="tx" value={tx.id} /><input type="hidden" name="debt" value={debt.id} />
              <p>{tx.note || 'Transaksi'} <span className="note">· {longDate(tx.date)}</span> <span className="tabular-nums">{idr(Number(tx.amount))}</span></p>
              <p className="note">Jumlahnya sama dengan tagihan <b>{debt.name}</b> yang jatuh tempo {longDate(debt.next)}.</p>
              <div className="flex gap-2">
                <button name="answer" value="yes" className="btn">Ya, ini bayar {debt.name}</button>
                <button name="answer" value="no" className="btn btn-quiet">Bukan</button>
              </div>
            </form>
          ))}
        </section>
      )}

      <section className="card">
        <h2 className="text-xl font-semibold">Berjalan</h2>
        <ul className="mt-3">
          {open.map((d) => (
            <li key={d.id} className="border-t border-ink/15 py-3">
              <details className="fin-edit">
                <summary>
                  <span className="flex justify-between gap-3"><span>{d.name} <span className="note">· {d.kind === 'paylater' ? 'paylater' : 'cicilan'}</span></span><span className="tabular-nums">{idr(Number(d.monthly))}/bln</span></span>
                  <span className={`note ${d.next < now ? 'text-accent' : ''}`}>
                    {d.next < now ? 'Lewat jatuh tempo ' : 'Jatuh tempo '}{longDate(d.next)} · sisa {d.left}× ({idr(Number(d.monthly) * d.left)}) · ketuk untuk ubah
                  </span>
                </summary>
                <form action={updateDebt} className="fin-edit-form grid-cols-2">
                  <input type="hidden" name="id" value={d.id} />
                  <Fields d={d} />
                  <div className="col-span-full flex flex-wrap gap-3"><button className="btn btn-quiet">Simpan</button><button formAction={markDebtDone} formNoValidate className="note lift">tandai lunas semua</button><button formAction={deleteDebt} formNoValidate className="note lift">hapus</button></div>
                </form>
              </details>
              {/* paying here logs the spending too, so nothing has to be entered twice */}
              <form action={payDebt} className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={d.id} />
                <label className="grid gap-1"><span className="note">Dibayar</span><input name="amount" inputMode="numeric" defaultValue={Number(d.monthly)} className="field w-32!" required /></label>
                <label className="grid gap-1"><span className="note">Dari</span>
                  <select name="account_id" defaultValue={usual} className="field">{accounts.data!.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
                </label>
                <label className="grid gap-1"><span className="note">Tanggal</span><input name="date" type="date" defaultValue={now} className="field" /></label>
                <button className="btn">Bayar</button>
                {/* already paid and logged some other way: just move the bill on */}
                <button formAction={markDebtPaid} formNoValidate className="note lift">tandai sudah dibayar</button>
              </form>
            </li>
          ))}
          {open.length === 0 && <li className="note border-t border-ink/15 py-3">Tidak ada hutang berjalan.</li>}
        </ul>
        <details className="fin-more">
          <summary>+ Tambah cicilan atau paylater</summary>
          <form action={addDebt} className="mt-3 grid grid-cols-2 items-end gap-2">
            <Fields />
            <button className="btn btn-quiet col-span-full justify-self-start">Tambah</button>
          </form>
        </details>
      </section>

      <p className="note">
        Tagihan yang jatuh tempo sebelum gajian sudah disisihkan dari jatah jajan. Setelah membayar, tekan <b>Bayar</b>: pembayarannya
        tercatat di arus kas dan tagihannya maju ke bulan depan. Sudah tercatat dengan cara lain? Pakai <b>tandai sudah dibayar</b>.
        Transaksi yang jumlahnya sama dengan tagihan akan ditanyakan di atas.
      </p>

      {done.length > 0 && (
        <section className="card">
          <h2 className="text-xl font-semibold">Lunas</h2>
          <ul className="mt-3">
            {done.map((d) => (
              <li key={d.id} className="flex justify-between gap-3 border-t border-ink/15 py-3">
                <span>{d.name}</span>
                <form action={deleteDebt}><input type="hidden" name="id" value={d.id} /><button className="note lift">hapus</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
