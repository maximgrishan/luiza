alter table public.projects
  add column if not exists code text;

alter table public.projects
  drop constraint if exists projects_code_format_check;

alter table public.projects
  add constraint projects_code_format_check
  check (code is null or code ~ '^[A-Za-z0-9_-]{1,12}$');

alter table public.tasks
  add column if not exists task_number integer;

with numbered as (
  select
    id,
    row_number() over (partition by project_id order by created_at asc, id asc) as rn
  from public.tasks
  where task_number is null
)
update public.tasks t
set task_number = numbered.rn
from numbered
where t.id = numbered.id;

alter table public.tasks
  alter column task_number set not null;

create unique index if not exists tasks_project_id_task_number_idx
  on public.tasks (project_id, task_number);

create or replace function public.assign_task_number()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and new.task_number is null then
    perform 1 from public.projects where id = new.project_id for update;
    select coalesce(max(task_number), 0) + 1
      into new.task_number
      from public.tasks
     where project_id = new.project_id;
  elsif tg_op = 'UPDATE' and new.project_id is distinct from old.project_id then
    perform 1 from public.projects where id = new.project_id for update;
    select coalesce(max(task_number), 0) + 1
      into new.task_number
      from public.tasks
     where project_id = new.project_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_tasks_assign_task_number on public.tasks;

create trigger trg_tasks_assign_task_number
before insert or update of project_id on public.tasks
for each row
execute function public.assign_task_number();
