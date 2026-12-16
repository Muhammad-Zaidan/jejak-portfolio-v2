// A copy of everything outside Supabase: one JSON file a day in the owner's Google Drive. The app may only see files
// it made itself (drive.file), never the rest of the Drive.
import { accessToken } from './google'
import { today, type Db } from './owner'

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'

export async function backupToDrive(db: Db) {
  const { data: g } = await db.from('integrations').select('scopes').eq('provider', 'google').maybeSingle()
  if (!g?.scopes.includes(DRIVE_SCOPE)) return { skipped: 'no-drive' as const }
  const save = (error: string) => db.from('integrations').upsert({ provider: 'drive', refresh_token_enc: '', error, ...(!error && { synced_at: new Date().toISOString() }) })
  try {
    const token = await accessToken(db)
    const { data, error } = await db.rpc('export_data')
    if (error) throw new Error(error.message)
    const call = async (url: string, init?: RequestInit) => {
      const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...init?.headers } })
      if (!res.ok) throw new Error(res.status === 403 ? 'Google Drive menolak (403). Aktifkan Google Drive API di Google Cloud.' : `Google Drive ${res.status}`)
      return res.json()
    }
    // named by day of the month: the same 31 files are written over in turn, so the Drive never fills up
    const name = `personal-os-tgl-${today().slice(8)}.json`
    const q = encodeURIComponent(`name = '${name}' and trashed = false`)
    const { files } = (await call(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)`)) as { files: { id: string }[] }
    const mark = 'personal-os-backup-boundary'
    const body = [
      `--${mark}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify({ name, description: `Cadangan Personal OS ${today()}` }),
      `--${mark}`, 'Content-Type: application/json', '', JSON.stringify(data),
      `--${mark}--`,
    ].join('\r\n')
    await call(`https://www.googleapis.com/upload/drive/v3/files${files[0] ? `/${files[0].id}` : ''}?uploadType=multipart&fields=id`, {
      method: files[0] ? 'PATCH' : 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${mark}` },
      body,
    })
    await save('')
    return { saved: name }
  } catch (e) {
    await save((e as Error).message.slice(0, 300))
    throw e
  }
}
