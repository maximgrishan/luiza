alter table public.schedule_entries
  add column if not exists end_date date,
  add column if not exists start_time text,
  add column if not exists end_time text;

alter table public.schedule_entries
  drop constraint if exists schedule_entries_end_date_check;

alter table public.schedule_entries
  add constraint schedule_entries_end_date_check
  check (end_date is null or end_date >= entry_date);

alter table public.schedule_entries
  drop constraint if exists schedule_entries_start_time_check;

alter table public.schedule_entries
  add constraint schedule_entries_start_time_check
  check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

alter table public.schedule_entries
  drop constraint if exists schedule_entries_end_time_check;

alter table public.schedule_entries
  add constraint schedule_entries_end_time_check
  check (end_time is null or end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
