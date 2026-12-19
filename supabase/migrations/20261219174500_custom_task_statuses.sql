alter table public.tasks
  alter column status drop default,
  alter column status type text using status::text,
  alter column status set default 'todo';

alter table public.tasks
  drop constraint if exists tasks_status_check;

alter table public.tasks
  add constraint tasks_status_check check (char_length(trim(status)) between 1 and 60);

alter table public.profiles
  add column if not exists task_statuses jsonb not null default '[{"id":"todo","label":"К выполнению","tone":"gray"},{"id":"in_progress","label":"В работе","tone":"yellow"},{"id":"review","label":"На проверке","tone":"blue"},{"id":"done","label":"Готово","tone":"green"}]'::jsonb;
