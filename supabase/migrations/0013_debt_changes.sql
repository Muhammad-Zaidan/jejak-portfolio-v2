-- Every change in what is owed, by day, so a month can say how much debt was added. Written by a trigger: no caller can forget.
create table debt_changes (
  id uuid primary key default gen_random_uuid(),
  date date not null default (now() at time zone 'Asia/Jakarta')::date,
  name text not null,
  amount numeric(14, 2) not null -- positive: debt added; negative: paid or corrected down
);
alter table debt_changes enable row level security;
create policy "owner all" on debt_changes for all using (is_owner()) with check (is_owner());
grant all on debt_changes to authenticated;

create function log_debt_change() returns trigger language plpgsql set search_path = public as $$
declare
  delta numeric := (case when tg_op = 'DELETE' then 0 else new.monthly * new."left" end) - (case when tg_op = 'INSERT' then 0 else old.monthly * old."left" end);
begin
  if delta <> 0 then
    insert into debt_changes (name, amount) values (case when tg_op = 'DELETE' then old.name else new.name end, delta);
  end if;
  return null;
end $$;
create trigger debt_change after insert or update or delete on debts for each row execute function log_debt_change();
