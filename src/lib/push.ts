// Notifications to the owner's own devices (Web Push). The signing key pair is made on first use and kept encrypted
// next to the Google token, so there is nothing to set up on the server.
import { generateVAPIDKeys, sendNotification } from 'web-push'
import { decrypt, encrypt } from './crypto'
import type { Db } from './owner'

type Keys = { publicKey: string; privateKey: string }
export type Note = { title: string; body: string; url?: string; tag?: string }

async function keys(db: Db): Promise<Keys> {
  const read = async () => {
    const { data, error } = await db.from('integrations').select('refresh_token_enc').eq('provider', 'webpush').maybeSingle()
    if (error) throw new Error(error.message)
    return data && (JSON.parse(decrypt(data.refresh_token_enc)) as Keys)
  }
  const have = await read()
  if (have) return have
  const made = generateVAPIDKeys()
  const { error } = await db.from('integrations').insert({ provider: 'webpush', refresh_token_enc: encrypt(JSON.stringify(made)) })
  // two first uses at once: the pair that was saved first is the one every device must know
  if (error) return (await read())!
  return made
}
export const pushKey = async (db: Db) => (await keys(db)).publicKey

/**
 * Sends to every device that asked for it and returns how many took it. A device that is gone is forgotten. Never
 * throws: a notification is the extra, not the work it reports on.
 */
export async function notify(db: Db, note: Note) {
  try {
    const { data: subs, error } = await db.from('push_subscriptions').select('endpoint, p256dh, auth')
    if (error) throw new Error(error.message)
    if (!subs.length) return 0
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? ''
    const vapidDetails = { subject: site.startsWith('https://') ? site : 'https://localhost', ...(await keys(db)) }
    const sent = await Promise.all(
      subs.map(async (s) => {
        try {
          await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(note), { vapidDetails, TTL: 12 * 3600, urgency: 'high', timeout: 10000 })
          return true
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode
          if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
          else console.error('push:', status ?? (e as Error).message)
          return false
        }
      }),
    )
    return sent.filter(Boolean).length
  } catch (e) {
    console.error('push:', (e as Error).message)
    return 0
  }
}
