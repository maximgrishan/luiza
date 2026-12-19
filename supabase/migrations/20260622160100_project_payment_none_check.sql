alter table public.projects drop constraint if exists projects_payment_check;

alter table public.projects
  add constraint projects_payment_check check (
    (
      payment_type = 'hourly'
      and hourly_rate is not null
      and hourly_rate >= 0
      and fixed_amount is null
    )
    or
    (
      payment_type = 'fixed'
      and fixed_amount is not null
      and fixed_amount >= 0
      and hourly_rate is null
    )
    or
    (
      payment_type = 'none'
      and hourly_rate is null
      and fixed_amount is null
    )
  );
