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

Нужны Node 20+, pnpm 11 и файлы `apps/web/.env`, `apps/api/.env` (шаблоны рядом: `.env.example`).

```bash
pnpm install
pnpm dev
```

По отдельности:

```bash
pnpm dev:web
pnpm dev:api
```

- Web: `http://localhost:5173` (проксирует `/api` на API)
- API: `http://localhost:3001`

## Команды

```bash
pnpm install          # зависимости
pnpm dev              # web + api вместе
pnpm dev:web          # только Vite
pnpm dev:api          # только Express
pnpm check            # TypeScript без сборки
pnpm lint             # eslint / tsc --noEmit
pnpm build            # прод-сборка в dist/ (+ dist/api)
pnpm --filter web preview   # локально посмотреть собранный web
```

Supabase (из корня репо, нужен [CLI](https://supabase.com/docs/guides/cli)):

```bash
npx supabase login
npx supabase link --project-ref tgunkjvwmedbonkiduek
npx supabase db push              # накатить миграции из supabase/migrations
npx supabase migration new имя    # новый файл миграции
npx supabase db diff              # черновик SQL от текущей удалённой схемы
```

## Релиз

1. Если менялась схема — положить SQL в `supabase/migrations` и выполнить `npx supabase db push`.
2. Если новый домен — в `apps/api/.env` выставить `CORS_ORIGIN` на прод-origin веба, ключи не коммитить.
3. Прогнать `pnpm check` и `pnpm build`.
4. Выкатить содержимое `dist/`:
   - статика веба — файлы в `dist/` (кроме папки `api`);
   - API — `dist/api` (`node --disable-wasm-trap-handler index.js` или `pnpm start` внутри этой папки), на хосте нужны `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PORT`, `CORS_ORIGIN`.
5. Веб должен ходить на тот же origin с `/api` (как в dev через прокси) либо API должен быть доступен с правильным CORS.

### CI/CD (GitHub Actions → SSH)

Push в `main` / `master` или ручной запуск workflow **Deploy**. Сборка на GitHub, на сервер уходит только `dist/`. `.env` и `.htaccess` на хосте не трогаются.

В GitHub → Settings → Secrets and variables → Actions добавьте:

- `SSH_HOST` — хост из `ssh user@хост`
- `SSH_USER` — пользователь cPanel (`gmglobal`)
- `SSH_PRIVATE_KEY` — приватный ключ целиком (пара к ключу, который Authorize в cPanel)
- `SSH_PORT` — необязательно, по умолчанию `22`

Пути по умолчанию: `/home/gmglobal/luiza.gmglobal.by` и `.../api`. Другие можно задать Variables `REMOTE_WEB` и `REMOTE_API`.

Локально после `pnpm build`:

```bash
export SSH_HOST=... SSH_USER=gmglobal
./scripts/deploy-ssh.sh
```

Пользователей по-прежнему заводят в Dashboard: `Authentication → Users → Add user`.
