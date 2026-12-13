import Link from 'next/link'
import { idr, requireOwner } from '@/lib/owner'
import { allRows } from '@/lib/rows'
import { summarize } from '@/lib/money'
import { addAccount, addCategory, deleteAccount, deleteCategory, updateAccount, updateCategory } from '../../actions'

const kinds = [['bank', 'Bank'], ['ewallet', 'E-wallet'], ['cash', 'Tunai']] as const

/**
 * Wallets and money categories, every one editable. Removing one that has transactions moves them to another first,
 * so the history and the balances stay whole.
 */
export default async function MoneySettings() {
  const db = await requireOwner()
  const [accounts, categories, tx] = await Promise.all([
    db.from('accounts').select('*').order('name'),
    db.from('categories').select('*').order('kind').order('name'),
    allRows(() => db.from('transactions').select('amount, date, account_id, category_id').order('id')),
  ])
  for (const r of [accounts, categories, tx]) if (r.error) throw new Error(r.error.message)
  const A = accounts.data!, C = categories.data!
  const { balance } = summarize(tx.data!, C, A, '')
  const count = (k: 'account_id' | 'category_id', id: string) => tx.data!.filter((t) => t[k] === id).length
  const to = <input type="hidden" name="to" value="/admin/finance/settings" />

  return (
    <div className="grid max-w-4xl gap-12">
      <header>
        <p className="note"><Link className="lift" href="/admin/finance">Keuangan</Link> / pengaturan</p>
        <h1 className="text-5xl font-semibold tracking-tight">Dompet & kategori</h1>
      </header>

      <section className="grid gap-3">
        <h2 className="text-xl font-semibold">Dompet & rekening</h2>
        <p className="note">Saldo beda dengan aplikasi bank? Ketik saldo yang benar di <b>Saldo sekarang</b>, riwayat transaksinya tidak berubah.</p>
        <ul className="grid gap-3">
          {A.map((a) => {
            const n = count('account_id', a.id)
            return (
              <li key={a.id} className="card">
                <form action={updateAccount} className="grid items-end gap-2 sm:grid-cols-[1fr_9rem_10rem_auto]">
                  <input type="hidden" name="id" value={a.id} />
                  <label className="grid gap-1"><span className="note">Nama</span><input name="name" defaultValue={a.name} className="field" required /></label>
                  <label className="grid gap-1"><span className="note">Jenis</span>
                    <select name="kind" defaultValue={a.kind} className="field">{kinds.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                  </label>
                  {/* the owner types today's balance; the opening balance is worked out from it */}
                  <input type="hidden" name="offset" value={Number(a.opening_balance) - (balance.get(a.id) ?? 0)} />
                  <label className="grid gap-1"><span className="note">Saldo sekarang</span><input name="balance" defaultValue={balance.get(a.id) ?? 0} inputMode="numeric" className="field tabular-nums" /></label>
                  <button className="btn btn-quiet">Simpan</button>
                </form>
                <details className="mt-2 note">
                <summary className="cursor-pointer">{idr(balance.get(a.id) ?? 0)} · {n} transaksi · hapus…</summary>
                <form action={deleteAccount} className="mt-2 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={a.id} />
                  {n > 0 && (
                    <select name="to" required className="field w-auto!" aria-label="Pindahkan transaksinya ke" defaultValue="">
                      <option value="" disabled>pindahkan transaksinya ke…</option>
                      {A.filter((x) => x.id !== a.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                  )}
                  <button className="lift text-accent" data-remove data-confirm={`Hapus dompet ${a.name}?`}>{n > 0 ? 'pindahkan lalu hapus' : 'hapus'}</button>
                </form>
                </details>
              </li>
            )
          })}
        </ul>
        <form action={addAccount} className="card grid items-end gap-2 sm:grid-cols-[1fr_9rem_10rem_auto]">
          {to}
          <label className="grid gap-1"><span className="note">Dompet baru</span><input name="name" placeholder="mis. GoPay" className="field" required /></label>
          <label className="grid gap-1"><span className="note">Jenis</span>
            <select name="kind" className="field">{kinds.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <label className="grid gap-1"><span className="note">Saldo awal</span><input name="opening_balance" inputMode="numeric" placeholder="0" className="field" /></label>
          <button className="btn">Tambah</button>
        </form>
      </section>

      {(['expense', 'income'] as const).map((k) => (
        <section key={k} className="grid gap-3">
          <h2 className="text-xl font-semibold">Kategori {k === 'expense' ? 'pengeluaran' : 'pemasukan'}</h2>
          <ul className="grid gap-2">
            {C.filter((c) => c.kind === k).map((c) => {
              const n = count('category_id', c.id)
              return (
                <li key={c.id} className="card flex flex-wrap items-center gap-2">
                  <form action={updateCategory} className="flex flex-1 gap-2">
                    <input type="hidden" name="id" value={c.id} />
                    <input name="name" defaultValue={c.name} className="field flex-1" required aria-label="Nama kategori" />
                    <button className="btn btn-quiet">Simpan</button>
                  </form>
                  <form action={deleteCategory} className="flex flex-wrap items-center gap-2 note">
                    <input type="hidden" name="id" value={c.id} />
                    <span>{n} transaksi</span>
                    {n > 0 && (
                      <select name="to" required className="field w-auto!" aria-label="Gabungkan ke" defaultValue="">
                        <option value="" disabled>gabungkan ke…</option>
                        {C.filter((x) => x.kind === k && x.id !== c.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </select>
                    )}
                    <button className="lift" data-remove data-confirm={`Hapus kategori ${c.name}?`}>{n > 0 ? 'gabung & hapus' : 'hapus'}</button>
                  </form>
                </li>
              )
            })}
          </ul>
          <form action={addCategory} className="flex gap-2">
            {to}
            <input type="hidden" name="kind" value={k} />
            <input name="name" placeholder={k === 'expense' ? 'Kategori pengeluaran baru' : 'Kategori pemasukan baru'} className="field flex-1" required />
            <button className="btn btn-quiet">Tambah</button>
          </form>
        </section>
      ))}
    </div>
  )
}

export const instant = false
