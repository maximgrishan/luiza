alter table public.tasks
  add column payment_status text not null default 'unpaid',
  add constraint tasks_payment_status_check check (payment_status in ('unpaid', 'partial', 'paid'));
