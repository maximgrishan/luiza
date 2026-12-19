alter table public.profile_portfolio
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists is_nda boolean not null default false;
