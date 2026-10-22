# Luiza

Личная админ-панель планировщика на `React + Node.js + Supabase`.

## Что внутри

- `apps/web` — React + Vite интерфейс в светлом компактном стиле
- `apps/api` — Node.js API с валидацией и JWT middleware
- `packages/shared` — общие Zod-схемы и типы
- `supabase` — локальная конфигурация и миграции

## Реализовано

- CRUD проектов с типом оплаты, цветом и статусом
- CRUD задач с обязательными датами начала и конца, оплатой, проектом и статусом
- Расписание по неделе и месяцу с группировкой по дням
- Цели и шаги с вложенным CRUD
- Архивные проекты, отменённые задачи и завершённые цели
- Supabase Auth по email/password

## Supabase

Новый проект уже создан и привязан:

- Project name: `luiza`
- Project ref: `tgunkjvwmedbonkiduek`
- Dashboard: `https://supabase.com/dashboard/project/tgunkjvwmedbonkiduek`

Миграции уже отправлены в этот проект через `supabase db push`.

Чтобы войти в приложение, создайте пользователя в Supabase Dashboard:

1. Откройте `Authentication -> Users`
2. Нажмите `Add user`
3. Создайте email/password пользователя

## Запуск

```bash
pnpm install
pnpm dev
```

По отдельности:

```bash
pnpm dev:web
pnpm dev:api
```

- Web: `http://localhost:5173`
- API: `http://localhost:3001`

## Переменные окружения

Рабочие `.env` уже созданы локально.

Шаблоны:

- `apps/web/.env.example`
- `apps/api/.env.example`

## Полезные команды

```bash
pnpm build
pnpm lint
supabase db push
```
