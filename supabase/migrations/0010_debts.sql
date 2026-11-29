-- Online installments and paylater: what is still owed, how much a month, and when it falls due. Owner only.
-- Paying is recorded as a transaction (by hand or from the bank email); a debt only counts what is left.
create table debts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  kind text not null default 'cicilan' check (kind in ('cicilan', 'paylater')),
  monthly numeric(14, 2) not null check (monthly > 0),
  day smallint not null default 5 check (day between 1 and 31),
  "left" smallint not null default 1 check ("left" >= 0),
  next date not null default current_date,
  created_at timestamptz not null default now()
);
alter table debts enable row level security;
create policy "owner all" on debts for all using (is_owner()) with check (is_owner());
grant all on debts to authenticated;
