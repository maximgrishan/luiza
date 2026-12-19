alter table public.goal_steps
  add column parent_step_id uuid references public.goal_steps (id) on delete cascade;

alter table public.goal_steps
  add constraint goal_steps_parent_not_self_check check (parent_step_id is null or parent_step_id <> id);

create index goal_steps_parent_step_id_idx on public.goal_steps (parent_step_id);

create or replace function private.ensure_goal_step_parent()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_parent_goal_id uuid;
  v_parent_parent_id uuid;
begin
  if new.parent_step_id is null then
    return new;
  end if;

  select goal_id, parent_step_id
    into v_parent_goal_id, v_parent_parent_id
  from public.goal_steps
  where id = new.parent_step_id;

  if v_parent_goal_id is null or v_parent_goal_id <> new.goal_id then
    raise exception 'Parent step must belong to the same goal';
  end if;

  if v_parent_parent_id is not null then
    raise exception 'Substeps cannot be nested more than one level';
  end if;

  return new;
end;
$$;

create trigger ensure_goal_step_parent
before insert or update on public.goal_steps
for each row
execute function private.ensure_goal_step_parent();
