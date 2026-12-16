'use client'
import { useState } from 'react'
import { upload } from '@/components/rich-editor'
import type { LiveSite } from '@/lib/site'

const blank = (): LiveSite => ({ name: '', url: 'https://', icon: '', tag: { id: '', en: '' }, desc: { id: '', en: '' } })

/**
 * The "Laman live" list: add, edit, reorder and remove the sites shown on the home page. The rows travel to saveSite
 * as one JSON field, so they are saved with the rest of the page by "Simpan perubahan".
 */
export function LiveEditor({ initial }: { initial: LiveSite[] }) {
  const [rows, setRows] = useState<LiveSite[]>(initial)
  const [busy, setBusy] = useState<Record<number, string>>({})

  const set = (i: number, patch: Partial<LiveSite>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  const move = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const j = i + d
      if (j < 0 || j >= r.length) return r
      const next = [...r]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  async function pick(i: number, file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) return setBusy((b) => ({ ...b, [i]: 'Pilih file gambar.' }))
    setBusy((b) => ({ ...b, [i]: 'Mengunggah…' }))
    try {
      set(i, { icon: await upload(file) })
      setBusy((b) => ({ ...b, [i]: '' }))
    } catch (e) {
      setBusy((b) => ({ ...b, [i]: `Gagal: ${(e as Error).message}` }))
    }
  }

  return (
    <div className="grid gap-4">
      <input type="hidden" name="live" value={JSON.stringify(rows)} />
      {rows.map((r, i) => (
        <fieldset key={i} className="live-row grid gap-3 rounded-2xl border border-[var(--line)] p-4">
          <legend className="sr-only">Laman {i + 1}</legend>
          <div className="flex flex-wrap items-center gap-3">
            <div className="grid h-14 w-14 flex-none place-items-center overflow-hidden rounded-xl bg-surface text-lg font-semibold">
              {r.icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.icon} alt="" className="h-full w-full object-cover" />
              ) : (
                <span aria-hidden>{r.name.slice(0, 1) || '?'}</span>
              )}
            </div>
            <input value={r.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Nama aplikasi" className="field min-w-[10rem] flex-1" aria-label={`Nama laman ${i + 1}`} />
            {!/^https?:\/\/\S+$/.test(r.url.trim()) && <span className="note">Belum live, belum tampil</span>}
            <div className="flex gap-1">
              <button type="button" className="btn-quiet btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Naikkan ${r.name || `laman ${i + 1}`}`}>↑</button>
              <button type="button" className="btn-quiet btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Turunkan ${r.name || `laman ${i + 1}`}`}>↓</button>
              <button type="button" className="btn-quiet btn" onClick={() => setRows((x) => x.filter((_, k) => k !== i))}>Hapus</button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={r.url} onChange={(e) => set(i, { url: e.target.value })} placeholder="https://…vercel.app (kosong = belum live)" className="field" aria-label={`Alamat laman ${i + 1}`} />
            <div className="flex flex-wrap items-center gap-2">
              <input value={r.icon} onChange={(e) => set(i, { icon: e.target.value })} placeholder="Ikon: unggah atau tempel link" className="field min-w-0 flex-1" aria-label={`Ikon laman ${i + 1}`} />
              <label className="btn-quiet btn cursor-pointer">
                Unggah ikon
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(i, e.target.files?.[0])} />
              </label>
            </div>
            <input value={r.repo ?? ''} onChange={(e) => set(i, { repo: e.target.value })} placeholder="Repo GitHub (opsional): https://github.com/…" className="field sm:col-span-2" aria-label={`Repo laman ${i + 1}`} />
            <input value={r.tag.id} onChange={(e) => set(i, { tag: { ...r.tag, id: e.target.value } })} placeholder="Kalimat pendek (ID), tampil di kartu" className="field" aria-label={`Kalimat pendek Indonesia laman ${i + 1}`} />
            <input value={r.tag.en} onChange={(e) => set(i, { tag: { ...r.tag, en: e.target.value } })} placeholder="Short line (EN)" className="field" aria-label={`Kalimat pendek Inggris laman ${i + 1}`} />
            <textarea value={r.desc.id} onChange={(e) => set(i, { desc: { ...r.desc, id: e.target.value } })} placeholder="Deskripsi (ID), muncul saat kartu disorot atau diketuk" rows={3} maxLength={240} className="field" aria-label={`Deskripsi Indonesia laman ${i + 1}`} />
            <textarea value={r.desc.en} onChange={(e) => set(i, { desc: { ...r.desc, en: e.target.value } })} placeholder="Description (EN)" rows={3} maxLength={240} className="field" aria-label={`Deskripsi Inggris laman ${i + 1}`} />
          </div>
          {busy[i] && <span role="status" className="note">{busy[i]}</span>}
        </fieldset>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-quiet btn" onClick={() => setRows((r) => [...r, blank()])}>+ Tambah laman</button>
        <span className="note">Laman tanpa alamat disimpan sebagai belum live dan baru tampil setelah alamatnya diisi. Repo tampil di PDF. Urutan di sini sama dengan di situs.</span>
      </div>
    </div>
  )
}
