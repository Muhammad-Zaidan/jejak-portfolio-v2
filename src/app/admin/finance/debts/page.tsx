import { idr, requireOwner, today } from '@/lib/owner'
import { addDebt, deleteDebt, payDebt, updateDebt } from '../../actions'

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
 * already sets those bills aside. "Sudah bayar" only moves the bill on: the money is the transaction already logged.
 */
export default async function Debts() {
  const db = await requireOwner()
  const { data, error } = await db.from('debts').select('*').order('next')
  if (error) throw new Error(error.message)
  const debts = data as Debt[]
  const open = debts.filter((d) => d.left > 0)
  const done = debts.filter((d) => d.left === 0)
  const now = today()
  const owed = open.reduce((a, d) => a + Number(d.monthly) * d.left, 0)
  const monthly = open.reduce((a, d) => a + Number(d.monthly), 0)
  const soon = open.filter((d) => d.next <= today(30))

  return (
    <div className="grid max-w-4xl gap-10">
      <header>
        <p className="note">Keuangan</p>
        <h1 className="text-5xl font-semibold tracking-tight">Hutang</h1>
      </header>

      <dl className="fin-stats grid gap-6 sm:grid-cols-3">
        <div><dt className="note">Sisa hutang</dt><dd className="text-3xl tabular-nums">{idr(owed)}</dd></div>
        <div><dt className="note">Per bulan</dt><dd className="text-3xl tabular-nums">{idr(monthly)}</dd></div>
        <div><dt className="note">Jatuh tempo 30 hari</dt><dd className="text-3xl tabular-nums">{idr(soon.reduce((a, d) => a + Number(d.monthly), 0))}</dd></div>
      </dl>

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
                  <div className="col-span-full flex gap-2"><button className="btn btn-quiet">Simpan</button><button formAction={deleteDebt} formNoValidate className="note lift">hapus</button></div>
                </form>
              </details>
              <form action={payDebt} className="mt-2">
                <input type="hidden" name="id" value={d.id} />
                <button className="btn btn-quiet">Sudah bayar bulan ini</button>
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
        Tagihan yang jatuh tempo sebelum gajian sudah disisihkan dari jatah jajan. Setelah bayar (tercatat dari email bank atau
        dicatat sendiri), tekan <b>Sudah bayar</b> supaya tagihannya maju ke bulan depan.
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
