-- Bank emails are read on a schedule, not only when the dashboard opens.
-- pg_cron calls /api/mail-sync every 5 hours with a random key kept in Vault. The database only stores the key's
-- hash; a request carrying the matching x-cron-key header counts as the owner (it plays the role of a service key).
create table cron_keys (key_hash text primary key);
alter table cron_keys enable row level security; -- no policies: only is_owner() (security definer) reads it

create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_owner where email = auth.jwt() ->> 'email')
      or exists (
        select 1 from cron_keys
        where key_hash = encode(sha256(convert_to(nullif(current_setting('request.headers', true)::json ->> 'x-cron-key', ''), 'utf8')), 'hex')
      )
$$;

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('mail-sync', '0 */5 * * *', $$
  select net.http_get(
    url := 'https://muhammadzaidan.vercel.app/api/mail-sync',
    headers := jsonb_build_object('x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_cron_key')),
    timeout_milliseconds := 30000
  )
$$);
