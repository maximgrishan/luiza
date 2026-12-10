alter table public.tasks
  alter column start_at drop not null,
  alter column end_at drop not null;

alter table public.tasks
  drop constraint tasks_dates_check;

alter table public.tasks
  add constraint tasks_dates_check
  check (end_at is null or start_at is null or end_at >= start_at);

alter table public.tasks
  add column planned_minutes integer;

alter table public.tasks
  add constraint tasks_planned_minutes_check
  check (planned_minutes is null or (planned_minutes >= 0 and planned_minutes <= 1440));
