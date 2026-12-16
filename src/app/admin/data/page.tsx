import Link from 'next/link'
import { DRIVE_SCOPE } from '@/lib/backup'
import { requireOwner, today, TZ } from '@/lib/owner'
import { dayLabel } from '@/lib/tasks'
import { backupNow } from '../actions'

export const instant = false

const when = (iso: string) => new Date(iso).toLocaleString('id-ID', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Where the data is kept twice, and the way to take it out. */
export default async function Data() {
  const db = await requireOwner()
  const [snapshots, links] = await Promise.all([
    db.from('snapshots').select('day, created_at').order('day', { ascending: false }),
    db.from('integrations').select('provider, scopes, synced_at, error').in('provider', ['google', 'drive']),
  ])
  if (snapshots.error || links.error) throw new Error((snapshots.error ?? links.error)!.message)
  const drive = links.data.find((l) => l.provider === 'drive')
  const allowed = !!links.data.find((l) => l.provider === 'google')?.scopes.includes(DRIVE_SCOPE)
  const days = snapshots.data

  return (
    <div className="grid max-w-3xl gap-10">
      <header>
        <p className="note">Akun</p>
        <h1>Data & cadangan</h1>
        <p className="mt-3 text-muted">Uang, tugas, catatan, tulisan, dan komentar disalin otomatis tiap malam. Token masuk dan kunci tidak ikut disalin.</p>
      </header>

      <section className="grid gap-3">
        <h2 className="text-2xl font-semibold">Unduh sekarang</h2>
        <div className="flex flex-wrap gap-3">
          <a href="/admin/data/export" className="btn" download>Semua data (JSON)</a>
          <a href="/admin/data/export?format=csv" className="btn btn-quiet" download>Transaksi untuk Excel (CSV)</a>
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className="text-2xl font-semibold">Di luar Supabase: Google Drive</h2>
        <div className="card grid justify-items-start gap-3">
          {!allowed ? (
            <>
              <p>Belum aktif. Ini yang melindungi data kalau proyek Supabase terhapus atau terkunci.</p>
              <ol className="note grid list-decimal gap-1 pl-5">
                <li>Nyalakan <a className="link" href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noreferrer">Google Drive API ↗</a> di proyek Google Cloud yang sama.</li>
                <li>Hubungkan ulang Google dan centang izin Drive. Aplikasi hanya bisa melihat berkas cadangan buatannya sendiri.</li>
              </ol>
              <Link className="btn" href="/admin/google" prefetch={false}>Hubungkan ulang Google</Link>
            </>
          ) : (
            <>
              <p className={drive?.error ? 'text-accent' : ''}>{drive?.error || (drive?.synced_at ? `Aktif. Terakhir tersimpan ${when(drive.synced_at)}.` : 'Izin sudah ada. Cadangan pertama jalan malam ini, atau sekarang:')}</p>
              <form action={backupNow}><button className="btn btn-quiet">Cadangkan sekarang</button></form>
            </>
          )}
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className="text-2xl font-semibold">Salinan harian</h2>
        <p className="note">Disimpan 30 hari di database, untuk membatalkan salah hapus. Cara memulihkan ada di README, bagian Cadangan.</p>
        {days.length ? (
          <ul>
            {days.map((s) => (
              <li key={s.day} className="flex items-baseline justify-between gap-3 border-t border-[var(--line)] py-2">
                <span className="capitalize">{dayLabel(s.day, today())} <span className="note">{when(s.created_at)}</span></span>
                <a href={`/admin/data/export?day=${s.day}`} className="note link" download>unduh</a>
              </li>
            ))}
          </ul>
        ) : <p className="card text-muted">Salinan pertama dibuat malam ini jam 01.00.</p>}
      </section>
    </div>
  )
}
