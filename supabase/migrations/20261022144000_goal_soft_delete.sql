alter table public.goals
  add column deleted_at timestamptz;

create index goals_deleted_at_idx on public.goals (user_id, deleted_at);
