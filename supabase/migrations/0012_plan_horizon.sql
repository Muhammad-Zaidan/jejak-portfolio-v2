-- How far the money plan looks ahead (one row). Goals due later, and income and debts past it, stay out of the plan.
create table finance_settings (
  id smallint primary key default 1 check (id = 1),
  horizon date
);
alter table finance_settings enable row level security;
create policy "owner all" on finance_settings for all using (is_owner()) with check (is_owner());
grant all on finance_settings to authenticated;
