create extension if not exists "pgcrypto";

create schema if not exists private;

create type public.project_payment_type as enum ('hourly', 'fixed');
create type public.project_status as enum ('active', 'paused', 'completed', 'archived');
create type public.task_status as enum ('todo', 'in_progress', 'done', 'cancelled');
create type public.goal_status as enum ('not_started', 'in_progress', 'completed');

create or replace function private.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', null))
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

create or replace function private.ensure_task_project_owner()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1
    from public.projects
    where id = new.project_id
      and user_id = new.user_id
  ) then
    raise exception 'Project must belong to the same user';
  end if;

  return new;
end;
$$;

create or replace function private.ensure_schedule_task_owner()
returns trigger
language plpgsql
as $$
begin
  if new.task_id is null then
    return new;
  end if;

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

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  description text,
  payment_type public.project_payment_type not null,
  hourly_rate numeric(12, 2),
  fixed_amount numeric(12, 2),
  color text not null default '#A7F3D0',
  status public.project_status not null default 'active',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint projects_name_check check (char_length(trim(name)) > 0),
  constraint projects_color_check check (color ~ '^#([0-9A-Fa-f]{6})$'),
  constraint projects_payment_check check (
    (
      payment_type = 'hourly'
      and hourly_rate is not null
      and hourly_rate >= 0
      and fixed_amount is null
    )
    or
    (
      payment_type = 'fixed'
      and fixed_amount is not null
      and fixed_amount >= 0
      and hourly_rate is null
    )
  )
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null,
  description text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  payment_amount numeric(12, 2) not null default 0,
  status public.task_status not null default 'todo',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint tasks_title_check check (char_length(trim(title)) > 0),
  constraint tasks_payment_check check (payment_amount >= 0),
  constraint tasks_dates_check check (end_at >= start_at)
);

create table public.schedule_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  entry_date date not null,
  content text not null,
  task_id uuid references public.tasks (id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint schedule_entries_content_check check (char_length(trim(content)) > 0)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text,
  target_date date,
  status public.goal_status not null default 'not_started',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint goals_title_check check (char_length(trim(title)) > 0)
);

create table public.goal_steps (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null,
  start_at timestamptz,
  end_at timestamptz,
  status public.goal_status not null default 'not_started',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint goal_steps_title_check check (char_length(trim(title)) > 0),
  constraint goal_steps_dates_check check (end_at is null or start_at is null or end_at >= start_at)
);

create index projects_user_id_idx on public.projects (user_id);
create index projects_status_idx on public.projects (status);
create index tasks_user_id_idx on public.tasks (user_id);
create index tasks_project_id_idx on public.tasks (project_id);
create index tasks_status_idx on public.tasks (status);
create index tasks_start_at_idx on public.tasks (start_at);
create index schedule_entries_user_date_idx on public.schedule_entries (user_id, entry_date);
create index schedule_entries_task_id_idx on public.schedule_entries (task_id);
create index goals_user_id_idx on public.goals (user_id);
create index goals_status_idx on public.goals (status);
create index goal_steps_goal_id_idx on public.goal_steps (goal_id);

create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function private.set_updated_at();

create trigger set_projects_updated_at
before update on public.projects
for each row
execute function private.set_updated_at();

create trigger set_tasks_updated_at
before update on public.tasks
for each row
execute function private.set_updated_at();

create trigger set_schedule_entries_updated_at
before update on public.schedule_entries
for each row
execute function private.set_updated_at();

create trigger set_goals_updated_at
before update on public.goals
for each row
execute function private.set_updated_at();

create trigger set_goal_steps_updated_at
before update on public.goal_steps
for each row
execute function private.set_updated_at();

create trigger ensure_task_project_owner
before insert or update on public.tasks
for each row
execute function private.ensure_task_project_owner();

create trigger ensure_schedule_task_owner
before insert or update on public.schedule_entries
for each row
execute function private.ensure_schedule_task_owner();

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function private.handle_new_user();

insert into public.profiles (id, email)
select id, email
from auth.users
on conflict (id) do update
set email = excluded.email;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.schedule_entries enable row level security;
alter table public.goals enable row level security;
alter table public.goal_steps enable row level security;

create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using (id = auth.uid());

create policy "profiles_insert_own"
on public.profiles
for insert
to authenticated
with check (id = auth.uid());

create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "projects_select_own"
on public.projects
for select
to authenticated
using (user_id = auth.uid());

create policy "projects_insert_own"
on public.projects
for insert
to authenticated
with check (user_id = auth.uid());

create policy "projects_update_own"
on public.projects
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "projects_delete_own"
on public.projects
for delete
to authenticated
using (user_id = auth.uid());

create policy "tasks_select_own"
on public.tasks
for select
to authenticated
using (user_id = auth.uid());

create policy "tasks_insert_own"
on public.tasks
for insert
to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.projects
    where id = project_id
      and user_id = auth.uid()
  )
);

create policy "tasks_update_own"
on public.tasks
for update
to authenticated
using (user_id = auth.uid())
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.projects
    where id = project_id
      and user_id = auth.uid()
  )
);

create policy "tasks_delete_own"
on public.tasks
for delete
to authenticated
using (user_id = auth.uid());

create policy "schedule_entries_select_own"
on public.schedule_entries
for select
to authenticated
using (user_id = auth.uid());

create policy "schedule_entries_insert_own"
on public.schedule_entries
for insert
to authenticated
with check (
  user_id = auth.uid()
  and (
    task_id is null
    or exists (
      select 1
      from public.tasks
      where id = task_id
        and user_id = auth.uid()
    )
  )
);

create policy "schedule_entries_update_own"
on public.schedule_entries
for update
to authenticated
using (user_id = auth.uid())
with check (
  user_id = auth.uid()
  and (
    task_id is null
    or exists (
      select 1
      from public.tasks
      where id = task_id
        and user_id = auth.uid()
    )
  )
);

create policy "schedule_entries_delete_own"
on public.schedule_entries
for delete
to authenticated
using (user_id = auth.uid());

create policy "goals_select_own"
on public.goals
for select
to authenticated
using (user_id = auth.uid());

create policy "goals_insert_own"
on public.goals
for insert
to authenticated
with check (user_id = auth.uid());

create policy "goals_update_own"
on public.goals
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "goals_delete_own"
on public.goals
for delete
to authenticated
using (user_id = auth.uid());

create policy "goal_steps_select_own"
on public.goal_steps
for select
to authenticated
using (
  exists (
    select 1
    from public.goals
    where id = goal_steps.goal_id
      and user_id = auth.uid()
  )
);

create policy "goal_steps_insert_own"
on public.goal_steps
for insert
to authenticated
with check (
  exists (
    select 1
    from public.goals
    where id = goal_steps.goal_id
      and user_id = auth.uid()
  )
);

create policy "goal_steps_update_own"
on public.goal_steps
for update
to authenticated
using (
  exists (
    select 1
    from public.goals
    where id = goal_steps.goal_id
      and user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.goals
    where id = goal_steps.goal_id
      and user_id = auth.uid()
  )
);

create policy "goal_steps_delete_own"
on public.goal_steps
for delete
to authenticated
using (
  exists (
    select 1
    from public.goals
    where id = goal_steps.goal_id
      and user_id = auth.uid()
  )
);
