'use server'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { refresh, updateTag } from 'next/cache'
import { createEvent, deleteEvent, updateEvent } from '@/lib/gcal'
import { clock, requireOwner, today, type Db } from '@/lib/owner'
import { cleanLive, copyKeys, sections, type SiteData } from '@/lib/site'
import { cleanPdf } from '@/lib/pdf'
import { createClient } from '@supabase/supabase-js'
import { sessionDb } from '@/lib/supabase'
import { deviceName, recordSignIn } from '@/lib/device'
import { syncBankMail } from '@/lib/gmail'
import { backupToDrive } from '@/lib/backup'
import { matchRule } from '@/lib/bankmail'
import { advanceDebt, categoryNamed, installmentCategory, linkPayment } from '@/lib/bills'
import { describe, kindLabel, parseCapture, type Kind } from '@/lib/capture'
import { notify } from '@/lib/push'
import { nextRepeat } from '@/lib/tasks'
import { tagSlug } from '@/lib/tags'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const list = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean)
const slugify = (v: string) =>
  v.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}

// ── Auth ────────────────────────────────────────────────────────────────

/** Sign-in link by email: works before Google is set up. Only the owner's address gets past the callback. */
export async function signInEmail(f: FormData) {
  const email = s(f, 'email')
  const h = await headers()
  if (!/^\S+@\S+\.\S+$/.test(email)) redirect('/admin/login?e=email')
  const origin = h.get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL
  // implicit flow: the link itself carries the session, so it works from any browser or device (a PKCE link only
  // works in the browser that asked for it, which fails when the mail app opens links somewhere else)
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/admin/confirm`, shouldCreateUser: false } })
  redirect(error ? `/admin/login?e=send&m=${encodeURIComponent(error.message)}` : '/admin/login?sent=1')
}

/**
 * The sign-in link from the email, pasted instead of opened. An app on the iPhone home screen has its own storage, so a
 * link that opens in Safari signs in Safari and not the app.
 */
export async function signInPasted(f: FormData) {
  const token = /^https:\/\//.test(s(f, 'link')) && URL.canParse(s(f, 'link')) ? new URL(s(f, 'link')).searchParams.get('token') : null
  if (!token) redirect('/admin/login?e=link&sent=1')
  const db = await sessionDb()
  const { error } = await db.auth.verifyOtp({ token_hash: token, type: 'magiclink' })
  if (error) redirect('/admin/login?e=failed')
  redirect((await noteSignIn('email')) ? '/admin' : '/admin/login?e=forbidden')
}

/** After a passkey sign-in in the browser: confirm it is the owner (or sign straight out) and note the device. */
export async function noteSignIn(method: 'passkey' | 'email' = 'passkey') {
  const db = await sessionDb()
  const { data: ok } = await db.rpc('is_owner')
  if (!ok) {
    await db.auth.signOut()
    return false
  }
  await recordSignIn(db, method === 'email' ? 'email' : 'passkey')
  return true
}

export async function renamePasskey(f: FormData) {
  const db = await requireOwner()
  check((await db.auth.passkey.update({ passkeyId: s(f, 'id'), friendlyName: s(f, 'name').slice(0, 120) || 'Passkey' })).error)
  redirect('/admin/devices')
}

export async function deletePasskey(f: FormData) {
  const db = await requireOwner()
  check((await db.auth.passkey.delete({ passkeyId: s(f, 'id') })).error)
  redirect('/admin/devices')
}

/** Forget a device: its history goes, so its next sign-in shows up as a new device. */
export async function forgetDevice(f: FormData) {
  const db = await requireOwner()
  check((await db.from('sign_ins').delete().eq('device', s(f, 'device'))).error)
  redirect('/admin/devices')
}

export async function signOut() {
  const db = await sessionDb()
  await db.auth.signOut()
  redirect('/admin/login')
}

// ── Writing ─────────────────────────────────────────────────────────────

export async function saveEntry(f: FormData) {
  const db = await requireOwner()
  const id = s(f, 'id')
  const visibility = s(f, 'visibility')
  const shared = visibility === 'public' || visibility === 'unlisted'
  // a tag typed again in other letters (esp32, ESP-32) joins the one already in use (ESP32)
  const known = new Map<string, string>()
  for (const r of (await db.from('entries').select('tags')).data ?? []) for (const t of r.tags as string[]) if (!known.has(tagSlug(t))) known.set(tagSlug(t), t)
  const tags = [...new Map(list(s(f, 'tags')).filter((t) => tagSlug(t)).map((t) => [tagSlug(t), known.get(tagSlug(t)) ?? t.slice(0, 40)])).values()]
  const row = {
    type: s(f, 'type'),
    visibility,
    idea_stage: s(f, 'idea_stage') || null,
    slug: slugify(s(f, 'slug')) || (shared ? slugify(s(f, 'title_id') || s(f, 'title_en')) || null : null),
    category: s(f, 'category') || null,
    tags,
    title_id: s(f, 'title_id'),
    title_en: s(f, 'title_en'),
    excerpt_id: s(f, 'excerpt_id'),
    excerpt_en: s(f, 'excerpt_en'),
    body_id: String(f.get('body_id') ?? ''),
    body_en: String(f.get('body_en') ?? ''),
    published_at: s(f, 'published_at') || (visibility === 'public' ? new Date().toISOString() : null),
    updated_at: new Date().toISOString(),
    cover_url: /^https?:\/\//.test(s(f, 'cover_url')) ? s(f, 'cover_url') : null, // only links, never script URLs
    featured: f.get('featured') === 'on',
  }
  const q = id ? db.from('entries').update(row).eq('id', id) : db.from('entries').insert(row)
  const { data, error } = await q.select('id').single()
  check(error)
  updateTag('content')
  redirect(`/admin/entries/${data!.id}?saved=1`)
}

export async function deleteEntry(f: FormData) {
  const db = await requireOwner()
  check((await db.from('entries').delete().eq('id', s(f, 'id'))).error)
  updateTag('content')
  redirect('/admin/entries')
}

const toCats = () => redirect('/admin/entries/categories')

/** Add or edit a writing category. 'project' keeps its address: the Projects page is built on it. */
export async function saveEntryCategory(f: FormData) {
  const db = await requireOwner()
  const old = s(f, 'old')
  const slug = old === 'project' ? 'project' : slugify(s(f, 'slug') || s(f, 'name_id')).slice(0, 40)
  if (!slug || !s(f, 'name_id')) throw new Error('Nama kategori wajib diisi.')
  const row = { slug, name_id: s(f, 'name_id').slice(0, 60), name_en: s(f, 'name_en').slice(0, 60), sort: Number(s(f, 'sort')) || 0 }
  check((old ? await db.from('entry_categories').update(row).eq('slug', old) : await db.from('entry_categories').insert(row)).error)
  updateTag('content')
  toCats()
}

export async function deleteEntryCategory(f: FormData) {
  const db = await requireOwner()
  const slug = s(f, 'old')
  if (slug === 'project') throw new Error('Kategori Proyek tidak bisa dihapus.')
  check((await db.from('entry_categories').delete().eq('slug', slug)).error) // its posts become uncategorised
  updateTag('content')
  toCats()
}

export type Captured = { ok: boolean; said: string }

/**
 * The one way in for everything typed quickly: the dashboard box, Ctrl+K, the to-do page and notes kept while offline.
 * `id` is made on the device, so the same line sent twice is saved once; `day` and `now` are when it was written.
 */
export async function capture(input: { text: string; id: string; kind?: Kind; day?: string; now?: string }): Promise<Captured> {
  const db = await requireOwner()
  const text = String(input.text ?? '').trim().slice(0, 5000)
  const id = /^[0-9a-f-]{36}$/i.test(input.id) ? input.id : crypto.randomUUID()
  if (!text) return { ok: false, said: 'Belum ada yang ditulis.' }
  const { data: accounts, error } = await db.from('accounts').select('id, name').order('name')
  check(error)
  const day = /^\d{4}-\d\d-\d\d$/.test(input.day ?? '') ? input.day! : today()
  const now = /^\d\d:\d\d$/.test(input.now ?? '') ? input.now! : clock()
  const force = input.kind && Object.hasOwn(kindLabel, input.kind) ? input.kind : undefined
  const c = parseCapture(text, { today: day, now, accounts: accounts!.map((a) => a.name), force })
  // saved before: the answer got lost on the way, the line did not
  const once = (e: { code: string; message: string } | null) => check(e?.code === '23505' ? null : e)

  if (c.kind === 'task') {
    once((await db.from('tasks').insert({ id, title: c.title, note: c.rest, due: c.due, at: c.at, repeat: c.repeat, starts: c.repeat && c.due })).error)
  } else if (c.kind === 'expense' || c.kind === 'income') {
    if (!c.amount) return { ok: false, said: 'Jumlahnya belum ada. Contoh: kopi 25rb' }
    const { data: last } = await db.from('transactions').select('account_id').order('created_at', { ascending: false }).limit(1).maybeSingle()
    const account = accounts!.find((a) => a.name === c.account) ?? accounts!.find((a) => a.id === last?.account_id) ?? accounts![0]
    if (!account) return { ok: false, said: 'Belum ada dompet. Buat dulu di Dompet & kategori.' }
    const cat = await guessCategory(db, c.title, c.kind)
    once((await db.from('transactions').insert({ id, date: c.due ?? day, amount: c.amount, account_id: account.id, category_id: cat.id, note: c.title })).error)
    c.account = `${account.name} · ${cat.name}`
  } else {
    once((await db.from('entries').insert({
      id,
      type: c.kind,
      visibility: 'private',
      idea_stage: c.kind === 'idea' ? 'new' : null,
      title_id: c.title,
      // the editor stores HTML: one paragraph per non-empty line, escaped
      body_id: c.rest.split('\n').filter((l) => l.trim()).map((l) => `<p>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`).join(''),
    })).error)
  }
  refresh()
  return { ok: true, said: describe(c, day) }
}

/** Files money the way the owner filed it before: the same words, then a standing rule, else the catch-all. */
async function guessCategory(db: Db, title: string, kind: 'income' | 'expense') {
  const like = title.replace(/[%_\\]/g, '\\$&')
  const [same, rules] = await Promise.all([
    db.from('transactions').select('categories!inner(id, name, kind)').eq('categories.kind', kind).ilike('note', like).order('date', { ascending: false }).limit(1).maybeSingle(),
    db.from('tx_rules').select('pattern, categories!inner(id, name, kind)').eq('categories.kind', kind),
  ])
  type Cat = { id: string; name: string }
  const hit = (same.data ?? matchRule(rules.data ?? [], { merchant: title, what: '' }))?.categories as unknown as Cat | undefined
  if (hit) return hit
  const name = kind === 'income' ? 'Pemasukan lain' : 'Belum dikategorikan'
  return { id: await categoryNamed(db, name, kind), name }
}

// ── To-dos ──────────────────────────────────────────────────────────────

const toTasks = () => redirect('/admin/tasks')

/** Done, or not done after all. A repeating one moves to its next date instead. */
export async function toggleTask(f: FormData) {
  const db = await requireOwner()
  const { data: t, error } = await db.from('tasks').select('due, repeat, starts, done_at').eq('id', s(f, 'id')).maybeSingle()
  check(error)
  if (t?.repeat && t.due) {
    // matched on the date as well, so pressing twice does not skip a turn
    check((await db.from('tasks').update({ due: nextRepeat(t.starts ?? t.due, t.repeat, t.due, today()), reminded_at: null }).eq('id', s(f, 'id')).eq('due', t.due)).error)
  } else if (t) check((await db.from('tasks').update({ done_at: t.done_at ? null : new Date().toISOString() }).eq('id', s(f, 'id'))).error)
  redirect(/^\/admin(\/|\?|$)/.test(s(f, 'to')) ? s(f, 'to') : '/admin/tasks')
}

export async function updateTask(f: FormData) {
  const db = await requireOwner()
  const due = day(f, 'due')
  const repeat = due && ['day', 'week', 'month', 'year'].includes(s(f, 'repeat')) ? s(f, 'repeat') : null
  const at = due && /^\d\d:\d\d/.test(s(f, 'at')) ? s(f, 'at') : null
  const moved = s(f, 'due') !== s(f, 'was_due') || s(f, 'repeat') !== s(f, 'was_repeat') // a new title must not move the day it counts from
  check((await db.from('tasks').update({ title: s(f, 'title').slice(0, 300), note: s(f, 'note').slice(0, 4000), due, at, repeat, ...(moved && { starts: repeat && due }), reminded_at: null }).eq('id', s(f, 'id'))).error)
  toTasks()
}

/** Not today: the same to-do, tomorrow. */
export async function postponeTask(f: FormData) {
  const db = await requireOwner()
  check((await db.from('tasks').update({ due: today(1), reminded_at: null }).eq('id', s(f, 'id'))).error)
  toTasks()
}

export async function deleteTask(f: FormData) {
  const db = await requireOwner()
  check((await db.from('tasks').delete().eq('id', s(f, 'id'))).error)
  toTasks()
}

/** A note or idea that needs doing: the to-do keeps a link back to it. */
export async function taskFromEntry(f: FormData) {
  const db = await requireOwner()
  const { data: e, error } = await db.from('entries').select('id, title_id, title_en').eq('id', s(f, 'id')).single()
  check(error)
  check((await db.from('tasks').insert({ title: (e!.title_id || e!.title_en || 'Tanpa judul').slice(0, 300), entry_id: e!.id })).error)
  toTasks()
}

// ── Notifications ───────────────────────────────────────────────────────

export async function savePush(sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }) {
  const db = await requireOwner()
  const device = deviceName((await headers()).get('user-agent') ?? '')
  check((await db.from('push_subscriptions').upsert({ endpoint: String(sub.endpoint), p256dh: String(sub.keys?.p256dh), auth: String(sub.keys?.auth), device })).error)
  return notify(db, { title: 'Notifikasi aktif', body: `Pengingat akan muncul di ${device}.`, url: '/admin/tasks', tag: 'test' })
}

export async function removePush(f: FormData) {
  const db = await requireOwner()
  check((await db.from('push_subscriptions').delete().eq('endpoint', s(f, 'endpoint'))).error)
  redirect('/admin/devices')
}

// ── Comments ────────────────────────────────────────────────────────────

/** The owner's answer under a visitor's comment; the database marks it as the author's. */
export async function replyComment(f: FormData) {
  const db = await requireOwner()
  const body = s(f, 'body')
  if (!body) return
  const { data: me } = await db.auth.getClaims()
  const entry = s(f, 'entry')
  check((await db.rpc('add_comment', {
    p_entry: entry, p_parent: s(f, 'parent'), p_name: s(f, 'name') || 'Penulis', p_email: String(me?.claims.email ?? ''), p_body: body,
  })).error)
  updateTag(`comments-${entry}`)
  redirect('/admin/comments?replied=1')
}

export async function deleteComment(f: FormData) {
  const db = await requireOwner()
  check((await db.from('comments').delete().eq('id', s(f, 'id'))).error)
  updateTag(`comments-${s(f, 'entry')}`)
  redirect('/admin/comments')
}

// ── Money ───────────────────────────────────────────────────────────────

// Forms can say where to land afterwards (the dashboard's quick forms do); only admin paths are accepted.
const back = (f: FormData) => {
  const to = s(f, 'to')
  redirect(/^\/admin(\/|\?|$)/.test(to) ? to : `/admin/finance${s(f, 'm') ? `?m=${s(f, 'm')}` : ''}`)
}

export async function addTransaction(f: FormData) {
  const db = await requireOwner()
  const amount = Number(s(f, 'amount').replace(/[^\d.]/g, ''))
  if (!(amount > 0)) throw new Error('Jumlah harus lebih dari 0.')
  check(
    (
      await db.from('transactions').insert({
        date: s(f, 'date') || today(),
        amount,
        account_id: s(f, 'account_id'),
        category_id: s(f, 'category_id'),
        note: s(f, 'note'),
      })
    ).error,
  )
  back(f)
}

export async function deleteTransaction(f: FormData) {
  const db = await requireOwner()
  check((await db.from('transactions').delete().eq('id', s(f, 'id'))).error)
  back(f)
}

export async function addAccount(f: FormData) {
  const db = await requireOwner()
  check(
    (await db.from('accounts').insert({ name: s(f, 'name'), kind: s(f, 'kind'), opening_balance: Number(s(f, 'opening_balance')) || 0 }))
      .error,
  )
  back(f)
}

export async function addCategory(f: FormData) {
  const db = await requireOwner()
  check((await db.from('categories').insert({ name: s(f, 'name'), kind: s(f, 'kind') })).error)
  back(f)
}

export async function updateTransaction(f: FormData) {
  const db = await requireOwner()
  check(
    (
      await db.from('transactions').update({
        note: s(f, 'note').slice(0, 300), amount: rupiah(f, 'amount'), date: day(f, 'date') ?? today(),
        account_id: s(f, 'account_id'), category_id: s(f, 'category_id'), reviewed: true,
      }).eq('id', s(f, 'id'))
    ).error,
  )
  back(f)
}

const toWallets = () => redirect('/admin/finance/settings')

export async function updateAccount(f: FormData) {
  const db = await requireOwner()
  const kind = ['cash', 'bank', 'ewallet'].includes(s(f, 'kind')) ? s(f, 'kind') : 'bank'
  // the form gives today's balance; opening = today's balance + (opening − today's balance as the page saw it)
  const balance = Number(s(f, 'balance').replace(/[^\d-]/g, '')) || 0
  const opening_balance = balance + (Number(s(f, 'offset')) || 0)
  check((await db.from('accounts').update({ name: s(f, 'name'), kind, opening_balance }).eq('id', s(f, 'id'))).error)
  toWallets()
}

/** Remove an account or category; its transactions move to `to` first, so no history is lost. */
export async function deleteAccount(f: FormData) {
  const db = await requireOwner()
  const id = s(f, 'id'), to = s(f, 'to')
  if (to && to !== id) check((await db.from('transactions').update({ account_id: to }).eq('account_id', id)).error)
  check((await db.from('accounts').delete().eq('id', id)).error) // still has transactions and no `to`: the FK refuses
  toWallets()
}

export async function updateCategory(f: FormData) {
  const db = await requireOwner()
  check((await db.from('categories').update({ name: s(f, 'name') }).eq('id', s(f, 'id'))).error)
  toWallets()
}

export async function deleteCategory(f: FormData) {
  const db = await requireOwner()
  const id = s(f, 'id'), to = s(f, 'to')
  if (to && to !== id) {
    check((await db.from('transactions').update({ category_id: to }).eq('category_id', id)).error)
    check((await db.from('tx_rules').update({ category_id: to }).eq('category_id', id)).error)
  }
  check((await db.from('categories').delete().eq('id', id)).error)
  toWallets()
}

export async function setBudget(f: FormData) {
  const db = await requireOwner()
  const amount = Number(s(f, 'amount').replace(/[^\d.]/g, '')) || 0
  check(
    (await db.from('budgets').upsert({ month: `${s(f, 'm')}-01`, category_id: s(f, 'category_id'), amount })).error,
  )
  back(f)
}

const rupiah = (f: FormData, k: string) => {
  const n = Number(s(f, k).replace(/[^\d]/g, ''))
  if (!(n > 0)) throw new Error('Jumlah harus lebih dari 0.')
  return n
}
const day = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s(f, k)) ? s(f, k) : null)

export async function addIncome(f: FormData) {
  const db = await requireOwner()
  const d = Math.min(31, Math.max(1, Number(s(f, 'day')) || 25))
  check((await db.from('incomes').insert({ name: s(f, 'name'), amount: rupiah(f, 'amount'), day: d, starts: day(f, 'starts') ?? today(), ends: day(f, 'ends') })).error)
  back(f)
}

export async function updateIncome(f: FormData) {
  const db = await requireOwner()
  const d = Math.min(31, Math.max(1, Number(s(f, 'day')) || 25))
  check((await db.from('incomes').update({ name: s(f, 'name'), amount: rupiah(f, 'amount'), day: d, starts: day(f, 'starts') ?? today(), ends: day(f, 'ends') }).eq('id', s(f, 'id'))).error)
  back(f)
}

export async function deleteIncome(f: FormData) {
  const db = await requireOwner()
  check((await db.from('incomes').delete().eq('id', s(f, 'id'))).error)
  back(f)
}

export async function addGoal(f: FormData) {
  const db = await requireOwner()
  check((await db.from('goals').insert({ name: s(f, 'name'), price: rupiah(f, 'price'), deadline: day(f, 'deadline') })).error)
  back(f)
}

/** The end of the money plan; empty clears it (then it runs to the last planned income). */
export async function setHorizon(f: FormData) {
  const db = await requireOwner()
  check((await db.from('finance_settings').upsert({ id: 1, horizon: day(f, 'horizon') })).error)
  back(f)
}

export async function updateGoal(f: FormData) {
  const db = await requireOwner()
  check((await db.from('goals').update({ name: s(f, 'name'), price: rupiah(f, 'price'), deadline: day(f, 'deadline') }).eq('id', s(f, 'id'))).error)
  back(f)
}

// ── Debts ───────────────────────────────────────────────────────────────

const debtRow = (f: FormData) => ({
  name: s(f, 'name'),
  kind: s(f, 'kind') === 'paylater' ? 'paylater' : 'cicilan',
  monthly: rupiah(f, 'monthly'),
  day: Math.min(31, Math.max(1, Number(s(f, 'day')) || 5)),
  left: Math.max(0, Math.round(Number(s(f, 'left')) || 0)),
  next: day(f, 'next') ?? today(),
})
const toDebts = () => redirect('/admin/finance/debts')

export async function addDebt(f: FormData) {
  const db = await requireOwner()
  check((await db.from('debts').insert(debtRow(f))).error)
  toDebts()
}

export async function updateDebt(f: FormData) {
  const db = await requireOwner()
  check((await db.from('debts').update(debtRow(f)).eq('id', s(f, 'id'))).error)
  toDebts()
}

export async function deleteDebt(f: FormData) {
  const db = await requireOwner()
  check((await db.from('debts').delete().eq('id', s(f, 'id'))).error)
  toDebts()
}

/**
 * One installment paid from the debts page: records the payment as spending under "Cicilan & paylater", then moves the
 * bill on (one fewer left, next due a month later). The bank email of the same payment is matched to it on sync.
 */
export async function payDebt(f: FormData) {
  const db = await requireOwner()
  const { data: d, error } = await db.from('debts').select('name, day, left, next').eq('id', s(f, 'id')).single()
  check(error)
  const category_id = await installmentCategory(db)
  check((await db.from('transactions').insert({ date: day(f, 'date') ?? today(), amount: rupiah(f, 'amount'), account_id: s(f, 'account_id'), category_id, note: `Bayar ${d!.name}`, reviewed: true, debt_id: s(f, 'id') })).error)
  await advanceDebt(db, s(f, 'id'), d!)
  toDebts()
}

/** Marked paid by hand, with no transaction logged (it was paid some other way or logged elsewhere). */
export async function markDebtPaid(f: FormData) {
  const db = await requireOwner()
  const { data: d, error } = await db.from('debts').select('day, left, next').eq('id', s(f, 'id')).single()
  check(error)
  await advanceDebt(db, s(f, 'id'), d!)
  toDebts()
}

/** The whole debt settled at once. */
export async function markDebtDone(f: FormData) {
  const db = await requireOwner()
  check((await db.from('debts').update({ left: 0 }).eq('id', s(f, 'id'))).error)
  toDebts()
}

/** "Is this transaction the bill?" Yes: it becomes the payment and the bill moves on. No: never asked again. */
export async function answerDebtMatch(f: FormData) {
  const db = await requireOwner()
  const tx = s(f, 'tx')
  if (s(f, 'answer') !== 'yes') {
    check((await db.from('transactions').update({ not_debt: true }).eq('id', tx)).error)
  } else {
    await linkPayment(db, tx, s(f, 'debt'))
  }
  redirect(/^\/admin(\/|\?|$)/.test(s(f, 'to')) ? s(f, 'to') : '/admin/finance/debts')
}

export async function deleteGoal(f: FormData) {
  const db = await requireOwner()
  check((await db.from('goals').delete().eq('id', s(f, 'id'))).error)
  back(f)
}

// ── Bank email import ───────────────────────────────────────────────────

/** Name and file one imported transaction; with "always", every later (and waiting) one from that merchant too. */
export async function reviewTx(f: FormData) {
  const db = await requireOwner()
  const note = s(f, 'note').slice(0, 300)
  const category_id = s(f, 'category_id')
  check((await db.from('transactions').update({ note, category_id, reviewed: true }).eq('id', s(f, 'id'))).error)
  const pattern = s(f, 'pattern').toLowerCase()
  if (f.get('always') === 'on' && pattern.length >= 2) {
    check((await db.from('tx_rules').upsert({ pattern, title: note.slice(0, 120), category_id }, { onConflict: 'pattern' })).error)
    // the ones already waiting from the same merchant get the same treatment
    check((await db.from('transactions').update({ note, category_id, reviewed: true }).eq('reviewed', false).ilike('merchant', `%${pattern.replace(/[%_]/g, '')}%`)).error)
  }
  const to = s(f, 'to')
  redirect(/^\/admin(\/|\?|$)/.test(to) ? to : '/admin/finance/review')
}

export async function acceptAllTx() {
  const db = await requireOwner()
  check((await db.from('transactions').update({ reviewed: true }).eq('reviewed', false)).error)
  redirect('/admin/finance/review')
}

export async function deleteRule(f: FormData) {
  const db = await requireOwner()
  check((await db.from('tx_rules').delete().eq('id', s(f, 'id'))).error)
  redirect('/admin/finance/review')
}

export async function syncMailNow(f: FormData) {
  const db = await requireOwner()
  const r = await syncBankMail(db, { force: true })
  const to = /^\/admin(\/|\?|$)/.test(s(f, 'to')) ? s(f, 'to') : '/admin/finance/review' // admin paths only
  redirect(`${to}${to.includes('?') ? '&' : '?'}synced=${'added' in r ? r.added : r.skipped}`)
}

export async function disconnectGoogle() {
  const db = await requireOwner()
  check((await db.from('integrations').delete().eq('provider', 'google')).error)
  redirect('/admin/devices')
}

/** The nightly copy to Google Drive, right now. A failure is kept on the page it returns to. */
export async function backupNow() {
  const db = await requireOwner()
  await backupToDrive(db).catch((e: Error) => console.error('backup:', e.message))
  redirect('/admin/data')
}

// ── Calendar ────────────────────────────────────────────────────────────

export async function addEvent(f: FormData) {
  const db = await requireOwner()
  await createEvent(db, { summary: s(f, 'summary'), date: s(f, 'date'), start: s(f, 'start'), end: s(f, 'end') })
  redirect(s(f, 'from') || '/admin/calendar')
}

export async function changeEvent(f: FormData) {
  const db = await requireOwner()
  const same = ['date', 'start', 'end'].every((k) => s(f, k) === s(f, `was_${k}`))
  await updateEvent(db, s(f, 'id'), { summary: s(f, 'summary'), ...(!same && { date: s(f, 'date'), start: s(f, 'start'), end: s(f, 'end') }) })
  redirect('/admin/calendar')
}

export async function removeEvent(f: FormData) {
  const db = await requireOwner()
  await deleteEvent(db, s(f, 'id'))
  redirect('/admin/calendar')
}

// ── Site ────────────────────────────────────────────────────────────────

export async function saveSite(f: FormData) {
  const db = await requireOwner()
  const url = (k: string) => (/^https?:\/\/\S+$/.test(s(f, k)) ? s(f, k) : '')
  const copy = (l: 'id' | 'en') => ({
    ...Object.fromEntries(copyKeys.map((k) => [k, s(f, `${l}.${k}`)])),
    words: [0, 1, 2, 3].map((i): [string, string] => [s(f, `${l}.word${i}`), s(f, `${l}.wordline${i}`)]),
    steps: s(f, `${l}.steps`).split('\n').map((x) => x.trim()).filter(Boolean),
    about: String(f.get(`${l}.about`) ?? ''),
  })
  const show = f.getAll('show').map(String)
  const live = (() => {
    if (!f.has('live')) return undefined
    try { return cleanLive(JSON.parse(String(f.get('live')))) ?? undefined } catch { return undefined }
  })()
  // settings kept on other pages (the PDF) ride along untouched
  const { data: prev } = await db.from('site').select('data').eq('id', 1).maybeSingle()
  const data: SiteData = {
    ...((prev?.data as SiteData) ?? {}),
    name: s(f, 'name'),
    email: /^\S+@\S+\.\S+$/.test(s(f, 'email')) ? s(f, 'email') : '',
    github: url('github'),
    linkedin: url('linkedin'),
    instagram: url('instagram'),
    whatsapp: url('whatsapp'),
    accent: f.get('accent_default') === 'on' ? '' : s(f, 'accent'),
    hide: sections.map(([id]) => id).filter((id) => !show.includes(id)),
    live: live ?? (prev?.data as SiteData | undefined)?.live,
    id: copy('id'),
    en: copy('en'),
  }
  check((await db.from('site').upsert({ id: 1, data, updated_at: new Date().toISOString() })).error)
  updateTag('content')
  redirect('/admin/site?saved=1')
}

/** The job-application PDF: presets, project stories and CV lines, from /admin/pdf. */
export async function savePdf(f: FormData) {
  const db = await requireOwner()
  let pdf
  try { pdf = cleanPdf(JSON.parse(String(f.get('pdf') ?? '{}'))) } catch { redirect('/admin/pdf?e=1') }
  const { data: prev } = await db.from('site').select('data').eq('id', 1).maybeSingle()
  const data: SiteData = { ...((prev?.data as SiteData) ?? {}), pdf }
  check((await db.from('site').upsert({ id: 1, data, updated_at: new Date().toISOString() })).error)
  updateTag('content')
  redirect('/admin/pdf?saved=1')
}

// ── Messages ────────────────────────────────────────────────────────────

export async function deleteMessage(f: FormData) {
  const db = await requireOwner()
  check((await db.from('messages').delete().eq('id', s(f, 'id'))).error)
  redirect('/admin/messages')
}
