-- Puts one day's snapshot back. Everything recorded since is replaced, so download a copy from Data & cadangan first.
-- Run in Supabase → SQL Editor after changing the date. From a downloaded file instead, first run:
--   insert into snapshots (day, data) values ('2026-12-17', '<isi berkas>') on conflict (day) do update set data = excluded.data;
do $restore$
declare
  snap jsonb := (select data from public.snapshots where day = '2026-12-17');
  tables text[] := array['accounts', 'categories', 'debts', 'debt_changes', 'entry_categories', 'entries', 'projects', 'transactions', 'budgets',
    'incomes', 'goals', 'finance_settings', 'tx_rules', 'tasks', 'comments', 'comment_emails', 'messages', 'site'];
  t text;
begin
  if snap is null then raise exception 'Tidak ada cadangan untuk tanggal itu.'; end if;
  foreach t in array tables loop
    if not snap ? t then raise exception 'Cadangan tidak lengkap: % tidak ada.', t; end if;
  end loop;
  execute 'truncate ' || (select string_agg(format('public.%I', x), ', ') from unnest(tables) x);
  foreach t in array tables loop
    -- putting debts back writes to this log by trigger; the saved log replaces it
    if t = 'debt_changes' then delete from public.debt_changes; end if;
    execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1)', t, t) using snap -> t;
  end loop;
end $restore$;
