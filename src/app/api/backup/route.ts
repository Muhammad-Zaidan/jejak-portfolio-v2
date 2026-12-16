import { backupToDrive } from '@/lib/backup'
import { cronDb } from '@/lib/cron'
import { notify } from '@/lib/push'

// Called every night by pg_cron (migration 0016).
export async function GET(req: Request) {
  const db = await cronDb(req)
  if (!db) return new Response('unauthorized', { status: 401 })
  try {
    return Response.json(await backupToDrive(db))
  } catch (e) {
    const body = (e as Error).message
    console.error('backup:', body)
    await notify(db, { title: 'Cadangan ke Google Drive gagal', body, url: '/admin/data', tag: 'backup' })
    return Response.json({ error: body }, { status: 500 })
  }
}
