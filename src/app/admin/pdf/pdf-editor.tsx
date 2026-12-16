'use client'
import { useState } from 'react'
import { upload } from '@/components/rich-editor'
import { blockIds, blockNames, slugify, type BlockId, type Pair, type PdfData, type Preset, type Profile, type Story } from '@/lib/pdf'

export type Candidate = { key: string; name: string; icon: string; note: string }
type State = { presets: Preset[]; stories: Story[]; profile: Partial<Record<'id' | 'en', Profile>> }

const empty: Pair = { id: '', en: '' }
const blankStory = (key: string): Story => ({ key, role: empty, problem: empty, approach: empty, result: empty, stack: '', year: '', image: '' })
const move = <T,>(xs: T[], i: number, d: -1 | 1) => {
  const j = i + d
  if (j < 0 || j >= xs.length) return xs
  const n = [...xs]
  ;[n[i], n[j]] = [n[j], n[i]]
  return n
}

/**
 * Everything the PDF holds, edited in place and saved as one JSON field by "Simpan perubahan". Three parts: the copies
 * (one per kind of application), the story of each project, and the CV lines.
 */
export function PdfEditor({ initial, candidates, pitch }: { initial: State; candidates: Candidate[]; pitch: Pair }) {
  const [s, setS] = useState<State>(initial)
  const setPreset = (i: number, patch: Partial<Preset>) => setS((x) => ({ ...x, presets: x.presets.map((p, k) => (k === i ? { ...p, ...patch } : p)) }))
  const story = (key: string) => s.stories.find((x) => x.key === key) ?? blankStory(key)
  const setStory = (key: string, patch: Partial<Story>) =>
    setS((x) => ({ ...x, stories: x.stories.some((y) => y.key === key) ? x.stories.map((y) => (y.key === key ? { ...y, ...patch } : y)) : [...x.stories, { ...blankStory(key), ...patch }] }))
  const setProfile = (l: 'id' | 'en', patch: Partial<Profile>) =>
    setS((x) => ({ ...x, profile: { ...x.profile, [l]: { experience: '', education: '', skills: '', ...x.profile[l], ...patch } } }))
  const name = (key: string) => candidates.find((c) => c.key === key)?.name ?? key
  const data: PdfData = s

  return (
    <div className="grid gap-14">
      <input type="hidden" name="pdf" value={JSON.stringify(data)} />

      <Section title="Versi PDF" hint="Satu versi per jenis lamaran: pilih proyek yang paling cocok dengan posisinya, 3 sampai 4 sudah cukup. Versi pertama terbuka di /pdf.">
        <div className="grid gap-6">
          {s.presets.map((p, i) => {
            const off = blockIds.filter((b) => !p.blocks.includes(b))
            const left = candidates.filter((c) => !p.picks.includes(c.key))
            return (
              <fieldset key={i} className="grid gap-4 rounded-2xl border border-[var(--line)] p-4">
                <legend className="sr-only">Versi {i + 1}</legend>
                <div className="flex flex-wrap items-center gap-3">
                  <input value={p.name} onChange={(e) => setPreset(i, { name: e.target.value, slug: slugify(e.target.value) || p.slug })} placeholder="Nama versi, mis. Otomasi industri" className="field min-w-[12rem] flex-1" aria-label={`Nama versi ${i + 1}`} />
                  <select value={p.lang} onChange={(e) => setPreset(i, { lang: e.target.value === 'en' ? 'en' : 'id' })} className="field w-auto" aria-label={`Bahasa versi ${i + 1}`}>
                    <option value="id">Bahasa Indonesia</option>
                    <option value="en">English</option>
                  </select>
                  <a href={`/pdf/${p.slug}`} target="_blank" rel="noreferrer" className="btn-quiet btn">Buka /pdf/{p.slug} ↗</a>
                  <button type="button" className="btn-quiet btn" onClick={() => setS((x) => ({ ...x, presets: [...x.presets, { ...p, name: `${p.name} salinan`, slug: `${p.slug}-2` }] }))}>Gandakan</button>
                  {s.presets.length > 1 && (
                    <button type="button" className="btn-quiet btn" onClick={() => setS((x) => ({ ...x, presets: x.presets.filter((_, k) => k !== i) }))}>Hapus</button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    <span className="note">Posisi yang dilamar (tampil di sampul)</span>
                    <input value={p.target} onChange={(e) => setPreset(i, { target: e.target.value })} placeholder="mis. Automation Engineer" className="field" />
                  </label>
                  <label className="grid gap-1">
                    <span className="note">Kalimat sampul · kosongkan untuk kalimat pembuka situs</span>
                    <input value={p.pitch} onChange={(e) => setPreset(i, { pitch: e.target.value })} placeholder={pitch[p.lang]} className="field" />
                  </label>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="grid content-start gap-2">
                    <span className="note">Halaman, urut setelah sampul</span>
                    {p.blocks.map((b, k) => (
                      <div key={b} className="flex items-center gap-2">
                        <label className="check flex-1"><input type="checkbox" checked onChange={() => setPreset(i, { blocks: p.blocks.filter((x) => x !== b) })} /> {blockNames[b]}</label>
                        <button type="button" className="btn-quiet btn" disabled={k === 0} onClick={() => setPreset(i, { blocks: move(p.blocks, k, -1) })} aria-label={`Naikkan ${blockNames[b]}`}>↑</button>
                        <button type="button" className="btn-quiet btn" disabled={k === p.blocks.length - 1} onClick={() => setPreset(i, { blocks: move(p.blocks, k, 1) })} aria-label={`Turunkan ${blockNames[b]}`}>↓</button>
                      </div>
                    ))}
                    {off.map((b: BlockId) => (
                      <label key={b} className="check opacity-60"><input type="checkbox" checked={false} onChange={() => setPreset(i, { blocks: [...p.blocks, b] })} /> {blockNames[b]}</label>
                    ))}
                  </div>
                  <div className="grid content-start gap-2">
                    <span className="note">Proyek pilihan, satu halaman per proyek</span>
                    {p.picks.length === 0 && <span className="note">Belum ada proyek dipilih.</span>}
                    {p.picks.map((key, k) => (
                      <div key={key} className="flex items-center gap-2">
                        <span className="flex-1">{String(k + 1).padStart(2, '0')} · {name(key)}</span>
                        <button type="button" className="btn-quiet btn" disabled={k === 0} onClick={() => setPreset(i, { picks: move(p.picks, k, -1) })} aria-label={`Naikkan ${name(key)}`}>↑</button>
                        <button type="button" className="btn-quiet btn" disabled={k === p.picks.length - 1} onClick={() => setPreset(i, { picks: move(p.picks, k, 1) })} aria-label={`Turunkan ${name(key)}`}>↓</button>
                        <button type="button" className="btn-quiet btn" onClick={() => setPreset(i, { picks: p.picks.filter((x) => x !== key) })} aria-label={`Lepas ${name(key)}`}>✕</button>
                      </div>
                    ))}
                    {left.length > 0 && p.picks.length < 8 && (
                      <select value="" onChange={(e) => e.target.value && setPreset(i, { picks: [...p.picks, e.target.value] })} className="field" aria-label="Tambah proyek">
                        <option value="">+ Tambah proyek…</option>
                        {left.map((c) => <option key={c.key} value={c.key}>{c.name} · {c.note}</option>)}
                      </select>
                    )}
                  </div>
                </div>
              </fieldset>
            )
          })}
          <button type="button" className="btn-quiet btn justify-self-start" onClick={() => setS((x) => ({ ...x, presets: [...x.presets, { slug: `versi-${x.presets.length + 1}`, name: `Versi ${x.presets.length + 1}`, lang: 'id', target: '', pitch: '', blocks: [...blockIds], picks: [] }] }))}>+ Versi baru</button>
        </div>
      </Section>

      <Section title="Cerita proyek" hint="Satu halaman PDF per proyek: masalah, cara, hasil. Satu sampai dua kalimat tiap bagian; angka nyata (waktu, biaya, akurasi) paling diingat perekrut. Gambar kosong memakai tampilan laman live-nya langsung.">
        <div className="grid gap-3">
          {candidates.map((c) => {
            const st = story(c.key)
            const pairField = (k: 'role' | 'problem' | 'approach' | 'result', label: string, ph: string, rows = 2) => (
              <div className="grid gap-2 sm:grid-cols-2">
                {(['id', 'en'] as const).map((l) => (
                  <label key={l} className="grid gap-1">
                    <span className="note">{label} · {l.toUpperCase()}</span>
                    <textarea value={st[k][l]} onChange={(e) => setStory(c.key, { [k]: { ...st[k], [l]: e.target.value } })} rows={rows} placeholder={l === 'id' ? ph : ''} className="field" />
                  </label>
                ))}
              </div>
            )
            return (
              <details key={c.key} className="rounded-2xl border border-[var(--line)] p-4">
                <summary className="flex cursor-pointer items-center gap-3">
                  {c.icon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.icon} alt="" className="h-8 w-8 rounded-lg object-cover" />
                  ) : (
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-surface text-sm font-semibold" aria-hidden>{c.name.slice(0, 1)}</span>
                  )}
                  <span className="font-semibold">{c.name}</span>
                  <span className="note">{c.note}</span>
                </summary>
                <div className="mt-4 grid gap-4">
                  {pairField('role', 'Peran saya', 'mis. Sendiri, dari desain sampai rilis · atau: Programmer PLC di tim 4 orang', 1)}
                  {pairField('problem', 'Masalah', 'Apa yang sulit atau lambat sebelum proyek ini ada?')}
                  {pairField('approach', 'Cara', 'Apa yang kamu bangun dan keputusan teknis utamanya?')}
                  {pairField('result', 'Hasil', 'Apa yang berubah? Pakai angka kalau ada.')}
                  <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                    <label className="grid gap-1">
                      <span className="note">Alat dan teknologi</span>
                      <input value={st.stack} onChange={(e) => setStory(c.key, { stack: e.target.value })} placeholder="mis. ESP32, Modbus RTU, Next.js" className="field" />
                    </label>
                    <label className="grid gap-1">
                      <span className="note">Tahun</span>
                      <input value={st.year} onChange={(e) => setStory(c.key, { year: e.target.value })} placeholder="2026" className="field" />
                    </label>
                  </div>
                  <ImageField value={st.image} onChange={(image) => setStory(c.key, { image })} />
                </div>
              </details>
            )
          })}
        </div>
      </Section>

      <Section title="Profil CV" hint="Satu baris satu isian, bagian dipisah tanda |. Kosongkan bagian yang tidak perlu; yang kosong tidak tampil di PDF.">
        <div className="grid gap-10 lg:grid-cols-2">
          {(['id', 'en'] as const).map((l) => {
            const pr = s.profile[l] ?? { experience: '', education: '', skills: '' }
            return (
              <fieldset key={l} className="grid content-start gap-4">
                <legend className="lang-tag">{l === 'id' ? 'Bahasa Indonesia' : 'English'}</legend>
                <label className="grid gap-1">
                  <span className="note">Pengalaman · peran | tempat | waktu | satu kalimat</span>
                  <textarea value={pr.experience} onChange={(e) => setProfile(l, { experience: e.target.value })} rows={4} placeholder={l === 'id' ? 'Magang Engineer | Nama perusahaan | Jul 2026 – sekarang | Apa yang kamu kerjakan' : 'Engineering Intern | Company | Jul 2026 – now | What you did'} className="field" />
                </label>
                <label className="grid gap-1">
                  <span className="note">Pendidikan · program | kampus | tahun | catatan</span>
                  <textarea value={pr.education} onChange={(e) => setProfile(l, { education: e.target.value })} rows={3} placeholder={l === 'id' ? 'D4 Teknik Otomasi Industri | Nama kampus | 2023 – 2027 | Fokus atau IPK' : 'B.A.Sc. Industrial Automation | Campus | 2023 – 2027 | Focus'} className="field" />
                </label>
                <label className="grid gap-1">
                  <span className="note">Keahlian · kelompok: a, b, c</span>
                  <textarea value={pr.skills} onChange={(e) => setProfile(l, { skills: e.target.value })} rows={4} placeholder={'PLC & SCADA: ladder, HMI, Modbus\nEmbedded: ESP32, STM32, C\nWeb: Next.js, TypeScript'} className="field" />
                </label>
              </fieldset>
            )
          })}
        </div>
      </Section>
    </div>
  )
}

function ImageField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [busy, setBusy] = useState('')
  async function pick(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) return setBusy('Pilih file gambar.')
    setBusy('Mengunggah…')
    try {
      onChange(await upload(file))
      setBusy('')
    } catch (e) {
      setBusy(`Gagal: ${(e as Error).message}`)
    }
  }
  return (
    <div className="grid gap-1">
      <span className="note">Gambar besar · screenshot, foto alat, atau diagram, paling pas lebar 16:9</span>
      <div className="flex flex-wrap items-center gap-2">
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Unggah atau tempel link" className="field min-w-0 flex-1" />
        <label className="btn-quiet btn cursor-pointer">
          Unggah gambar
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {value && <button type="button" className="btn-quiet btn" onClick={() => onChange('')}>Kosongkan</button>}
      </div>
      {busy && <span role="status" className="note">{busy}</span>}
    </div>
  )
}

function Section({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="panel grid gap-6">
      <div>
        <h2>{title}</h2>
        <p className="note mt-1">{hint}</p>
      </div>
      {children}
    </section>
  )
}
