alter table public.task_time_entries
  add column if not exists schedule_time_entry_id uuid references public.schedule_time_entries(id) on delete cascade;

create unique index if not exists task_time_entries_schedule_time_entry_id_idx
  on public.task_time_entries (schedule_time_entry_id)
  where schedule_time_entry_id is not null;
