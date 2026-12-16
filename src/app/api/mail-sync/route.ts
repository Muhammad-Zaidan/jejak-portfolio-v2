import { cronDb } from '@/lib/cron'
import { syncBankMail } from '@/lib/gmail'

// Called every 5 hours by pg_cron (migration 0009).
export async function GET(req: Request) {
  const db = await cronDb(req)
  if (!db) return new Response('unauthorized', { status: 401 })
  try {
    return Response.json(await syncBankMail(db, { force: true }))
  } catch (e) {
    console.error('bank mail sync:', (e as Error).message)
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
