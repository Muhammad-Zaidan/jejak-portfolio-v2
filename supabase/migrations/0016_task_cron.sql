-- Reminders, the morning summary and backups, on the clock. Same key in Vault as the bank mail sync (migration 0009).
-- A reminder only calls the site when a task is actually due, so most runs cost nothing.
select cron.schedule('remind', '*/5 * * * *', $$
  select net.http_get(
    url := 'https://muhammadzaidan.vercel.app/api/remind',
    headers := jsonb_build_object('x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_cron_key')),
    timeout_milliseconds := 30000
  )
  where exists (
    select 1 from public.tasks
    where done_at is null and reminded_at is null and at is not null and (due + at) at time zone 'Asia/Jakarta' <= now()
  ) and exists (select 1 from public.push_subscriptions)
$$);

-- 06:30 in Jakarta
select cron.schedule('digest', '30 23 * * *', $$
  select net.http_get(
    url := 'https://muhammadzaidan.vercel.app/api/remind?digest=1',
    headers := jsonb_build_object('x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_cron_key')),
    timeout_milliseconds := 30000
  )
$$);

-- 01:00 in Jakarta: a full copy inside the database, kept 30 days, for undoing a mistake
select cron.schedule('snapshot', '0 18 * * *', $$
  insert into public.snapshots (day, data) select (now() at time zone 'Asia/Jakarta')::date, public.export_data()
  on conflict (day) do update set data = excluded.data, created_at = now()
$$);
select cron.schedule('snapshot-prune', '10 18 * * *', $$ delete from public.snapshots where day < current_date - 30 $$);

-- 01:30 in Jakarta: the same copy to the owner's Google Drive, for when the database itself is gone
select cron.schedule('backup', '30 18 * * *', $$
  select net.http_get(
    url := 'https://muhammadzaidan.vercel.app/api/backup',
    headers := jsonb_build_object('x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_cron_key')),
    timeout_milliseconds := 60000
  )
$$);

select cron.schedule('cron-log-prune', '20 18 * * *', $$ delete from cron.job_run_details where end_time < now() - interval '14 days' $$);
