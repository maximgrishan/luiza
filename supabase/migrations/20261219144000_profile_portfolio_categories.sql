alter table public.profiles
  add column if not exists portfolio_categories jsonb not null default '["Сайт","Интернет-магазин","Лендинг","Дизайн","Веб-приложение","Плагин / Модуль"]'::jsonb;
