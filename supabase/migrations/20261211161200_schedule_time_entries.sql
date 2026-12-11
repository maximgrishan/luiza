create table public.schedule_time_entries (
  id uuid primary key default gen_random_uuid(),
  schedule_entry_id uuid not null references public.schedule_entries (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  duration_seconds integer not null default 0,
  note text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint schedule_time_entries_duration_check check (duration_seconds >= 0),
  constraint schedule_time_entries_dates_check check (ended_at is null or ended_at >= started_at)
);

create index schedule_time_entries_schedule_entry_id_idx on public.schedule_time_entries (schedule_entry_id);
create index schedule_time_entries_user_id_idx on public.schedule_time_entries (user_id);
create unique index schedule_time_entries_one_running_per_entry_idx
  on public.schedule_time_entries (schedule_entry_id)
  where ended_at is null;

create trigger set_schedule_time_entries_updated_at
before update on public.schedule_time_entries
for each row
execute function private.set_updated_at();

create or replace function private.ensure_time_entry_schedule_owner()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not exists (
    select 1
    from public.schedule_entries
    where id = new.schedule_entry_id
      and user_id = new.user_id
  ) then
    raise exception 'Schedule entry must belong to the same user';
  end if;

  return new;
end;
$$;

create trigger ensure_time_entry_schedule_owner
before insert or update on public.schedule_time_entries
for each row
execute function private.ensure_time_entry_schedule_owner();

alter table public.schedule_time_entries enable row level security;

create policy "schedule_time_entries_select_own"
on public.schedule_time_entries
for select
to authenticated
using (user_id = (select auth.uid()));

create policy "schedule_time_entries_insert_own"
on public.schedule_time_entries
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.schedule_entries
    where id = schedule_entry_id
      and user_id = (select auth.uid())
  )
);

create policy "schedule_time_entries_update_own"
on public.schedule_time_entries
for update
to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.schedule_entries
    where id = schedule_entry_id
      and user_id = (select auth.uid())
  )
);

create policy "schedule_time_entries_delete_own"
on public.schedule_time_entries
for delete
to authenticated
using (user_id = (select auth.uid()));
