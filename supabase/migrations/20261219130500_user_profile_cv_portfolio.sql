alter table public.profiles
  add column if not exists initials text,
  add column if not exists avatar_url text,
  add column if not exists headline text,
  add column if not exists specialization text,
  add column if not exists location text,
  add column if not exists work_format text,
  add column if not exists employment_type text,
  add column if not exists birth_date date,
  add column if not exists phone text,
  add column if not exists contact_email text,
  add column if not exists telegram text,
  add column if not exists preferred_contact text,
  add column if not exists short_bio text,
  add column if not exists about text,
  add column if not exists education_level text,
  add column if not exists skills text[] not null default '{}',
  add column if not exists social_links jsonb not null default '[]'::jsonb,
  add column if not exists education jsonb not null default '[]'::jsonb,
  add column if not exists languages jsonb not null default '[]'::jsonb,
  add column if not exists additional_info jsonb not null default '[]'::jsonb;

create table if not exists public.profile_experiences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  company text not null,
  location text,
  industry text,
  position text not null,
  start_month text not null,
  end_month text,
  is_current boolean not null default false,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint profile_experiences_start_month_check check (start_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  constraint profile_experiences_end_month_check check (end_month is null or end_month ~ '^\d{4}-(0[1-9]|1[0-2])$')
);

create index if not exists profile_experiences_user_id_sort_idx
  on public.profile_experiences (user_id, sort_order, start_month desc);

drop trigger if exists set_profile_experiences_updated_at on public.profile_experiences;
create trigger set_profile_experiences_updated_at
before update on public.profile_experiences
for each row execute function private.set_updated_at();

alter table public.profile_experiences enable row level security;

drop policy if exists "profile_experiences_select_own" on public.profile_experiences;
create policy "profile_experiences_select_own" on public.profile_experiences
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "profile_experiences_insert_own" on public.profile_experiences;
create policy "profile_experiences_insert_own" on public.profile_experiences
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "profile_experiences_update_own" on public.profile_experiences;
create policy "profile_experiences_update_own" on public.profile_experiences
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "profile_experiences_delete_own" on public.profile_experiences;
create policy "profile_experiences_delete_own" on public.profile_experiences
  for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.profile_portfolio (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text,
  image_url text,
  url text,
  tags text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists profile_portfolio_user_id_sort_idx
  on public.profile_portfolio (user_id, sort_order, created_at desc);

drop trigger if exists set_profile_portfolio_updated_at on public.profile_portfolio;
create trigger set_profile_portfolio_updated_at
before update on public.profile_portfolio
for each row execute function private.set_updated_at();

alter table public.profile_portfolio enable row level security;

drop policy if exists "profile_portfolio_select_own" on public.profile_portfolio;
create policy "profile_portfolio_select_own" on public.profile_portfolio
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "profile_portfolio_insert_own" on public.profile_portfolio;
create policy "profile_portfolio_insert_own" on public.profile_portfolio
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "profile_portfolio_update_own" on public.profile_portfolio;
create policy "profile_portfolio_update_own" on public.profile_portfolio
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "profile_portfolio_delete_own" on public.profile_portfolio;
create policy "profile_portfolio_delete_own" on public.profile_portfolio
  for delete to authenticated using (user_id = (select auth.uid()));
