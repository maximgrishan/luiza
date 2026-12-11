alter table public.schedule_entries
  drop constraint if exists schedule_entries_planned_minutes_check;

alter table public.schedule_entries
  add constraint schedule_entries_planned_minutes_check
  check (planned_minutes is null or planned_minutes >= 0);

alter table public.tasks
  drop constraint if exists tasks_planned_minutes_check;

alter table public.tasks
  add constraint tasks_planned_minutes_check
  check (planned_minutes is null or planned_minutes >= 0);
