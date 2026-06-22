create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function private.ensure_task_project_owner()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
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
set search_path = pg_catalog, public, pg_temp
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

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;

create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using (id = (select auth.uid()));

create policy "profiles_insert_own"
on public.profiles
for insert
to authenticated
with check (id = (select auth.uid()));

create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "projects_select_own" on public.projects;
drop policy if exists "projects_insert_own" on public.projects;
drop policy if exists "projects_update_own" on public.projects;
drop policy if exists "projects_delete_own" on public.projects;

create policy "projects_select_own"
on public.projects
for select
to authenticated
using (user_id = (select auth.uid()));

create policy "projects_insert_own"
on public.projects
for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "projects_update_own"
on public.projects
for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "projects_delete_own"
on public.projects
for delete
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "tasks_select_own" on public.tasks;
drop policy if exists "tasks_insert_own" on public.tasks;
drop policy if exists "tasks_update_own" on public.tasks;
drop policy if exists "tasks_delete_own" on public.tasks;

create policy "tasks_select_own"
on public.tasks
for select
to authenticated
using (user_id = (select auth.uid()));

create policy "tasks_insert_own"
on public.tasks
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.projects
    where id = project_id
      and user_id = (select auth.uid())
  )
);

create policy "tasks_update_own"
on public.tasks
for update
to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.projects
    where id = project_id
      and user_id = (select auth.uid())
  )
);

create policy "tasks_delete_own"
on public.tasks
for delete
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "schedule_entries_select_own" on public.schedule_entries;
drop policy if exists "schedule_entries_insert_own" on public.schedule_entries;
drop policy if exists "schedule_entries_update_own" on public.schedule_entries;
drop policy if exists "schedule_entries_delete_own" on public.schedule_entries;

create policy "schedule_entries_select_own"
on public.schedule_entries
for select
to authenticated
using (user_id = (select auth.uid()));

create policy "schedule_entries_insert_own"
on public.schedule_entries
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and (
    task_id is null
    or exists (
      select 1
      from public.tasks
      where id = task_id
        and user_id = (select auth.uid())
    )
  )
);

create policy "schedule_entries_update_own"
on public.schedule_entries
for update
to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and (
    task_id is null
    or exists (
      select 1
      from public.tasks
      where id = task_id
        and user_id = (select auth.uid())
    )
  )
);

create policy "schedule_entries_delete_own"
on public.schedule_entries
for delete
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "goals_select_own" on public.goals;
drop policy if exists "goals_insert_own" on public.goals;
drop policy if exists "goals_update_own" on public.goals;
drop policy if exists "goals_delete_own" on public.goals;

create policy "goals_select_own"
on public.goals
for select
to authenticated
using (user_id = (select auth.uid()));

create policy "goals_insert_own"
on public.goals
for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "goals_update_own"
on public.goals
for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "goals_delete_own"
on public.goals
for delete
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "goal_steps_select_own" on public.goal_steps;
drop policy if exists "goal_steps_insert_own" on public.goal_steps;
drop policy if exists "goal_steps_update_own" on public.goal_steps;
drop policy if exists "goal_steps_delete_own" on public.goal_steps;

create policy "goal_steps_select_own"
on public.goal_steps
for select
to authenticated
using (
  exists (
    select 1
    from public.goals
    where id = goal_steps.goal_id
      and user_id = (select auth.uid())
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
      and user_id = (select auth.uid())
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
      and user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.goals
    where id = goal_steps.goal_id
      and user_id = (select auth.uid())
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
      and user_id = (select auth.uid())
  )
);
