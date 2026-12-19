alter table public.projects
  add column currency text not null default 'USD',
  add constraint projects_currency_check check (char_length(trim(currency)) between 1 and 10);

alter table public.tasks
  add column currency text not null default 'USD',
  add constraint tasks_currency_check check (char_length(trim(currency)) between 1 and 10);
