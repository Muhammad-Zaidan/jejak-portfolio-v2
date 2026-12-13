-- Writing categories become rows the owner can add, rename and remove. 'project' stays: the Projects page reads it.
create table entry_categories (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,40}$'),
  name_id text not null check (length(name_id) between 1 and 60),
  name_en text not null default '',
  sort smallint not null default 0
);
alter table entry_categories enable row level security;
create policy "public reads" on entry_categories for select using (true);
create policy "owner all" on entry_categories for all using (is_owner()) with check (is_owner());
grant select on entry_categories to anon, authenticated;
grant all on entry_categories to authenticated;
insert into entry_categories (slug, name_id, name_en, sort) values
  ('project', 'Proyek', 'Project', 0), ('work', 'Yang saya kerjakan', 'What I build', 1),
  ('learn', 'Yang saya pelajari', 'What I learn', 2), ('thought', 'Pemikiran', 'Thoughts', 3);
alter table entries drop constraint entries_category_check;
alter table entries add constraint entries_category_fkey foreign key (category) references entry_categories (slug) on update cascade on delete set null;
