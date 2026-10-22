alter table public.schedule_entries
  add column status text not null default 'not_started';

alter table public.schedule_entries
  add constraint schedule_entries_status_check
  check (status in ('not_started', 'in_progress', 'done'));
