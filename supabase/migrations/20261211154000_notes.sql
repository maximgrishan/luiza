create table public.note_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  color text not null default '#A7F3D0',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint note_tags_name_check check (char_length(trim(name)) > 0),
  constraint note_tags_name_len_check check (char_length(trim(name)) <= 40),
  constraint note_tags_color_check check (color ~ '^#([0-9A-Fa-f]{6})$'),
  constraint note_tags_user_name_key unique (user_id, name)
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text,
  pinned boolean not null default false,
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint notes_title_check check (char_length(trim(title)) > 0)
);

create table public.note_items (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes (id) on delete cascade,
  title text not null,
  done boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint note_items_title_check check (char_length(trim(title)) > 0)
);

create table public.note_tag_links (
  note_id uuid not null references public.notes (id) on delete cascade,
  tag_id uuid not null references public.note_tags (id) on delete cascade,
  primary key (note_id, tag_id)
);

create or replace function private.ensure_note_tag_same_user()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1
    from public.notes n
    join public.note_tags t on t.id = new.tag_id
    where n.id = new.note_id
      and n.user_id = t.user_id
  ) then
    raise exception 'Note tag must belong to the same user';
  end if;

  return new;
end;
$$;

create index notes_user_id_idx on public.notes (user_id, pinned, sort_order);
create index notes_deleted_at_idx on public.notes (user_id, deleted_at);
create index note_items_note_id_idx on public.note_items (note_id, sort_order);
create index note_tags_user_id_idx on public.note_tags (user_id);
create index note_tag_links_tag_id_idx on public.note_tag_links (tag_id);

create trigger set_notes_updated_at
before update on public.notes
for each row
execute function private.set_updated_at();

create trigger set_note_items_updated_at
before update on public.note_items
for each row
execute function private.set_updated_at();

create trigger set_note_tags_updated_at
before update on public.note_tags
for each row
execute function private.set_updated_at();

create trigger ensure_note_tag_same_user
before insert or update on public.note_tag_links
for each row
execute function private.ensure_note_tag_same_user();

alter table public.notes enable row level security;
alter table public.note_items enable row level security;
alter table public.note_tags enable row level security;
alter table public.note_tag_links enable row level security;

create policy "notes_select_own" on public.notes for select to authenticated using (user_id = auth.uid());
create policy "notes_insert_own" on public.notes for insert to authenticated with check (user_id = auth.uid());
create policy "notes_update_own" on public.notes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notes_delete_own" on public.notes for delete to authenticated using (user_id = auth.uid());

create policy "note_tags_select_own" on public.note_tags for select to authenticated using (user_id = auth.uid());
create policy "note_tags_insert_own" on public.note_tags for insert to authenticated with check (user_id = auth.uid());
create policy "note_tags_update_own" on public.note_tags for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "note_tags_delete_own" on public.note_tags for delete to authenticated using (user_id = auth.uid());

create policy "note_items_select_own"
on public.note_items for select to authenticated
using (exists (select 1 from public.notes where id = note_items.note_id and user_id = auth.uid()));

create policy "note_items_insert_own"
on public.note_items for insert to authenticated
with check (exists (select 1 from public.notes where id = note_id and user_id = auth.uid()));

create policy "note_items_update_own"
on public.note_items for update to authenticated
using (exists (select 1 from public.notes where id = note_items.note_id and user_id = auth.uid()))
with check (exists (select 1 from public.notes where id = note_id and user_id = auth.uid()));

create policy "note_items_delete_own"
on public.note_items for delete to authenticated
using (exists (select 1 from public.notes where id = note_items.note_id and user_id = auth.uid()));

create policy "note_tag_links_select_own"
on public.note_tag_links for select to authenticated
using (exists (select 1 from public.notes where id = note_id and user_id = auth.uid()));

create policy "note_tag_links_insert_own"
on public.note_tag_links for insert to authenticated
with check (exists (select 1 from public.notes where id = note_id and user_id = auth.uid()));

create policy "note_tag_links_delete_own"
on public.note_tag_links for delete to authenticated
using (exists (select 1 from public.notes where id = note_id and user_id = auth.uid()));
