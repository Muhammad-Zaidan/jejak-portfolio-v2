import { createClient } from '@supabase/supabase-js'
import type { Db } from './owner'

/**
 * The database as a scheduled job sees it, or null. pg_cron sends a key in x-cron-key and the database checks it:
 * is_owner() only when the header's hash is in cron_keys, so a wrong or missing key gets nothing.
 */
export async function cronDb(req: Request): Promise<Db | null> {
  const key = req.headers.get('x-cron-key')
  if (!key) return null
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '', {
    auth: { persistSession: false },
    global: { headers: { 'x-cron-key': key } },
  }) as unknown as Db
  const { data: ok } = await db.rpc('is_owner')
  return ok ? db : null
}
