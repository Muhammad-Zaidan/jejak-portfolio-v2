-- To-dos with reminders, phone notifications, one search over everything, and daily snapshots of all data. Owner only.
-- Bills are not copied in here: the task list reads them from debts, so there is one place to keep right.
create table tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 300),
  note text not null default '' check (length(note) <= 4000),
  due date,
  at time,
  repeat text check (repeat in ('day', 'week', 'month', 'year')),
  starts date, -- first due date of a repeating task, so "every 31st" comes back to the 31st after a short month
  done_at timestamptz,
  reminded_at timestamptz,
  entry_id uuid references entries on delete set null,
  created_at timestamptz not null default now(),
  check (due is not null or (at is null and repeat is null))
);
create index tasks_open on tasks (due) where done_at is null;

create table push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) <= 1000),
  p256dh text not null,
  auth text not null,
  device text not null default '' check (length(device) <= 120),
  created_at timestamptz not null default now()
);

-- the last failure of a connection (empty when it works), so a stopped sync is seen instead of silently missing money
alter table integrations add column error text not null default '';

create table snapshots (
  day date primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table tasks enable row level security;
alter table push_subscriptions enable row level security;
alter table snapshots enable row level security;
create policy "owner all" on tasks for all using (is_owner()) with check (is_owner());
create policy "owner all" on push_subscriptions for all using (is_owner()) with check (is_owner());
create policy "owner reads" on snapshots for select using (is_owner());
grant all on tasks, push_subscriptions to authenticated;
grant select on snapshots to authenticated;

-- Everything the owner would miss, as one JSON object. Left out on purpose: sign-in tokens, keys, devices and snapshots.
-- Runs with the caller's rights, so row level security decides what comes back.
create function export_data() returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'accounts', (select coalesce(jsonb_agg(x), '[]') from accounts x),
    'categories', (select coalesce(jsonb_agg(x), '[]') from categories x),
    'debts', (select coalesce(jsonb_agg(x), '[]') from debts x),
    'debt_changes', (select coalesce(jsonb_agg(x), '[]') from debt_changes x),
    'transactions', (select coalesce(jsonb_agg(x), '[]') from transactions x),
    'budgets', (select coalesce(jsonb_agg(x), '[]') from budgets x),
    'incomes', (select coalesce(jsonb_agg(x), '[]') from incomes x),
    'goals', (select coalesce(jsonb_agg(x), '[]') from goals x),
    'finance_settings', (select coalesce(jsonb_agg(x), '[]') from finance_settings x),
    'tx_rules', (select coalesce(jsonb_agg(x), '[]') from tx_rules x),
    'entry_categories', (select coalesce(jsonb_agg(x), '[]') from entry_categories x),
    'entries', (select coalesce(jsonb_agg(x), '[]') from entries x),
    'projects', (select coalesce(jsonb_agg(x), '[]') from projects x),
    'tasks', (select coalesce(jsonb_agg(x), '[]') from tasks x),
    'comments', (select coalesce(jsonb_agg(x), '[]') from comments x),
    'comment_emails', (select coalesce(jsonb_agg(x), '[]') from comment_emails x),
    'messages', (select coalesce(jsonb_agg(x), '[]') from messages x),
    'site', (select coalesce(jsonb_agg(x), '[]') from site x)
  )
$$;

-- One search box for tasks, money, bills, writing and notes. strpos, not like: what is typed is taken literally.
create function search_all(q text) returns table (kind text, id uuid, title text, meta text, day date)
language sql stable set search_path = public as $$
  (select 'task', t.id, t.title, case when t.done_at is null then '' else 'selesai' end, t.due from tasks t
    where strpos(lower(t.title || ' ' || t.note), lower(q)) > 0 order by t.done_at desc nulls first, t.created_at desc limit 5)
  union all
  (select 'entry', e.id, coalesce(nullif(e.title_id, ''), nullif(e.title_en, ''), '(tanpa judul)'), e.type, e.updated_at::date from entries e
    where strpos(lower(concat_ws(' ', e.title_id, e.title_en, array_to_string(e.tags, ' '), regexp_replace(e.body_id || ' ' || e.body_en, '<[^>]+>', ' ', 'g'))), lower(q)) > 0
    order by e.updated_at desc limit 5)
  union all
  (select 'tx', t.id, coalesce(nullif(t.note, ''), t.merchant), t.amount::bigint::text, t.date from transactions t
    where strpos(lower(t.note || ' ' || t.merchant), lower(q)) > 0 order by t.date desc limit 6)
  union all
  (select 'debt', d.id, d.name, d.monthly::bigint::text, d.next from debts d
    where d."left" > 0 and strpos(lower(d.name), lower(q)) > 0 order by d.next limit 5)
$$;
revoke execute on function search_all(text) from public, anon;
grant execute on function search_all(text) to authenticated;
