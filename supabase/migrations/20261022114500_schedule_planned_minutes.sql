alter table public.schedule_entries
  add column planned_minutes integer;

alter table public.schedule_entries
  add constraint schedule_entries_planned_minutes_check
  check (planned_minutes is null or (planned_minutes >= 0 and planned_minutes <= 1440));
