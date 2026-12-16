import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { addMonths, groupOf, nextRepeat } from '../src/lib/tasks.ts'

test('a repeating task comes back after today, however late it was done', () => {
  assert.equal(nextRepeat('2026-12-01', 'day', '2026-12-10', '2026-12-17'), '2026-12-18')
  assert.equal(nextRepeat('2026-12-07', 'week', '2026-12-07', '2026-12-17'), '2026-12-21')
  assert.equal(nextRepeat('2026-12-20', 'week', '2026-12-20', '2026-12-17'), '2026-12-27') // done early
  assert.equal(nextRepeat('2026-12-31', 'month', '2027-02-28', '2027-02-28'), '2027-03-31') // back to the 31st
  assert.equal(nextRepeat('2024-02-29', 'year', '2027-02-28', '2027-03-01'), '2028-02-29')
})

test('months clamp to their last day and roll over years', () => {
  assert.equal(addMonths('2026-12-31', 2), '2027-02-28')
  assert.equal(addMonths('2026-12-17', 1), '2027-01-17')
})

test('headings', () => {
  const g = (d) => groupOf(d, '2026-12-17')
  assert.deepEqual([null, '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-24', '2026-12-25'].map(g), ['Tanpa tanggal', 'Terlambat', 'Hari ini', 'Besok', '7 hari ke depan', 'Nanti'])
})

// ── the real schema, in an in-process Postgres ──────────────────────────
const dir = new URL('../supabase/migrations/', import.meta.url)
const db = new PGlite()
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema auth to anon, authenticated;
`)
// the cron files need extensions only Supabase has, and storage (0002) its own schema
for (const f of readdirSync(dir).sort().filter((f) => !/0002|0009|0016/.test(f))) await db.exec(readFileSync(new URL(f, dir), 'utf8'))
await db.exec(`
  insert into app_owner values ('owner@example.com');
  insert into accounts (id, name, opening_balance) values ('00000000-0000-0000-0000-000000000001', 'BCA', 5000.5);
  insert into categories (id, name, kind) values ('00000000-0000-0000-0000-000000000002', 'Makan', 'expense');
  insert into debts (id, name, monthly, "left", next) values ('00000000-0000-0000-0000-000000000003', 'Kredivo HP', 605970, 6, '2027-01-12');
  insert into transactions (amount, account_id, category_id, note, debt_id) values (25000, '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'Kopi 100%', '00000000-0000-0000-0000-000000000003');
  insert into entries (type, visibility, title_id, body_id, tags) values ('note', 'private', 'Buck', '<p>kapasitor <b>C4</b></p>', '{daya,pcb}');
  insert into tasks (title, due, at, repeat, starts) values ('Bayar kos', '2026-12-18', '09:00', 'month', '2026-12-18');
  insert into tasks (title, entry_id) select 'Uji C4', id from entries limit 1;
`)
const as = async (role, email, sql) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claims', '${email ? JSON.stringify({ email }) : ''}', false);`)
  try {
    return (await db.query(sql)).rows
  } finally {
    await db.exec('reset role')
  }
}

test('tasks, devices and snapshots are private', async () => {
  for (const t of ['tasks', 'push_subscriptions', 'snapshots']) {
    await assert.rejects(as('anon', null, `select * from ${t}`), /permission denied/, t)
    assert.equal((await as('authenticated', 'stranger@example.com', `select * from ${t}`)).length, 0, t)
  }
  assert.equal((await as('authenticated', 'owner@example.com', 'select * from tasks')).length, 2)
  // a stranger who is signed in gets an export with nothing private in it
  const [{ d }] = await as('authenticated', 'stranger@example.com', 'select export_data() d')
  assert.deepEqual([d.transactions, d.tasks, d.entries, d.debts], [[], [], [], []])
})

test('one search reaches tasks, notes by their body, money and bills, and takes % literally', async () => {
  const find = async (q) => (await as('authenticated', 'owner@example.com', `select kind, title from search_all('${q}')`)).map((r) => `${r.kind}:${r.title}`).sort()
  assert.deepEqual(await find('c4'), ['entry:Buck', 'task:Uji C4'])
  assert.deepEqual(await find('100%'), ['tx:Kopi 100%'])
  assert.deepEqual(await find('kredivo'), ['debt:Kredivo HP'])
  assert.deepEqual(await find('%'), ['tx:Kopi 100%'])
  await assert.rejects(as('anon', null, "select * from search_all('a')"), /permission denied/)
})

test('a snapshot puts everything back exactly, and an incomplete one changes nothing', async () => {
  const all = async () => (await db.query('select export_data() d')).rows[0].d
  const before = await all()
  await db.query("insert into snapshots (day, data) values ('2026-12-17', $1)", [JSON.stringify(before)])
  await db.exec('delete from transactions; delete from entries; delete from debts; update accounts set opening_balance = 0; delete from tasks')
  assert.notDeepEqual(await all(), before)
  const restore = readFileSync(new URL('../supabase/restore.sql', import.meta.url), 'utf8')
  await db.exec(restore)
  assert.deepEqual(await all(), before)
  await db.exec("update snapshots set data = data - 'tasks'")
  await assert.rejects(db.exec(restore), /tidak lengkap/)
  assert.deepEqual(await all(), before)
})
