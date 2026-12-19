alter table public.goals
  add column sort_order integer not null default 0;

with ordered as (
  select id, row_number() over (partition by user_id order by created_at desc) - 1 as rn
  from public.goals
)
update public.goals g
set sort_order = ordered.rn
from ordered
where g.id = ordered.id;

create index goals_user_sort_order_idx on public.goals (user_id, sort_order);

alter table public.goal_steps
  add column description text;
