import { requireOwner } from '@/lib/owner'
import { dict } from '@/lib/i18n'
import { defaultLive } from '@/lib/live'
import { cleanLive, type SiteData } from '@/lib/site'
import { cleanPdf, defaultPreset, liveKey, storiesOf } from '@/lib/pdf'
import { savePdf } from '../actions'
import { PdfEditor, type Candidate } from './pdf-editor'

// The job-application PDF: which copies exist, what each holds, the story of each project and the CV lines.
export default async function PdfSettings({ searchParams }: PageProps<'/admin/pdf'>) {
  const db = await requireOwner()
  const { saved, e } = await searchParams
  const [{ data: row }, { data: entries }] = await Promise.all([
    db.from('site').select('data').eq('id', 1).maybeSingle(),
    db.from('entries').select('id, title_id, title_en, visibility').eq('category', 'project').order('published_at', { ascending: false }),
  ])
  const d: SiteData = row?.data ?? {}
  const pdf = cleanPdf(d.pdf)
  const candidates: Candidate[] = [
    ...(cleanLive(d.live) ?? defaultLive).map((s) => ({ key: liveKey(s.name), name: s.name, icon: s.icon, note: s.url ? 'Laman live' : 'Laman live, belum tampil di PDF sampai alamatnya diisi' })),
    ...(entries ?? []).map((x) => ({
      key: `entry:${x.id}`,
      name: x.title_id || x.title_en || 'Tanpa judul',
      icon: '',
      note: x.visibility === 'public' ? 'Tulisan proyek' : 'Tulisan proyek, belum publik: tidak ikut di PDF sampai terbit',
    })),
  ]

  return (
    <form action={savePdf} className="grid gap-14">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="note">Lampiran lamaran kerja</p>
          <h1>Portofolio PDF</h1>
          <p className="note mt-2 max-w-[60ch]">
            Sampul, profil, 3 sampai 4 proyek satu per halaman, laman live lainnya, lalu penutup. Buat satu versi per jenis lamaran;
            buka versinya, tekan Unduh PDF, lalu pilih Simpan sebagai PDF.
          </p>
        </div>
      </header>
      <PdfEditor
        initial={{ presets: pdf.presets.length ? pdf.presets : [defaultPreset], stories: [...storiesOf(pdf).values()], profile: pdf.profile }}
        candidates={candidates}
        pitch={{ id: dict.id.home.line, en: dict.en.home.line }}
      />
      <div className="savebar">
        <button className="btn">Simpan perubahan</button>
        {saved && <span role="status" className="note">Tersimpan. PDF sudah memakai isi terbaru.</span>}
        {e && <span role="status" className="note">Gagal menyimpan. Muat ulang halaman lalu coba lagi.</span>}
      </div>
    </form>
  )
}

export const instant = false
