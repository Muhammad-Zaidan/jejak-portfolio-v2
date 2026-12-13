import Link from 'next/link'
import { requireOwner } from '@/lib/owner'
import { deleteEntryCategory, saveEntryCategory } from '../../actions'

/** Writing categories: the tabs on the Writing page. Proyek stays, because the Projects page is built on it. */
export default async function EntryCategories() {
  const db = await requireOwner()
  const [cats, entries] = await Promise.all([
    db.from('entry_categories').select('*').order('sort').order('name_id'),
    db.from('entries').select('category').not('category', 'is', null),
  ])
  if (cats.error) throw new Error(cats.error.message)
  const used = new Map<string, number>()
  for (const e of entries.data ?? []) used.set(e.category, (used.get(e.category) ?? 0) + 1)

  return (
    <div className="grid max-w-3xl gap-10">
      <header>
        <p className="note"><Link className="lift" href="/admin/entries">Tulisan</Link> / kategori</p>
        <h1 className="text-5xl font-semibold tracking-tight">Kategori tulisan</h1>
        <p className="note mt-2">Jadi tab di halaman Tulisan. Urutan kecil tampil lebih dulu. Menghapus kategori membuat tulisannya tanpa kategori, tidak ikut terhapus.</p>
      </header>
      <ul className="grid gap-3">
        {cats.data!.map((c) => (
          <li key={c.slug} className="card">
            <form action={saveEntryCategory} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_8rem_4rem_auto]">
              <input type="hidden" name="old" value={c.slug} />
              <label className="grid gap-1"><span className="note">Nama</span><input name="name_id" defaultValue={c.name_id} className="field" required /></label>
              <label className="grid gap-1"><span className="note">Nama (English)</span><input name="name_en" defaultValue={c.name_en} className="field" /></label>
              <label className="grid gap-1"><span className="note">Alamat</span><input name="slug" defaultValue={c.slug} className="field" readOnly={c.slug === 'project'} /></label>
              <label className="grid gap-1"><span className="note">Urutan</span><input name="sort" type="number" defaultValue={c.sort} className="field" /></label>
              <span className="flex items-center gap-3">
                <button className="btn btn-quiet">Simpan</button>
                {c.slug !== 'project' && <button formAction={deleteEntryCategory} formNoValidate className="note lift" data-remove>hapus</button>}
              </span>
            </form>
            <p className="note mt-2">{used.get(c.slug) ?? 0} tulisan{c.slug === 'project' ? ' · dipakai halaman Proyek, alamatnya tetap' : ''}</p>
          </li>
        ))}
      </ul>
      <form action={saveEntryCategory} className="card grid items-end gap-2 sm:grid-cols-[1fr_1fr_4rem_auto]">
        <label className="grid gap-1"><span className="note">Kategori baru</span><input name="name_id" placeholder="mis. Tutorial" className="field" required /></label>
        <label className="grid gap-1"><span className="note">Nama (English)</span><input name="name_en" placeholder="Tutorials" className="field" /></label>
        <label className="grid gap-1"><span className="note">Urutan</span><input name="sort" type="number" defaultValue={cats.data!.length} className="field" /></label>
        <button className="btn">Tambah</button>
      </form>
    </div>
  )
}

export const instant = false
