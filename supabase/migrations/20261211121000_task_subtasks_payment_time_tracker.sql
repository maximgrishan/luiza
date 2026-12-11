alter table public.tasks
  add column parent_task_id uuid references public.tasks (id) on delete cascade,
  add column sort_order integer not null default 0,
  add column payment_type public.project_payment_type not null default 'none',
  add column hourly_rate numeric(12, 2);

update public.tasks
set payment_type = 'fixed'
where payment_amount > 0;

alter table public.tasks
  add constraint tasks_parent_not_self_check check (parent_task_id is null or parent_task_id <> id),
  add constraint tasks_hourly_rate_check check (hourly_rate is null or hourly_rate >= 0);

create index tasks_parent_task_id_idx on public.tasks (parent_task_id);

create or replace function private.ensure_task_parent()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_parent_user_id uuid;
  v_parent_parent_id uuid;
begin
  if new.parent_task_id is null then
    return new;
  end if;

  select user_id, parent_task_id
    into v_parent_user_id, v_parent_parent_id
  from public.tasks
  where id = new.parent_task_id;

  if v_parent_user_id is null or v_parent_user_id <> new.user_id then
    raise exception 'Parent task must belong to the same user';
  end if;

  if v_parent_parent_id is not null then
    raise exception 'Subtasks cannot be nested more than one level';
  end if;

  return new;
end;
$$;

create trigger ensure_task_parent
before insert or update on public.tasks
for each row
execute function private.ensure_task_parent();

create table public.task_time_entries (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  duration_seconds integer not null default 0,
  note text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint task_time_entries_duration_check check (duration_seconds >= 0),
  constraint task_time_entries_dates_check check (ended_at is null or ended_at >= started_at)
);

create index task_time_entries_task_id_idx on public.task_time_entries (task_id);
create index task_time_entries_user_id_idx on public.task_time_entries (user_id);
create unique index task_time_entries_one_running_per_task_idx
  on public.task_time_entries (task_id)
  where ended_at is null;

create trigger set_task_time_entries_updated_at
before update on public.task_time_entries
for each row
execute function private.set_updated_at();

create or replace function private.ensure_time_entry_task_owner()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not exists (
    select 1
    from public.tasks
    where id = new.task_id
      and user_id = new.user_id
  ) then
    raise exception 'Task must belong to the same user';
  end if;

  return new;
end;
$$;

create trigger ensure_time_entry_task_owner
before insert or update on public.task_time_entries
for each row
execute function private.ensure_time_entry_task_owner();

alter table public.task_time_entries enable row level security;

create policy "task_time_entries_select_own"
on public.task_time_entries
for select
to authenticated
using (user_id = (select auth.uid()));

create policy "task_time_entries_insert_own"
on public.task_time_entries
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.tasks
    where id = task_id
      and user_id = (select auth.uid())
  )
);

create policy "task_time_entries_update_own"
on public.task_time_entries
for update
to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.tasks
    where id = task_id
      and user_id = (select auth.uid())
  )
);

create policy "task_time_entries_delete_own"
on public.task_time_entries
for delete
to authenticated
using (user_id = (select auth.uid()));
