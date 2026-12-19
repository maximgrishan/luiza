alter table public.schedule_entries
  add column if not exists notes text;
