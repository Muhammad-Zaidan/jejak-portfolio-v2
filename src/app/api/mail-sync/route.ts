import { createClient } from '@supabase/supabase-js'
import { syncBankMail } from '@/lib/gmail'
import type { Db } from '@/lib/owner'

// Called every 5 hours by pg_cron (migration 0009). The database checks the key: it is_owner() only when the
// header's hash is in cron_keys, so a wrong or missing key gets nothing.
export async function GET(req: Request) {
  const key = req.headers.get('x-cron-key')
  if (!key) return new Response('unauthorized', { status: 401 })
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '', {
    auth: { persistSession: false },
    global: { headers: { 'x-cron-key': key } },
  }) as unknown as Db
  const { data: ok } = await db.rpc('is_owner')
  if (!ok) return new Response('unauthorized', { status: 401 })
  try {
    return Response.json(await syncBankMail(db, { force: true }))
  } catch (e) {
    console.error('bank mail sync:', (e as Error).message)
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
