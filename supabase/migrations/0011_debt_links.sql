-- A transaction can be the payment of a debt. not_debt remembers "no, this was not a bill" so it is not asked again.
alter table transactions add column debt_id uuid references debts (id) on delete set null;
alter table transactions add column not_debt boolean not null default false;
