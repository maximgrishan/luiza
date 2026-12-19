import 'dotenv/config'
import crypto from 'node:crypto'
import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import helmet from 'helmet'
import {
  authCredentialsSchema,
  DEFAULT_TASK_STATUSES,
  dateSchema,
  formatTaskCode,
  goalPayloadSchema,
  goalStepPayloadSchema,
  goalStepUpdateSchema,
  goalUpdateSchema,
  noteItemPayloadSchema,
  noteItemUpdateSchema,
  notePayloadSchema,
  noteTagIdsSchema,
  noteTagPayloadSchema,
  noteTagUpdateSchema,
  noteUpdateSchema,
  plainTextFromHtml,
  profileExperiencePayloadSchema,
  profileExperienceUpdateSchema,
  profilePortfolioPayloadSchema,
  profilePortfolioUpdateSchema,
  profileUpdateSchema,
  projectPayloadSchema,
  projectUpdateSchema,
  scheduleEntryPayloadSchema,
  scheduleEntryUpdateSchema,
  scheduleFilterSchema,
  scheduleTimeEntryPayloadSchema,
  scheduleTimeEntryUpdateSchema,
  taskPayloadSchema,
  taskTimeEntryPayloadSchema,
  taskTimeEntryUpdateSchema,
  taskUpdateSchema,
  tasksFilterSchema,
  type AuthCredentials,
  type GoalPayload,
  type GoalStepPayload,
  type GoalStepUpdate,
  type GoalUpdate,
  type NoteItemPayload,
  type NoteItemUpdate,
  type NotePayload,
  type NoteTagPayload,
  type NoteTagUpdate,
  type NoteUpdate,
  type ProfileEducationItem,
  type ProfileExperiencePayload,
  type ProfileExperienceUpdate,
  type ProfileInfoItem,
  type ProfileLanguageItem,
  type ProfilePortfolioPayload,
  type ProfilePortfolioUpdate,
  type ProfileSocialLink,
  type ProfileUpdate,
  type ProjectPayload,
  type ProjectUpdate,
  type ScheduleEntryPayload,
  type ScheduleEntryUpdate,
  type ScheduleTimeEntryPayload,
  type ScheduleTimeEntryUpdate,
  type TaskPayload,
  type TaskStatusConfig,
  type TaskTimeEntryPayload,
  type TaskTimeEntryUpdate,
  type TaskUpdate,
} from '@luiza/shared'
import { createClient } from '@supabase/supabase-js'
import ws from 'ws'
import { z } from 'zod'

const envSchema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3001),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
})

const env = envSchema.parse(process.env)

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
  realtime: {
    transport: ws as never,
  },
})

type AuthedRequest = Request & {
  user: {
    id: string
    email: string | null
  }
}

type DbProject = {
  id: string
  user_id: string
  name: string
  code: string | null
  description: string | null
  payment_type: 'hourly' | 'fixed' | 'none'
  currency: string
  hourly_rate: number | null
  fixed_amount: number | null
  color: string
  status: 'active' | 'paused' | 'completed' | 'archived'
  created_at: string
  updated_at: string
}

type DbTaskTimeSummary = {
  started_at: string
  ended_at: string | null
  duration_seconds: number
}

type DbTask = {
  id: string
  user_id: string
  project_id: string
  parent_task_id: string | null
  task_number: number
  title: string
  description: string | null
  start_at: string | null
  end_at: string | null
  payment_type: 'hourly' | 'fixed' | 'none'
  payment_status: 'unpaid' | 'partial' | 'paid'
  currency: string
  payment_amount: number
  paid_amount: number
  hourly_rate: number | null
  planned_minutes: number | null
  status: 'todo' | 'in_progress' | 'done' | 'cancelled'
  sort_order: number
  created_at: string
  updated_at: string
  task_time_entries?: DbTaskTimeSummary[]
}

type DbTaskTimeEntry = {
  id: string
  task_id: string
  user_id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number
  note: string | null
  created_at: string
  updated_at: string
}

type DbScheduleTimeSummary = {
  started_at: string
  ended_at: string | null
  duration_seconds: number
}

type DbScheduleEntry = {
  id: string
  user_id: string
  entry_date: string
  end_date: string | null
  start_time: string | null
  end_time: string | null
  content: string
  notes: string | null
  task_id: string | null
  status: 'not_started' | 'in_progress' | 'done'
  planned_minutes: number | null
  sort_order: number
  created_at: string
  updated_at: string
  schedule_time_entries?: DbScheduleTimeSummary[]
}

type DbScheduleTimeEntry = {
  id: string
  schedule_entry_id: string
  user_id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number
  note: string | null
  created_at: string
  updated_at: string
}

type DbGoal = {
  id: string
  user_id: string
  title: string
  description: string | null
  target_date: string | null
  status: 'not_started' | 'in_progress' | 'completed'
  sort_order: number
  created_at: string
  updated_at: string
}

type DbGoalStep = {
  id: string
  goal_id: string
  parent_step_id: string | null
  title: string
  description: string | null
  start_at: string | null
  end_at: string | null
  status: 'not_started' | 'in_progress' | 'completed'
  sort_order: number
  created_at: string
  updated_at: string
}

type DbNoteTag = {
  id: string
  user_id: string
  name: string
  color: string
  created_at: string
  updated_at: string
}

type DbNoteItem = {
  id: string
  note_id: string
  title: string
  done: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

type DbNote = {
  id: string
  user_id: string
  title: string
  body: string | null
  pinned: boolean
  sort_order: number
  created_at: string
  updated_at: string
  note_items?: DbNoteItem[]
  note_tag_links?: { note_tags: DbNoteTag | DbNoteTag[] | null }[]
}

const app = express()

app.use(helmet())
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || origin === env.CORS_ORIGIN || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        callback(null, true)
        return
      }

      callback(new Error('Not allowed by CORS'))
    },
    credentials: true,
  }),
)
app.use(express.json())

const projectColumns =
  'id,user_id,name,code,description,payment_type,currency,hourly_rate,fixed_amount,color,status,created_at,updated_at'
const taskColumns =
  'id,user_id,project_id,parent_task_id,task_number,title,description,start_at,end_at,payment_type,payment_status,currency,payment_amount,paid_amount,hourly_rate,planned_minutes,status,sort_order,created_at,updated_at,task_time_entries(started_at,ended_at,duration_seconds)'
const taskTimeEntryColumns =
  'id,task_id,user_id,started_at,ended_at,duration_seconds,note,created_at,updated_at'
const scheduleColumns =
  'id,user_id,entry_date,end_date,start_time,end_time,content,notes,task_id,status,planned_minutes,sort_order,created_at,updated_at,schedule_time_entries(started_at,ended_at,duration_seconds)'
const scheduleTimeEntryColumns =
  'id,schedule_entry_id,user_id,started_at,ended_at,duration_seconds,note,created_at,updated_at'
const goalColumns = 'id,user_id,title,description,target_date,status,sort_order,created_at,updated_at'
const goalStepColumns = 'id,goal_id,parent_step_id,title,description,start_at,end_at,status,sort_order,created_at,updated_at'
const noteTagColumns = 'id,user_id,name,color,created_at,updated_at'
const noteItemColumns = 'id,note_id,title,done,sort_order,created_at,updated_at'
const noteColumns = 'id,user_id,title,body,pinned,sort_order,created_at,updated_at'
const noteDetailSelect = `${noteColumns},note_items(${noteItemColumns}),note_tag_links(note_tags(${noteTagColumns}))`

const mapProject = (row: DbProject) => ({
  id: row.id,
  userId: row.user_id,
  name: row.name,
  code: row.code ?? null,
  description: row.description,
  paymentType: row.payment_type,
  currency: row.currency ?? 'USD',
  hourlyRate: row.hourly_rate != null ? Number(row.hourly_rate) : null,
  fixedAmount: row.fixed_amount != null ? Number(row.fixed_amount) : null,
  color: row.color,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapTask = (row: DbTask) => {
  let trackedSeconds = 0
  let timerStartedAt: string | null = null
  for (const entry of row.task_time_entries ?? []) {
    if (entry.ended_at === null) {
      timerStartedAt = entry.started_at
    } else {
      trackedSeconds += entry.duration_seconds
    }
  }

  return {
    id: row.id,
    userId: row.user_id,
    projectId: row.project_id,
    parentTaskId: row.parent_task_id,
    taskNumber: row.task_number,
    title: row.title,
    description: row.description,
    startAt: row.start_at,
    endAt: row.end_at,
    paymentType: row.payment_type,
    paymentStatus: row.payment_status ?? 'unpaid',
    currency: row.currency ?? 'USD',
    paymentAmount: Number(row.payment_amount ?? 0),
    paidAmount: Number(row.paid_amount ?? 0),
    hourlyRate: row.hourly_rate != null ? Number(row.hourly_rate) : null,
    plannedMinutes: row.planned_minutes,
    trackedSeconds,
    timerStartedAt,
    status: row.status,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

const mapTaskTimeEntry = (row: DbTaskTimeEntry) => ({
  id: row.id,
  taskId: row.task_id,
  userId: row.user_id,
  startedAt: row.started_at,
  endedAt: row.ended_at,
  durationSeconds: row.duration_seconds,
  note: row.note,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapScheduleEntry = (row: DbScheduleEntry) => {
  let trackedSeconds = 0
  let timerStartedAt: string | null = null
  for (const entry of row.schedule_time_entries ?? []) {
    if (entry.ended_at === null) {
      timerStartedAt = entry.started_at
    } else {
      trackedSeconds += entry.duration_seconds
    }
  }

  return {
    id: row.id,
    userId: row.user_id,
    entryDate: row.entry_date,
    endDate: row.end_date ?? null,
    startTime: row.start_time ?? null,
    endTime: row.end_time ?? null,
    content: row.content,
    notes: row.notes ?? null,
    taskId: row.task_id,
    status: row.status,
    plannedMinutes: row.planned_minutes,
    trackedSeconds,
    timerStartedAt,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

const mapScheduleTimeEntry = (row: DbScheduleTimeEntry) => ({
  id: row.id,
  scheduleEntryId: row.schedule_entry_id,
  userId: row.user_id,
  startedAt: row.started_at,
  endedAt: row.ended_at,
  durationSeconds: row.duration_seconds,
  note: row.note,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapGoal = (row: DbGoal) => ({
  id: row.id,
  userId: row.user_id,
  title: row.title,
  description: row.description,
  targetDate: row.target_date,
  status: row.status,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapGoalStep = (row: DbGoalStep) => ({
  id: row.id,
  goalId: row.goal_id,
  parentStepId: row.parent_step_id,
  title: row.title,
  description: row.description,
  startAt: row.start_at,
  endAt: row.end_at,
  status: row.status,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapNoteTag = (row: DbNoteTag) => ({
  id: row.id,
  userId: row.user_id,
  name: row.name,
  color: row.color,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapNoteItem = (row: DbNoteItem) => ({
  id: row.id,
  noteId: row.note_id,
  title: row.title,
  done: row.done,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapNote = (row: DbNote) => ({
  id: row.id,
  userId: row.user_id,
  title: row.title,
  body: row.body,
  pinned: row.pinned,
  sortOrder: row.sort_order,
  items: (row.note_items ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
    .map(mapNoteItem),
  tags: (row.note_tag_links ?? [])
    .map((link) => (Array.isArray(link.note_tags) ? link.note_tags[0] : link.note_tags))
    .filter((tag): tag is DbNoteTag => Boolean(tag))
    .map(mapNoteTag),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const parseBody = <T,>(schema: z.ZodType<T>, input: unknown) => schema.parse(input)
const parseQuery = <T,>(schema: z.ZodType<T>, input: unknown) => schema.parse(input)
const routeParam = (value: string | string[] | undefined) => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''))

const asyncHandler =
  (handler: (request: Request, response: Response, next: NextFunction) => Promise<void>) =>
  (request: Request, response: Response, next: NextFunction) => {
    void handler(request, response, next).catch(next)
  }

type CachedUser = {
  user: AuthedRequest['user']
  expiresAt: number
}

const AUTH_CACHE_TTL_MS = 60_000
const AUTH_CACHE_MAX_SIZE = 200
const authTokenCache = new Map<string, CachedUser>()
const authInFlight = new Map<string, Promise<AuthedRequest['user'] | null>>()

const getJwtExpiryMs = (token: string): number | null => {
  try {
    const parts = token.split('.')
    if (parts.length < 2) return null
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { exp?: unknown }
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

const resolveUserFromToken = async (token: string): Promise<AuthedRequest['user'] | null> => {
  const now = Date.now()
  const cached = authTokenCache.get(token)
  if (cached && cached.expiresAt > now) {
    return cached.user
  }
  if (cached) {
    authTokenCache.delete(token)
  }

  const pending = authInFlight.get(token)
  if (pending) {
    return pending
  }

  const promise = (async () => {
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data.user) {
      return null
    }

    const user: AuthedRequest['user'] = {
      id: data.user.id,
      email: data.user.email ?? null,
    }

    const jwtExp = getJwtExpiryMs(token)
    const expiresAt = jwtExp ? Math.min(Date.now() + AUTH_CACHE_TTL_MS, jwtExp - 5_000) : Date.now() + AUTH_CACHE_TTL_MS

    if (expiresAt > Date.now()) {
      if (authTokenCache.size >= AUTH_CACHE_MAX_SIZE) {
        const oldestKey = authTokenCache.keys().next().value
        if (oldestKey) authTokenCache.delete(oldestKey)
      }
      authTokenCache.set(token, { user, expiresAt })
    }

    return user
  })().finally(() => {
    authInFlight.delete(token)
  })

  authInFlight.set(token, promise)
  return promise
}

const authMiddleware = asyncHandler(async (request, response, next) => {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '').trim()

  if (!token) {
    response.status(401).json({ error: 'Требуется авторизация' })
    return
  }

  const user = await resolveUserFromToken(token)

  if (!user) {
    response.status(401).json({ error: 'Недействительная сессия. Войдите снова' })
    return
  }

  ;(request as AuthedRequest).user = user

  next()
})

const requireProject = async (userId: string, projectId: string) => {
  const { data, error } = await supabase
    .from('projects')
    .select(projectColumns)
    .eq('id', projectId)
    .eq('user_id', userId)
    .maybeSingle<DbProject>()

  if (error) {
    throw error
  }

  if (!data) {
    throw new ResponseError(404, 'Проект не найден')
  }

  return data
}

const requireTask = async (userId: string, taskId: string) => {
  const { data, error } = await supabase
    .from('tasks')
    .select(taskColumns)
    .eq('id', taskId)
    .eq('user_id', userId)
    .maybeSingle<DbTask>()

  if (error) {
    throw error
  }

  if (!data) {
    throw new ResponseError(404, 'Задача не найдена')
  }

  return data
}

const requireScheduleEntry = async (userId: string, entryId: string) => {
  const { data, error } = await supabase
    .from('schedule_entries')
    .select(scheduleColumns)
    .eq('id', entryId)
    .eq('user_id', userId)
    .maybeSingle<DbScheduleEntry>()

  if (error) {
    throw error
  }

  if (!data) {
    throw new ResponseError(404, 'Запись расписания не найдена')
  }

  return data
}

const stopRunningTaskTimers = async (userId: string, now: Date, exceptTaskId?: string) => {
  const nowIso = now.toISOString()
  const { data: runningRows, error: runningError } = await supabase
    .from('task_time_entries')
    .select(taskTimeEntryColumns)
    .eq('user_id', userId)
    .is('ended_at', null)

  if (runningError) throw runningError

  const stoppedEntries: ReturnType<typeof mapTaskTimeEntry>[] = []
  for (const running of (runningRows as DbTaskTimeEntry[] | null) ?? []) {
    if (exceptTaskId && running.task_id === exceptTaskId) continue
    const elapsed = Math.max(1, Math.round((now.getTime() - Date.parse(running.started_at)) / 1000))
    const { data: stopped, error: stopError } = await supabase
      .from('task_time_entries')
      .update({ ended_at: nowIso, duration_seconds: elapsed })
      .eq('id', running.id)
      .eq('user_id', userId)
      .select(taskTimeEntryColumns)
      .maybeSingle<DbTaskTimeEntry>()
    if (stopError) throw stopError
    if (stopped) stoppedEntries.push(mapTaskTimeEntry(stopped))
  }
  return stoppedEntries
}

const syncScheduleTimeEntryToTask = async (userId: string, timeEntry: DbScheduleTimeEntry) => {
  if (!timeEntry.ended_at || timeEntry.duration_seconds <= 0) return

  const { data: scheduleRow, error: scheduleError } = await supabase
    .from('schedule_entries')
    .select('task_id,content')
    .eq('id', timeEntry.schedule_entry_id)
    .eq('user_id', userId)
    .maybeSingle<{ task_id: string | null; content: string }>()

  if (scheduleError || !scheduleRow?.task_id) return

  const cleanTitle = plainTextFromHtml(scheduleRow.content) || scheduleRow.content
  const noteText = timeEntry.note?.trim() || (cleanTitle ? `Из расписания: ${cleanTitle}` : 'Из расписания')

  await supabase.from('task_time_entries').insert({
    task_id: scheduleRow.task_id,
    user_id: userId,
    started_at: timeEntry.started_at,
    ended_at: timeEntry.ended_at,
    duration_seconds: timeEntry.duration_seconds,
    note: noteText.slice(0, 240),
    schedule_time_entry_id: timeEntry.id,
  })
}

const stopRunningScheduleTimers = async (userId: string, now: Date, exceptEntryId?: string) => {
  const nowIso = now.toISOString()
  const { data: runningRows, error: runningError } = await supabase
    .from('schedule_time_entries')
    .select(scheduleTimeEntryColumns)
    .eq('user_id', userId)
    .is('ended_at', null)

  if (runningError) throw runningError

  const stoppedEntries: ReturnType<typeof mapScheduleTimeEntry>[] = []
  for (const running of (runningRows as DbScheduleTimeEntry[] | null) ?? []) {
    if (exceptEntryId && running.schedule_entry_id === exceptEntryId) continue
    const elapsed = Math.max(1, Math.round((now.getTime() - Date.parse(running.started_at)) / 1000))
    const { data: stopped, error: stopError } = await supabase
      .from('schedule_time_entries')
      .update({ ended_at: nowIso, duration_seconds: elapsed })
      .eq('id', running.id)
      .eq('user_id', userId)
      .select(scheduleTimeEntryColumns)
      .maybeSingle<DbScheduleTimeEntry>()
    if (stopError) throw stopError
    if (stopped) {
      await syncScheduleTimeEntryToTask(userId, stopped)
      stoppedEntries.push(mapScheduleTimeEntry(stopped))
    }
  }
  return stoppedEntries
}

const requireGoal = async (userId: string, goalId: string) => {
  const { data, error } = await supabase
    .from('goals')
    .select(goalColumns)
    .eq('id', goalId)
    .eq('user_id', userId)
    .maybeSingle<DbGoal>()

  if (error) {
    throw error
  }

  if (!data) {
    throw new ResponseError(404, 'Цель не найдена')
  }

  return data
}

const requireGoalStep = async (goalId: string, stepId: string) => {
  const { data, error } = await supabase
    .from('goal_steps')
    .select(goalStepColumns)
    .eq('id', stepId)
    .eq('goal_id', goalId)
    .maybeSingle<DbGoalStep>()

  if (error) {
    throw error
  }

  if (!data) {
    throw new ResponseError(404, 'Шаг цели не найден')
  }

  return data
}

class ResponseError extends Error {
  statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

const ensureTaskBelongsToUser = async (userId: string, taskId: string | null | undefined) => {
  if (!taskId) {
    return
  }

  await requireTask(userId, taskId)
}

const getNextScheduleSortOrder = async (userId: string, entryDate: string) => {
  const { data, error } = await supabase
    .from('schedule_entries')
    .select('sort_order')
    .eq('user_id', userId)
    .eq('entry_date', entryDate)
    .order('sort_order', { ascending: false })
    .limit(1)

  if (error) {
    throw error
  }

  return ((data?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1
}

const getNextGoalSortOrder = async (userId: string) => {
  const { data, error } = await supabase
    .from('goals')
    .select('sort_order')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: false })
    .limit(1)

  if (error) {
    throw error
  }

  return ((data?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1
}

const getNextNoteSortOrder = async (userId: string) => {
  const { data, error } = await supabase
    .from('notes')
    .select('sort_order')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: false })
    .limit(1)

  if (error) {
    throw error
  }

  return ((data?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1
}

const getNextNoteItemSortOrder = async (noteId: string) => {
  const { data, error } = await supabase
    .from('note_items')
    .select('sort_order')
    .eq('note_id', noteId)
    .order('sort_order', { ascending: false })
    .limit(1)

  if (error) {
    throw error
  }

  return ((data?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1
}

const loadNote = async (userId: string, noteId: string) => {
  const { data, error } = await supabase
    .from('notes')
    .select(noteDetailSelect)
    .eq('id', noteId)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    throw error
  }

  if (!data) {
    throw new ResponseError(404, 'Заметка не найдена')
  }

  return data as unknown as DbNote
}

const replaceNoteTags = async (userId: string, noteId: string, tagIds: string[]) => {
  const uniqueIds = [...new Set(tagIds)]
  if (uniqueIds.length > 0) {
    const { data, error } = await supabase.from('note_tags').select('id').eq('user_id', userId).in('id', uniqueIds)
    if (error) throw error
    if ((data ?? []).length !== uniqueIds.length) {
      throw new ResponseError(400, 'Тег не найден')
    }
  }

  const { error: deleteError } = await supabase.from('note_tag_links').delete().eq('note_id', noteId)
  if (deleteError) throw deleteError

  if (uniqueIds.length === 0) return

  const { error: insertError } = await supabase.from('note_tag_links').insert(uniqueIds.map((tagId) => ({ note_id: noteId, tag_id: tagId })))
  if (insertError) throw insertError
}

const getNextGoalStepSortOrder = async (goalId: string, parentStepId: string | null) => {
  let query = supabase
    .from('goal_steps')
    .select('sort_order')
    .eq('goal_id', goalId)

  query = parentStepId ? query.eq('parent_step_id', parentStepId) : query.is('parent_step_id', null)

  const { data, error } = await query.order('sort_order', { ascending: false }).limit(1)

  if (error) {
    throw error
  }

  return ((data?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1
}

const localizeAuthError = (message?: string, fallback = 'Не удалось войти') => {
  if (!message) return fallback
  const normalized = message.toLowerCase()
  if (normalized.includes('invalid login credentials') || normalized.includes('invalid credentials')) {
    return 'Неверный email или пароль'
  }
  if (normalized.includes('email not confirmed')) {
    return 'Email не подтверждён'
  }
  if (normalized.includes('too many requests') || normalized.includes('rate limit')) {
    return 'Слишком много попыток. Попробуйте позже'
  }
  if (normalized.includes('user not found')) {
    return 'Пользователь не найден'
  }
  if (normalized.includes('invalid refresh token') || normalized.includes('refresh token not found')) {
    return 'Сессия истекла. Войдите снова'
  }
  return fallback
}

app.get('/api/health', (_request, response) => {
  response.json({ ok: true })
})

const createAuthClient = () =>
  createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    realtime: {
      transport: ws as never,
    },
  })

app.post(
  '/api/auth/sign-in',
  asyncHandler(async (request, response) => {
    const credentials = parseBody<AuthCredentials>(authCredentialsSchema, request.body)
    const { data, error } = await createAuthClient().auth.signInWithPassword(credentials)

    if (error || !data.session || !data.user) {
      response.status(401).json({ error: localizeAuthError(error?.message, 'Не удалось войти') })
      return
    }

    response.json({
      session: data.session,
      user: {
        id: data.user.id,
        email: data.user.email ?? '',
      },
    })
  }),
)

app.post(
  '/api/auth/refresh',
  asyncHandler(async (request, response) => {
    const { refresh_token } = parseBody(z.object({ refresh_token: z.string().min(1) }), request.body)
    const { data, error } = await createAuthClient().auth.refreshSession({ refresh_token })

    if (error || !data.session || !data.user) {
      response.status(401).json({ error: localizeAuthError(error?.message, 'Не удалось обновить сессию') })
      return
    }

    response.json({
      session: data.session,
      user: {
        id: data.user.id,
        email: data.user.email ?? '',
      },
    })
  }),
)

app.use('/api', authMiddleware)

app.get(
  '/api/me',
  asyncHandler(async (request, response) => {
    const authedRequest = request as AuthedRequest
    response.json({ user: authedRequest.user })
  }),
)

app.get(
  '/api/timer/active',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id

    const [taskRunningRes, scheduleRunningRes] = await Promise.all([
      supabase
        .from('task_time_entries')
        .select('task_id,started_at')
        .eq('user_id', userId)
        .is('ended_at', null)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle<{ task_id: string; started_at: string }>(),
      supabase
        .from('schedule_time_entries')
        .select('schedule_entry_id,started_at')
        .eq('user_id', userId)
        .is('ended_at', null)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle<{ schedule_entry_id: string; started_at: string }>(),
    ])

    if (taskRunningRes.error) throw taskRunningRes.error
    if (scheduleRunningRes.error) throw scheduleRunningRes.error

    if (taskRunningRes.data) {
      const { data: taskRow, error: taskErr } = await supabase
        .from('tasks')
        .select('id,title,task_number,project_id,task_time_entries(started_at,ended_at,duration_seconds)')
        .eq('id', taskRunningRes.data.task_id)
        .eq('user_id', userId)
        .maybeSingle<{
          id: string
          title: string
          task_number: number
          project_id: string
          task_time_entries?: DbTaskTimeSummary[]
        }>()
      if (taskErr) throw taskErr
      if (taskRow) {
        const { data: projectRow } = await supabase
          .from('projects')
          .select('code')
          .eq('id', taskRow.project_id)
          .eq('user_id', userId)
          .maybeSingle<{ code: string | null }>()
        let trackedSeconds = 0
        for (const entry of taskRow.task_time_entries ?? []) {
          if (entry.ended_at !== null) trackedSeconds += entry.duration_seconds
        }
        response.json({
          active: {
            kind: 'task' as const,
            id: taskRow.id,
            title: taskRow.title,
            code: formatTaskCode({ taskNumber: taskRow.task_number }, projectRow),
            timerStartedAt: taskRunningRes.data.started_at,
            trackedSeconds,
          },
        })
        return
      }
    }

    if (scheduleRunningRes.data) {
      const { data: entryRow, error: entryErr } = await supabase
        .from('schedule_entries')
        .select('id,content,entry_date,schedule_time_entries(started_at,ended_at,duration_seconds)')
        .eq('id', scheduleRunningRes.data.schedule_entry_id)
        .eq('user_id', userId)
        .maybeSingle<{
          id: string
          content: string
          entry_date: string
          schedule_time_entries?: DbScheduleTimeSummary[]
        }>()
      if (entryErr) throw entryErr
      if (entryRow) {
        let trackedSeconds = 0
        for (const entry of entryRow.schedule_time_entries ?? []) {
          if (entry.ended_at !== null) trackedSeconds += entry.duration_seconds
        }
        response.json({
          active: {
            kind: 'schedule' as const,
            id: entryRow.id,
            title: plainTextFromHtml(entryRow.content) || 'Запись расписания',
            entryDate: entryRow.entry_date,
            timerStartedAt: scheduleRunningRes.data.started_at,
            trackedSeconds,
          },
        })
        return
      }
    }

    response.json({ active: null })
  }),
)

const imageMimeExt: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
}

app.post(
  '/api/uploads/image',
  express.raw({ type: Object.keys(imageMimeExt), limit: '10mb' }),
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const rawContentType = (request.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
    const ext = imageMimeExt[rawContentType]
    if (!ext) {
      throw new ResponseError(400, 'Неподдерживаемый формат изображения')
    }
    const contentType = rawContentType === 'image/jpg' ? 'image/jpeg' : rawContentType
    const body = request.body as Buffer
    if (!Buffer.isBuffer(body) || body.length === 0) {
      throw new ResponseError(400, 'Пустой файл изображения')
    }

    const storagePath = `${userId}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from('editor-images').upload(storagePath, body, {
      contentType,
      upsert: false,
    })

    if (error) {
      throw error
    }

    const { data } = supabase.storage.from('editor-images').getPublicUrl(storagePath)
    response.status(201).json({ url: data.publicUrl })
  }),
)

app.get(
  '/api/projects',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const archived = request.query.archived === 'true'

    let query = supabase.from('projects').select(projectColumns).eq('user_id', userId)

    query = archived ? query.eq('status', 'archived') : query.neq('status', 'archived')

    const { data, error } = await query.order('created_at', { ascending: false })

    if (error) {
      throw error
    }

    response.json({ items: (data as DbProject[]).map(mapProject) })
  }),
)

app.post(
  '/api/projects',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const payload = parseBody<ProjectPayload>(projectPayloadSchema, request.body)

    const { data, error } = await supabase
      .from('projects')
      .insert({
        user_id: userId,
        name: payload.name,
        code: payload.code ?? null,
        description: payload.description ?? null,
        payment_type: payload.paymentType,
        currency: payload.currency,
        hourly_rate: payload.paymentType === 'hourly' ? (payload.hourlyRate ?? null) : null,
        fixed_amount: payload.paymentType === 'fixed' ? (payload.fixedAmount ?? null) : null,
        color: payload.color,
        status: payload.status,
      })
      .select(projectColumns)
      .single<DbProject>()

    if (error) {
      throw error
    }

    response.status(201).json({ item: mapProject(data) })
  }),
)

app.get(
  '/api/projects/:id',
  asyncHandler(async (request, response) => {
    const projectId = routeParam(request.params.id)
    const item = await requireProject((request as AuthedRequest).user.id, projectId)
    response.json({ item: mapProject(item) })
  }),
)

app.patch(
  '/api/projects/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const projectId = routeParam(request.params.id)
    const payload = parseBody<ProjectUpdate>(projectUpdateSchema, request.body)

    const update: Record<string, unknown> = {}

    if (payload.name !== undefined) update.name = payload.name
    if (payload.code !== undefined) update.code = payload.code ?? null
    if (payload.description !== undefined) update.description = payload.description ?? null
    if (payload.paymentType !== undefined) update.payment_type = payload.paymentType
    if (payload.currency !== undefined) update.currency = payload.currency
    if (payload.hourlyRate !== undefined) update.hourly_rate = payload.hourlyRate
    if (payload.fixedAmount !== undefined) update.fixed_amount = payload.fixedAmount
    if (payload.color !== undefined) update.color = payload.color
    if (payload.status !== undefined) update.status = payload.status
    if (payload.paymentType === 'hourly') update.fixed_amount = null
    if (payload.paymentType === 'fixed') update.hourly_rate = null
    if (payload.paymentType === 'none') {
      update.hourly_rate = null
      update.fixed_amount = null
    }

    const { data, error } = await supabase
      .from('projects')
      .update(update)
      .eq('id', projectId)
      .eq('user_id', userId)
      .select(projectColumns)
      .maybeSingle<DbProject>()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Проект не найден')
    }

    response.json({ item: mapProject(data) })
  }),
)

app.delete(
  '/api/projects/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const projectId = routeParam(request.params.id)

    const { data, error } = await supabase
      .from('projects')
      .delete()
      .eq('id', projectId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Проект не найден')
    }

    response.status(204).send()
  }),
)

app.get(
  '/api/tasks',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const filters = parseQuery(tasksFilterSchema, request.query)

    let query = supabase.from('tasks').select(taskColumns).eq('user_id', userId)

    if (filters.projectId) query = query.eq('project_id', filters.projectId)
    if (filters.status) query = query.eq('status', filters.status)
    if (filters.from) query = query.gte('start_at', filters.from)
    if (filters.to) query = query.lte('end_at', filters.to)

    const { data, error } = await query
      .order('sort_order', { ascending: true })
      .order('start_at', { ascending: true })
      .order('created_at', { ascending: true })

    if (error) {
      throw error
    }

    const items = (data as DbTask[]).filter((item) => (filters.archived ? true : item.status !== 'cancelled')).map(mapTask)
    response.json({ items })
  }),
)

const getNextTaskSortOrder = async (userId: string, parentTaskId: string | null) => {
  let query = supabase.from('tasks').select('sort_order').eq('user_id', userId)
  query = parentTaskId ? query.eq('parent_task_id', parentTaskId) : query.is('parent_task_id', null)
  const { data, error } = await query.order('sort_order', { ascending: false }).limit(1)
  if (error) throw error
  return ((data?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1
}

app.post(
  '/api/tasks',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const payload = parseBody<TaskPayload>(taskPayloadSchema, request.body)
    const parentTaskId = payload.parentTaskId ?? null

    await requireProject(userId, payload.projectId)
    if (parentTaskId) {
      const parentTask = await requireTask(userId, parentTaskId)
      if (parentTask.parent_task_id !== null) {
        throw new ResponseError(400, 'Подзадачи нельзя вкладывать глубже одного уровня')
      }
    }

    const sortOrder = payload.sortOrder ?? (await getNextTaskSortOrder(userId, parentTaskId))

    const { data, error } = await supabase
      .from('tasks')
      .insert({
        user_id: userId,
        project_id: payload.projectId,
        parent_task_id: parentTaskId,
        title: payload.title,
        description: payload.description ?? null,
        start_at: payload.startAt,
        end_at: payload.endAt,
        payment_type: payload.paymentType,
        payment_status: payload.paymentType === 'none' ? 'unpaid' : payload.paymentStatus,
        currency: payload.currency,
        payment_amount: payload.paymentType === 'fixed' ? payload.paymentAmount : 0,
        paid_amount:
          payload.paymentType !== 'none' && payload.paymentStatus === 'partial' ? payload.paidAmount : 0,
        hourly_rate: payload.paymentType === 'hourly' ? (payload.hourlyRate ?? null) : null,
        planned_minutes: payload.plannedMinutes ?? null,
        status: payload.status,
        sort_order: sortOrder,
      })
      .select(taskColumns)
      .single<DbTask>()

    if (error) {
      throw error
    }

    response.status(201).json({ item: mapTask(data) })
  }),
)

app.get(
  '/api/tasks/:id',
  asyncHandler(async (request, response) => {
    const taskId = routeParam(request.params.id)
    const item = await requireTask((request as AuthedRequest).user.id, taskId)
    response.json({ item: mapTask(item) })
  }),
)

app.patch(
  '/api/tasks/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const taskId = routeParam(request.params.id)
    const payload = parseBody<TaskUpdate>(taskUpdateSchema, request.body)

    if (payload.projectId) {
      await requireProject(userId, payload.projectId)
    }
    if (payload.parentTaskId) {
      if (payload.parentTaskId === taskId) {
        throw new ResponseError(400, 'Задача не может быть родителем самой себя')
      }
      const parentTask = await requireTask(userId, payload.parentTaskId)
      if (parentTask.parent_task_id !== null) {
        throw new ResponseError(400, 'Подзадачи нельзя вкладывать глубже одного уровня')
      }
    }

    const update: Record<string, unknown> = {}

    if (payload.projectId !== undefined) update.project_id = payload.projectId
    if (payload.parentTaskId !== undefined) update.parent_task_id = payload.parentTaskId
    if (payload.title !== undefined) update.title = payload.title
    if (payload.description !== undefined) update.description = payload.description ?? null
    if (payload.startAt !== undefined) update.start_at = payload.startAt
    if (payload.endAt !== undefined) update.end_at = payload.endAt
    if (payload.paymentType !== undefined) update.payment_type = payload.paymentType
    if (payload.paymentStatus !== undefined) update.payment_status = payload.paymentStatus
    if (payload.currency !== undefined) update.currency = payload.currency
    if (payload.paymentAmount !== undefined) update.payment_amount = payload.paymentAmount
    if (payload.paidAmount !== undefined) update.paid_amount = payload.paidAmount
    if (payload.hourlyRate !== undefined) update.hourly_rate = payload.hourlyRate
    if (payload.plannedMinutes !== undefined) update.planned_minutes = payload.plannedMinutes
    if (payload.status !== undefined) update.status = payload.status
    if (payload.sortOrder !== undefined) update.sort_order = payload.sortOrder
    if (payload.paymentStatus === 'unpaid' || payload.paymentStatus === 'paid') {
      update.paid_amount = 0
    }
    if (payload.paymentType === 'hourly') update.payment_amount = 0
    if (payload.paymentType === 'fixed') update.hourly_rate = null
    if (payload.paymentType === 'none') {
      update.payment_amount = 0
      update.paid_amount = 0
      update.hourly_rate = null
      update.payment_status = 'unpaid'
    }

    const { data, error } = await supabase
      .from('tasks')
      .update(update)
      .eq('id', taskId)
      .eq('user_id', userId)
      .select(taskColumns)
      .maybeSingle<DbTask>()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Задача не найдена')
    }

    response.json({ item: mapTask(data) })
  }),
)

app.delete(
  '/api/tasks/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const taskId = routeParam(request.params.id)

    const { data, error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', taskId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Задача не найдена')
    }

    response.status(204).send()
  }),
)

app.get(
  '/api/tasks/:id/time-entries',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const taskId = routeParam(request.params.id)
    await requireTask(userId, taskId)

    const { data, error } = await supabase
      .from('task_time_entries')
      .select(taskTimeEntryColumns)
      .eq('task_id', taskId)
      .eq('user_id', userId)
      .order('started_at', { ascending: false })

    if (error) {
      throw error
    }

    response.json({ items: (data as DbTaskTimeEntry[]).map(mapTaskTimeEntry) })
  }),
)

app.post(
  '/api/tasks/:id/timer/start',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const taskId = routeParam(request.params.id)
    await requireTask(userId, taskId)

    const now = new Date()
    const nowIso = now.toISOString()

    const { data: runningRows, error: runningError } = await supabase
      .from('task_time_entries')
      .select(taskTimeEntryColumns)
      .eq('user_id', userId)
      .eq('task_id', taskId)
      .is('ended_at', null)
      .maybeSingle<DbTaskTimeEntry>()

    if (runningError) {
      throw runningError
    }

    if (runningRows) {
      response.json({ item: mapTaskTimeEntry(runningRows), stoppedEntries: [] })
      return
    }

    const stoppedEntries = await stopRunningTaskTimers(userId, now, taskId)
    await stopRunningScheduleTimers(userId, now)

    const { data, error } = await supabase
      .from('task_time_entries')
      .insert({
        task_id: taskId,
        user_id: userId,
        started_at: nowIso,
        ended_at: null,
        duration_seconds: 0,
      })
      .select(taskTimeEntryColumns)
      .single<DbTaskTimeEntry>()

    if (error) {
      throw error
    }

    response.status(201).json({ item: mapTaskTimeEntry(data), stoppedEntries })
  }),
)

app.post(
  '/api/tasks/:id/timer/stop',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const taskId = routeParam(request.params.id)

    const { data: running, error: findError } = await supabase
      .from('task_time_entries')
      .select(taskTimeEntryColumns)
      .eq('task_id', taskId)
      .eq('user_id', userId)
      .is('ended_at', null)
      .maybeSingle<DbTaskTimeEntry>()

    if (findError) {
      throw findError
    }

    if (!running) {
      throw new ResponseError(404, 'Активный таймер не найден')
    }

    const now = new Date()
    const elapsed = Math.max(1, Math.round((now.getTime() - Date.parse(running.started_at)) / 1000))

    const { data, error } = await supabase
      .from('task_time_entries')
      .update({
        ended_at: now.toISOString(),
        duration_seconds: elapsed,
      })
      .eq('id', running.id)
      .eq('user_id', userId)
      .select(taskTimeEntryColumns)
      .single<DbTaskTimeEntry>()

    if (error) {
      throw error
    }

    response.json({ item: mapTaskTimeEntry(data) })
  }),
)

app.post(
  '/api/tasks/:id/time-entries',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const taskId = routeParam(request.params.id)
    await requireTask(userId, taskId)
    const payload = parseBody<TaskTimeEntryPayload>(taskTimeEntryPayloadSchema, request.body)
    const endedAt = new Date(Date.parse(payload.startedAt) + payload.durationSeconds * 1000).toISOString()

    const { data, error } = await supabase
      .from('task_time_entries')
      .insert({
        task_id: taskId,
        user_id: userId,
        started_at: payload.startedAt,
        ended_at: endedAt,
        duration_seconds: payload.durationSeconds,
        note: payload.note ?? null,
      })
      .select(taskTimeEntryColumns)
      .single<DbTaskTimeEntry>()

    if (error) {
      throw error
    }

    response.status(201).json({ item: mapTaskTimeEntry(data) })
  }),
)

app.patch(
  '/api/tasks/:taskId/time-entries/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const taskId = routeParam(request.params.taskId)
    const entryId = routeParam(request.params.id)
    const payload = parseBody<TaskTimeEntryUpdate>(taskTimeEntryUpdateSchema, request.body)

    const { data: existing, error: findError } = await supabase
      .from('task_time_entries')
      .select(taskTimeEntryColumns)
      .eq('id', entryId)
      .eq('task_id', taskId)
      .eq('user_id', userId)
      .maybeSingle<DbTaskTimeEntry>()

    if (findError) {
      throw findError
    }

    if (!existing) {
      throw new ResponseError(404, 'Запись времени не найдена')
    }

    const nextStartedAt = payload.startedAt ?? existing.started_at
    const nextDuration = payload.durationSeconds ?? existing.duration_seconds
    const update: Record<string, unknown> = {
      started_at: nextStartedAt,
      duration_seconds: nextDuration,
      ended_at: existing.ended_at ? new Date(Date.parse(nextStartedAt) + nextDuration * 1000).toISOString() : null,
    }
    if (payload.note !== undefined) update.note = payload.note ?? null

    const { data, error } = await supabase
      .from('task_time_entries')
      .update(update)
      .eq('id', entryId)
      .eq('task_id', taskId)
      .eq('user_id', userId)
      .select(taskTimeEntryColumns)
      .single<DbTaskTimeEntry>()

    if (error) {
      throw error
    }

    response.json({ item: mapTaskTimeEntry(data) })
  }),
)

app.delete(
  '/api/tasks/:taskId/time-entries/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const taskId = routeParam(request.params.taskId)
    const entryId = routeParam(request.params.id)

    const { data, error } = await supabase
      .from('task_time_entries')
      .delete()
      .eq('id', entryId)
      .eq('task_id', taskId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Запись времени не найдена')
    }

    response.status(204).send()
  }),
)

app.get(
  '/api/schedule',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const filters = parseQuery(scheduleFilterSchema, request.query)

    const { data, error } = await supabase
      .from('schedule_entries')
      .select(scheduleColumns)
      .eq('user_id', userId)
      .lte('entry_date', filters.to)
      .or(`end_date.gte.${filters.from},and(end_date.is.null,entry_date.gte.${filters.from})`)
      .order('entry_date', { ascending: true })
      .order('sort_order', { ascending: true })

    if (error) {
      throw error
    }

    response.json({ items: (data as DbScheduleEntry[]).map(mapScheduleEntry) })
  }),
)

app.post(
  '/api/schedule',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const payload = parseBody<ScheduleEntryPayload>(scheduleEntryPayloadSchema, request.body)

    await ensureTaskBelongsToUser(userId, payload.taskId)

    const sortOrder = payload.sortOrder ?? (await getNextScheduleSortOrder(userId, payload.entryDate))

    const { data, error } = await supabase
      .from('schedule_entries')
      .insert({
        user_id: userId,
        entry_date: payload.entryDate,
        end_date: payload.endDate ?? null,
        start_time: payload.startTime ?? null,
        end_time: payload.endTime ?? null,
        content: payload.content,
        notes: payload.notes ?? null,
        task_id: payload.taskId ?? null,
        status: payload.status,
        planned_minutes: payload.plannedMinutes ?? null,
        sort_order: sortOrder,
      })
      .select(scheduleColumns)
      .single<DbScheduleEntry>()

    if (error) {
      throw error
    }

    response.status(201).json({ item: mapScheduleEntry(data) })
  }),
)

app.patch(
  '/api/schedule/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const entryId = routeParam(request.params.id)
    const payload = parseBody<ScheduleEntryUpdate>(scheduleEntryUpdateSchema, request.body)
    await ensureTaskBelongsToUser(userId, payload.taskId)

    const update: Record<string, unknown> = {}

    if (payload.entryDate !== undefined) update.entry_date = payload.entryDate
    if (payload.endDate !== undefined) update.end_date = payload.endDate ?? null
    if (payload.startTime !== undefined) update.start_time = payload.startTime ?? null
    if (payload.endTime !== undefined) update.end_time = payload.endTime ?? null
    if (payload.content !== undefined) update.content = payload.content
    if (payload.notes !== undefined) update.notes = payload.notes ?? null
    if (payload.taskId !== undefined) update.task_id = payload.taskId
    if (payload.status !== undefined) update.status = payload.status
    if (payload.plannedMinutes !== undefined) update.planned_minutes = payload.plannedMinutes
    if (payload.sortOrder !== undefined) {
      update.sort_order = payload.sortOrder
    } else if (payload.entryDate !== undefined) {
      const existing = await requireScheduleEntry(userId, entryId)
      if (existing.entry_date !== payload.entryDate) {
        update.sort_order = await getNextScheduleSortOrder(userId, payload.entryDate)
      }
    }

    const { data, error } = await supabase
      .from('schedule_entries')
      .update(update)
      .eq('id', entryId)
      .eq('user_id', userId)
      .select(scheduleColumns)
      .maybeSingle<DbScheduleEntry>()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Запись расписания не найдена')
    }

    response.json({ item: mapScheduleEntry(data) })
  }),
)

app.delete(
  '/api/schedule/cleanup',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const { before } = parseQuery(z.object({ before: dateSchema }), request.query)

    const { data, error } = await supabase
      .from('schedule_entries')
      .delete()
      .eq('user_id', userId)
      .lt('entry_date', before)
      .select('id')

    if (error) {
      throw error
    }

    response.json({ deletedCount: (data ?? []).length })
  }),
)

app.delete(
  '/api/schedule/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const entryId = routeParam(request.params.id)

    const { data, error } = await supabase
      .from('schedule_entries')
      .delete()
      .eq('id', entryId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Запись расписания не найдена')
    }

    response.status(204).send()
  }),
)

app.get(
  '/api/schedule/:id/time-entries',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const entryId = routeParam(request.params.id)
    await requireScheduleEntry(userId, entryId)

    const { data, error } = await supabase
      .from('schedule_time_entries')
      .select(scheduleTimeEntryColumns)
      .eq('schedule_entry_id', entryId)
      .eq('user_id', userId)
      .order('started_at', { ascending: false })

    if (error) {
      throw error
    }

    response.json({ items: (data as DbScheduleTimeEntry[]).map(mapScheduleTimeEntry) })
  }),
)

app.post(
  '/api/schedule/:id/timer/start',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const entryId = routeParam(request.params.id)
    await requireScheduleEntry(userId, entryId)

    const now = new Date()
    const nowIso = now.toISOString()

    const { data: existing, error: existingError } = await supabase
      .from('schedule_time_entries')
      .select(scheduleTimeEntryColumns)
      .eq('user_id', userId)
      .eq('schedule_entry_id', entryId)
      .is('ended_at', null)
      .maybeSingle<DbScheduleTimeEntry>()

    if (existingError) {
      throw existingError
    }

    if (existing) {
      response.json({ item: mapScheduleTimeEntry(existing), stoppedEntries: [] })
      return
    }

    const stoppedEntries = await stopRunningScheduleTimers(userId, now, entryId)
    await stopRunningTaskTimers(userId, now)

    const { data, error } = await supabase
      .from('schedule_time_entries')
      .insert({
        schedule_entry_id: entryId,
        user_id: userId,
        started_at: nowIso,
        ended_at: null,
        duration_seconds: 0,
      })
      .select(scheduleTimeEntryColumns)
      .single<DbScheduleTimeEntry>()

    if (error) {
      throw error
    }

    response.status(201).json({ item: mapScheduleTimeEntry(data), stoppedEntries })
  }),
)

app.post(
  '/api/schedule/:id/timer/stop',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const entryId = routeParam(request.params.id)

    const { data: running, error: findError } = await supabase
      .from('schedule_time_entries')
      .select(scheduleTimeEntryColumns)
      .eq('schedule_entry_id', entryId)
      .eq('user_id', userId)
      .is('ended_at', null)
      .maybeSingle<DbScheduleTimeEntry>()

    if (findError) {
      throw findError
    }

    if (!running) {
      throw new ResponseError(404, 'Активный таймер не найден')
    }

    const now = new Date()
    const elapsed = Math.max(1, Math.round((now.getTime() - Date.parse(running.started_at)) / 1000))

    const { data, error } = await supabase
      .from('schedule_time_entries')
      .update({
        ended_at: now.toISOString(),
        duration_seconds: elapsed,
      })
      .eq('id', running.id)
      .eq('user_id', userId)
      .select(scheduleTimeEntryColumns)
      .single<DbScheduleTimeEntry>()

    if (error) {
      throw error
    }

    await syncScheduleTimeEntryToTask(userId, data)

    response.json({ item: mapScheduleTimeEntry(data) })
  }),
)

app.post(
  '/api/schedule/:id/time-entries',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const entryId = routeParam(request.params.id)
    await requireScheduleEntry(userId, entryId)
    const payload = parseBody<ScheduleTimeEntryPayload>(scheduleTimeEntryPayloadSchema, request.body)
    const endedAt = new Date(Date.parse(payload.startedAt) + payload.durationSeconds * 1000).toISOString()

    const { data, error } = await supabase
      .from('schedule_time_entries')
      .insert({
        schedule_entry_id: entryId,
        user_id: userId,
        started_at: payload.startedAt,
        ended_at: endedAt,
        duration_seconds: payload.durationSeconds,
        note: payload.note ?? null,
      })
      .select(scheduleTimeEntryColumns)
      .single<DbScheduleTimeEntry>()

    if (error) {
      throw error
    }

    await syncScheduleTimeEntryToTask(userId, data)

    response.status(201).json({ item: mapScheduleTimeEntry(data) })
  }),
)

app.patch(
  '/api/schedule/:entryId/time-entries/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const scheduleEntryId = routeParam(request.params.entryId)
    const timeId = routeParam(request.params.id)
    const payload = parseBody<ScheduleTimeEntryUpdate>(scheduleTimeEntryUpdateSchema, request.body)

    const { data: existing, error: findError } = await supabase
      .from('schedule_time_entries')
      .select(scheduleTimeEntryColumns)
      .eq('id', timeId)
      .eq('schedule_entry_id', scheduleEntryId)
      .eq('user_id', userId)
      .maybeSingle<DbScheduleTimeEntry>()

    if (findError) {
      throw findError
    }

    if (!existing) {
      throw new ResponseError(404, 'Запись времени не найдена')
    }

    const nextStartedAt = payload.startedAt ?? existing.started_at
    const nextDuration = payload.durationSeconds ?? existing.duration_seconds
    const update: Record<string, unknown> = {
      started_at: nextStartedAt,
      duration_seconds: nextDuration,
      ended_at: existing.ended_at ? new Date(Date.parse(nextStartedAt) + nextDuration * 1000).toISOString() : null,
    }
    if (payload.note !== undefined) update.note = payload.note ?? null

    const { data, error } = await supabase
      .from('schedule_time_entries')
      .update(update)
      .eq('id', timeId)
      .eq('schedule_entry_id', scheduleEntryId)
      .eq('user_id', userId)
      .select(scheduleTimeEntryColumns)
      .single<DbScheduleTimeEntry>()

    if (error) {
      throw error
    }

    const syncedUpdate: Record<string, unknown> = {
      started_at: data.started_at,
      ended_at: data.ended_at,
      duration_seconds: data.duration_seconds,
    }
    if (payload.note !== undefined) syncedUpdate.note = payload.note ?? null
    await supabase
      .from('task_time_entries')
      .update(syncedUpdate)
      .eq('schedule_time_entry_id', timeId)
      .eq('user_id', userId)

    response.json({ item: mapScheduleTimeEntry(data) })
  }),
)

app.delete(
  '/api/schedule/:entryId/time-entries/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const scheduleEntryId = routeParam(request.params.entryId)
    const timeId = routeParam(request.params.id)

    const { data, error } = await supabase
      .from('schedule_time_entries')
      .delete()
      .eq('id', timeId)
      .eq('schedule_entry_id', scheduleEntryId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Запись времени не найдена')
    }

    response.status(204).send()
  }),
)

app.get(
  '/api/goals',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const archived = request.query.archived === 'true'

    let query = supabase.from('goals').select(goalColumns).eq('user_id', userId)
    query = archived ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)

    const { data, error } = await query
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })

    if (error) {
      throw error
    }

    response.json({ items: (data as DbGoal[]).map(mapGoal) })
  }),
)

app.post(
  '/api/goals',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const payload = parseBody<GoalPayload>(goalPayloadSchema, request.body)
    const sortOrder = payload.sortOrder ?? (await getNextGoalSortOrder(userId))

    const { data, error } = await supabase
      .from('goals')
      .insert({
        user_id: userId,
        title: payload.title,
        description: payload.description ?? null,
        target_date: payload.targetDate ?? null,
        status: payload.status,
        sort_order: sortOrder,
      })
      .select(goalColumns)
      .single<DbGoal>()

    if (error) {
      throw error
    }

    response.status(201).json({ item: mapGoal(data) })
  }),
)

app.get(
  '/api/goals/:id',
  asyncHandler(async (request, response) => {
    const goalId = routeParam(request.params.id)
    const item = await requireGoal((request as AuthedRequest).user.id, goalId)
    response.json({ item: mapGoal(item) })
  }),
)

app.patch(
  '/api/goals/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const goalId = routeParam(request.params.id)
    const payload = parseBody<GoalUpdate>(goalUpdateSchema, request.body)

    const update: Record<string, unknown> = {}

    if (payload.title !== undefined) update.title = payload.title
    if (payload.description !== undefined) update.description = payload.description ?? null
    if (payload.targetDate !== undefined) update.target_date = payload.targetDate
    if (payload.status !== undefined) update.status = payload.status
    if (payload.sortOrder !== undefined) update.sort_order = payload.sortOrder

    const { data, error } = await supabase
      .from('goals')
      .update(update)
      .eq('id', goalId)
      .eq('user_id', userId)
      .select(goalColumns)
      .maybeSingle<DbGoal>()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Цель не найдена')
    }

    response.json({ item: mapGoal(data) })
  }),
)

app.delete(
  '/api/goals/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const goalId = routeParam(request.params.id)
    const permanent = request.query.permanent === 'true'

    const { data, error } = permanent
      ? await supabase.from('goals').delete().eq('id', goalId).eq('user_id', userId).select('id').maybeSingle()
      : await supabase
          .from('goals')
          .update({ deleted_at: new Date().toISOString() })
          .eq('id', goalId)
          .eq('user_id', userId)
          .is('deleted_at', null)
          .select('id')
          .maybeSingle()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Цель не найдена')
    }

    response.status(204).send()
  }),
)

app.post(
  '/api/goals/:id/restore',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const goalId = routeParam(request.params.id)

    const { data, error } = await supabase
      .from('goals')
      .update({ deleted_at: null })
      .eq('id', goalId)
      .eq('user_id', userId)
      .select(goalColumns)
      .maybeSingle<DbGoal>()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Цель не найдена')
    }

    response.json({ item: mapGoal(data) })
  }),
)

app.get(
  '/api/goals/:id/steps',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const goalId = routeParam(request.params.id)
    await requireGoal(userId, goalId)

    const { data, error } = await supabase
      .from('goal_steps')
      .select(goalStepColumns)
      .eq('goal_id', goalId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })

    if (error) {
      throw error
    }

    response.json({ items: (data as DbGoalStep[]).map(mapGoalStep) })
  }),
)

app.post(
  '/api/goals/:id/steps',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const goalId = routeParam(request.params.id)
    await requireGoal(userId, goalId)
    const payload = parseBody<GoalStepPayload>(goalStepPayloadSchema, request.body)
    const parentStepId = payload.parentStepId ?? null

    if (parentStepId) {
      const parentStep = await requireGoalStep(goalId, parentStepId)
      if (parentStep.parent_step_id !== null) {
        throw new ResponseError(400, 'Подшаги нельзя вкладывать глубже одного уровня')
      }
    }

    const sortOrder = payload.sortOrder ?? (await getNextGoalStepSortOrder(goalId, parentStepId))

    const { data, error } = await supabase
      .from('goal_steps')
      .insert({
        goal_id: goalId,
        parent_step_id: parentStepId,
        title: payload.title,
        description: payload.description ?? null,
        start_at: payload.startAt ?? null,
        end_at: payload.endAt ?? null,
        status: payload.status,
        sort_order: sortOrder,
      })
      .select(goalStepColumns)
      .single<DbGoalStep>()

    if (error) {
      throw error
    }

    response.status(201).json({ item: mapGoalStep(data) })
  }),
)

app.patch(
  '/api/goals/:goalId/steps/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const goalId = routeParam(request.params.goalId)
    const stepId = routeParam(request.params.id)
    await requireGoal(userId, goalId)

    const payload = parseBody<GoalStepUpdate>(goalStepUpdateSchema, request.body)
    if (payload.parentStepId) {
      if (payload.parentStepId === stepId) {
        throw new ResponseError(400, 'Шаг не может быть родителем самого себя')
      }
      const parentStep = await requireGoalStep(goalId, payload.parentStepId)
      if (parentStep.parent_step_id !== null) {
        throw new ResponseError(400, 'Подшаги нельзя вкладывать глубже одного уровня')
      }
    }

    const update: Record<string, unknown> = {}

    if (payload.parentStepId !== undefined) update.parent_step_id = payload.parentStepId
    if (payload.title !== undefined) update.title = payload.title
    if (payload.description !== undefined) update.description = payload.description ?? null
    if (payload.startAt !== undefined) update.start_at = payload.startAt
    if (payload.endAt !== undefined) update.end_at = payload.endAt
    if (payload.status !== undefined) update.status = payload.status
    if (payload.sortOrder !== undefined) update.sort_order = payload.sortOrder

    const { data, error } = await supabase
      .from('goal_steps')
      .update(update)
      .eq('id', stepId)
      .eq('goal_id', goalId)
      .select(goalStepColumns)
      .maybeSingle<DbGoalStep>()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Шаг цели не найден')
    }

    response.json({ item: mapGoalStep(data) })
  }),
)

app.delete(
  '/api/goals/:goalId/steps/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const goalId = routeParam(request.params.goalId)
    const stepId = routeParam(request.params.id)
    await requireGoal(userId, goalId)

    const { data, error } = await supabase
      .from('goal_steps')
      .delete()
      .eq('id', stepId)
      .eq('goal_id', goalId)
      .select('id')
      .maybeSingle()

    if (error) {
      throw error
    }

    if (!data) {
      throw new ResponseError(404, 'Шаг цели не найден')
    }

    response.status(204).send()
  }),
)

app.get(
  '/api/note-tags',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const { data, error } = await supabase
      .from('note_tags')
      .select(noteTagColumns)
      .eq('user_id', userId)
      .order('name', { ascending: true })

    if (error) throw error
    response.json({ items: (data as DbNoteTag[]).map(mapNoteTag) })
  }),
)

app.post(
  '/api/note-tags',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const payload = parseBody<NoteTagPayload>(noteTagPayloadSchema, request.body)
    const { data, error } = await supabase
      .from('note_tags')
      .insert({
        user_id: userId,
        name: payload.name,
        color: payload.color ?? '#A7F3D0',
      })
      .select(noteTagColumns)
      .single<DbNoteTag>()

    if (error) throw error
    response.status(201).json({ item: mapNoteTag(data) })
  }),
)

app.patch(
  '/api/note-tags/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const tagId = routeParam(request.params.id)
    const payload = parseBody<NoteTagUpdate>(noteTagUpdateSchema, request.body)
    const update: Record<string, unknown> = {}
    if (payload.name !== undefined) update.name = payload.name
    if (payload.color !== undefined) update.color = payload.color

    const { data, error } = await supabase
      .from('note_tags')
      .update(update)
      .eq('id', tagId)
      .eq('user_id', userId)
      .select(noteTagColumns)
      .maybeSingle<DbNoteTag>()

    if (error) throw error
    if (!data) throw new ResponseError(404, 'Тег не найден')
    response.json({ item: mapNoteTag(data) })
  }),
)

app.delete(
  '/api/note-tags/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const tagId = routeParam(request.params.id)
    const { data, error } = await supabase.from('note_tags').delete().eq('id', tagId).eq('user_id', userId).select('id').maybeSingle()
    if (error) throw error
    if (!data) throw new ResponseError(404, 'Тег не найден')
    response.status(204).send()
  }),
)

app.get(
  '/api/notes',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const archived = request.query.archived === 'true'
    let query = supabase.from('notes').select(noteDetailSelect).eq('user_id', userId)
    query = archived ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)

    const { data, error } = await query
      .order('pinned', { ascending: false })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })

    if (error) throw error
    response.json({ items: (data as unknown as DbNote[]).map(mapNote) })
  }),
)

app.post(
  '/api/notes',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const payload = parseBody<NotePayload>(notePayloadSchema, request.body)
    const sortOrder = payload.sortOrder ?? (await getNextNoteSortOrder(userId))

    const { data, error } = await supabase
      .from('notes')
      .insert({
        user_id: userId,
        title: payload.title,
        body: payload.body ?? null,
        pinned: payload.pinned ?? false,
        sort_order: sortOrder,
      })
      .select(noteColumns)
      .single<DbNote>()

    if (error) throw error
    if (payload.tagIds?.length) {
      await replaceNoteTags(userId, data.id, payload.tagIds)
    }
    const item = await loadNote(userId, data.id)
    response.status(201).json({ item: mapNote(item) })
  }),
)

app.get(
  '/api/notes/:id',
  asyncHandler(async (request, response) => {
    const item = await loadNote((request as AuthedRequest).user.id, routeParam(request.params.id))
    response.json({ item: mapNote(item) })
  }),
)

app.patch(
  '/api/notes/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const noteId = routeParam(request.params.id)
    const payload = parseBody<NoteUpdate>(noteUpdateSchema, request.body)
    const update: Record<string, unknown> = {}
    if (payload.title !== undefined) update.title = payload.title
    if (payload.body !== undefined) update.body = payload.body ?? null
    if (payload.pinned !== undefined) update.pinned = payload.pinned
    if (payload.sortOrder !== undefined) update.sort_order = payload.sortOrder

    if (Object.keys(update).length > 0) {
      const { data, error } = await supabase
        .from('notes')
        .update(update)
        .eq('id', noteId)
        .eq('user_id', userId)
        .select('id')
        .maybeSingle()
      if (error) throw error
      if (!data) throw new ResponseError(404, 'Заметка не найдена')
    } else {
      await loadNote(userId, noteId)
    }

    if (payload.tagIds !== undefined) {
      await replaceNoteTags(userId, noteId, payload.tagIds)
    }

    const item = await loadNote(userId, noteId)
    response.json({ item: mapNote(item) })
  }),
)

app.delete(
  '/api/notes/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const noteId = routeParam(request.params.id)
    const permanent = request.query.permanent === 'true'

    const { data, error } = permanent
      ? await supabase.from('notes').delete().eq('id', noteId).eq('user_id', userId).select('id').maybeSingle()
      : await supabase
          .from('notes')
          .update({ deleted_at: new Date().toISOString() })
          .eq('id', noteId)
          .eq('user_id', userId)
          .is('deleted_at', null)
          .select('id')
          .maybeSingle()

    if (error) throw error
    if (!data) throw new ResponseError(404, 'Note not found')
    response.status(204).send()
  }),
)

app.post(
  '/api/notes/:id/restore',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const noteId = routeParam(request.params.id)
    const { data, error } = await supabase
      .from('notes')
      .update({ deleted_at: null })
      .eq('id', noteId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new ResponseError(404, 'Note not found')
    const item = await loadNote(userId, noteId)
    response.json({ item: mapNote(item) })
  }),
)

app.put(
  '/api/notes/:id/tags',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const noteId = routeParam(request.params.id)
    const payload = parseBody<{ tagIds: string[] }>(noteTagIdsSchema, request.body)
    await loadNote(userId, noteId)
    await replaceNoteTags(userId, noteId, payload.tagIds)
    const item = await loadNote(userId, noteId)
    response.json({ item: mapNote(item) })
  }),
)

app.post(
  '/api/notes/:id/items',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const noteId = routeParam(request.params.id)
    await loadNote(userId, noteId)
    const payload = parseBody<NoteItemPayload>(noteItemPayloadSchema, request.body)
    const sortOrder = payload.sortOrder ?? (await getNextNoteItemSortOrder(noteId))
    const { data, error } = await supabase
      .from('note_items')
      .insert({
        note_id: noteId,
        title: payload.title,
        done: payload.done ?? false,
        sort_order: sortOrder,
      })
      .select(noteItemColumns)
      .single<DbNoteItem>()

    if (error) throw error
    response.status(201).json({ item: mapNoteItem(data) })
  }),
)

app.patch(
  '/api/notes/:noteId/items/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const noteId = routeParam(request.params.noteId)
    const itemId = routeParam(request.params.id)
    await loadNote(userId, noteId)
    const payload = parseBody<NoteItemUpdate>(noteItemUpdateSchema, request.body)
    const update: Record<string, unknown> = {}
    if (payload.title !== undefined) update.title = payload.title
    if (payload.done !== undefined) update.done = payload.done
    if (payload.sortOrder !== undefined) update.sort_order = payload.sortOrder

    const { data, error } = await supabase
      .from('note_items')
      .update(update)
      .eq('id', itemId)
      .eq('note_id', noteId)
      .select(noteItemColumns)
      .maybeSingle<DbNoteItem>()

    if (error) throw error
    if (!data) throw new ResponseError(404, 'Пункт заметки не найден')
    response.json({ item: mapNoteItem(data) })
  }),
)

app.delete(
  '/api/notes/:noteId/items/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const noteId = routeParam(request.params.noteId)
    const itemId = routeParam(request.params.id)
    await loadNote(userId, noteId)
    const { data, error } = await supabase.from('note_items').delete().eq('id', itemId).eq('note_id', noteId).select('id').maybeSingle()
    if (error) throw error
    if (!data) throw new ResponseError(404, 'Пункт заметки не найден')
    response.status(204).send()
  }),
)

type DbProfile = {
  id: string
  email: string
  full_name: string | null
  initials: string | null
  avatar_url: string | null
  headline: string | null
  specialization: string | null
  location: string | null
  work_format: string | null
  employment_type: string | null
  birth_date: string | null
  phone: string | null
  contact_email: string | null
  telegram: string | null
  preferred_contact: string | null
  short_bio: string | null
  about: string | null
  education_level: string | null
  skills: string[] | null
  portfolio_categories: string[] | null
  task_statuses: TaskStatusConfig[] | null
  social_links: ProfileSocialLink[] | null
  education: ProfileEducationItem[] | null
  languages: ProfileLanguageItem[] | null
  additional_info: ProfileInfoItem[] | null
  updated_at: string
}

type DbProfileExperience = {
  id: string
  user_id: string
  company: string
  location: string | null
  industry: string | null
  position: string
  start_month: string
  end_month: string | null
  is_current: boolean
  description: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

type DbProfilePortfolio = {
  id: string
  user_id: string
  title: string
  category: string | null
  start_date: string | null
  end_date: string | null
  is_nda: boolean
  description: string | null
  image_url: string | null
  url: string | null
  tags: string[] | null
  sort_order: number
  created_at: string
  updated_at: string
}

const profileColumns =
  'id,email,full_name,initials,avatar_url,headline,specialization,location,work_format,employment_type,birth_date,phone,contact_email,telegram,preferred_contact,short_bio,about,education_level,skills,portfolio_categories,task_statuses,social_links,education,languages,additional_info,updated_at'
const profileExperienceColumns =
  'id,user_id,company,location,industry,position,start_month,end_month,is_current,description,sort_order,created_at,updated_at'
const profilePortfolioColumns =
  'id,user_id,title,category,start_date,end_date,is_nda,description,image_url,url,tags,sort_order,created_at,updated_at'

const mapProfile = (row: DbProfile) => ({
  id: row.id,
  email: row.email,
  fullName: row.full_name ?? null,
  initials: row.initials ?? null,
  avatarUrl: row.avatar_url ?? null,
  headline: row.headline ?? null,
  specialization: row.specialization ?? null,
  location: row.location ?? null,
  workFormat: row.work_format ?? null,
  employmentType: row.employment_type ?? null,
  birthDate: row.birth_date ?? null,
  phone: row.phone ?? null,
  contactEmail: row.contact_email ?? null,
  telegram: row.telegram ?? null,
  preferredContact: row.preferred_contact ?? null,
  shortBio: row.short_bio ?? null,
  about: row.about ?? null,
  educationLevel: row.education_level ?? null,
  skills: Array.isArray(row.skills) ? row.skills : [],
  portfolioCategories: Array.isArray(row.portfolio_categories) ? row.portfolio_categories : [],
  taskStatuses: Array.isArray(row.task_statuses) && row.task_statuses.length > 0 ? row.task_statuses : DEFAULT_TASK_STATUSES,
  socialLinks: Array.isArray(row.social_links) ? row.social_links : [],
  education: Array.isArray(row.education) ? row.education : [],
  languages: Array.isArray(row.languages) ? row.languages : [],
  additionalInfo: Array.isArray(row.additional_info) ? row.additional_info : [],
  updatedAt: row.updated_at,
})

const mapProfileExperience = (row: DbProfileExperience) => ({
  id: row.id,
  userId: row.user_id,
  company: row.company,
  location: row.location ?? null,
  industry: row.industry ?? null,
  position: row.position,
  startMonth: row.start_month,
  endMonth: row.end_month ?? null,
  isCurrent: Boolean(row.is_current),
  description: row.description ?? null,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapProfilePortfolio = (row: DbProfilePortfolio) => ({
  id: row.id,
  userId: row.user_id,
  title: row.title,
  category: row.category ?? null,
  startDate: row.start_date ?? null,
  endDate: row.end_date ?? null,
  isNda: Boolean(row.is_nda),
  description: row.description ?? null,
  imageUrl: row.image_url ?? null,
  url: row.url ?? null,
  tags: Array.isArray(row.tags) ? row.tags : [],
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const ensureProfileRow = async (userId: string, email: string | null) => {
  const { data, error } = await supabase
    .from('profiles')
    .select(profileColumns)
    .eq('id', userId)
    .maybeSingle<DbProfile>()

  if (error) throw error
  if (data) return data

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert({ id: userId, email: email ?? '' })
    .select(profileColumns)
    .single<DbProfile>()

  if (insertError) throw insertError
  return created
}

const getNextSortOrder = async (table: 'profile_experiences' | 'profile_portfolio', userId: string) => {
  const { data, error } = await supabase
    .from(table)
    .select('sort_order')
    .eq('user_id', userId)
    .order('sort_order', { ascending: false })
    .limit(1)

  if (error) throw error
  return ((data?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1
}

app.get(
  '/api/profile',
  asyncHandler(async (request, response) => {
    const authed = request as AuthedRequest
    const userId = authed.user.id

    const [profileRow, experiencesRes, portfolioRes] = await Promise.all([
      ensureProfileRow(userId, authed.user.email),
      supabase
        .from('profile_experiences')
        .select(profileExperienceColumns)
        .eq('user_id', userId)
        .order('is_current', { ascending: false })
        .order('start_month', { ascending: false })
        .order('sort_order', { ascending: true }),
      supabase
        .from('profile_portfolio')
        .select(profilePortfolioColumns)
        .eq('user_id', userId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false }),
    ])

    if (experiencesRes.error) throw experiencesRes.error
    if (portfolioRes.error) throw portfolioRes.error

    response.json({
      profile: mapProfile(profileRow),
      experiences: ((experiencesRes.data ?? []) as DbProfileExperience[]).map(mapProfileExperience),
      portfolio: ((portfolioRes.data ?? []) as DbProfilePortfolio[]).map(mapProfilePortfolio),
    })
  }),
)

app.patch(
  '/api/profile',
  asyncHandler(async (request, response) => {
    const authed = request as AuthedRequest
    const userId = authed.user.id
    const payload = parseBody<ProfileUpdate>(profileUpdateSchema, request.body)

    await ensureProfileRow(userId, authed.user.email)

    const update: Record<string, unknown> = {}
    if (payload.fullName !== undefined) update.full_name = payload.fullName || null
    if (payload.initials !== undefined) update.initials = payload.initials || null
    if (payload.avatarUrl !== undefined) update.avatar_url = payload.avatarUrl || null
    if (payload.headline !== undefined) update.headline = payload.headline || null
    if (payload.specialization !== undefined) update.specialization = payload.specialization || null
    if (payload.location !== undefined) update.location = payload.location || null
    if (payload.workFormat !== undefined) update.work_format = payload.workFormat || null
    if (payload.employmentType !== undefined) update.employment_type = payload.employmentType || null
    if (payload.birthDate !== undefined) update.birth_date = payload.birthDate || null
    if (payload.phone !== undefined) update.phone = payload.phone || null
    if (payload.contactEmail !== undefined) update.contact_email = payload.contactEmail || null
    if (payload.telegram !== undefined) update.telegram = payload.telegram || null
    if (payload.preferredContact !== undefined) update.preferred_contact = payload.preferredContact || null
    if (payload.shortBio !== undefined) update.short_bio = payload.shortBio || null
    if (payload.about !== undefined) update.about = payload.about || null
    if (payload.educationLevel !== undefined) update.education_level = payload.educationLevel || null
    if (payload.skills !== undefined) update.skills = payload.skills
    if (payload.portfolioCategories !== undefined) update.portfolio_categories = payload.portfolioCategories
    if (payload.taskStatuses !== undefined) update.task_statuses = payload.taskStatuses
    if (payload.socialLinks !== undefined) update.social_links = payload.socialLinks
    if (payload.education !== undefined) update.education = payload.education
    if (payload.languages !== undefined) update.languages = payload.languages
    if (payload.additionalInfo !== undefined) update.additional_info = payload.additionalInfo

    const { data, error } = await supabase
      .from('profiles')
      .update(update)
      .eq('id', userId)
      .select(profileColumns)
      .single<DbProfile>()

    if (error) throw error
    response.json({ profile: mapProfile(data) })
  }),
)

app.post(
  '/api/profile/experiences',
  asyncHandler(async (request, response) => {
    const authed = request as AuthedRequest
    const userId = authed.user.id
    const payload = parseBody<ProfileExperiencePayload>(profileExperiencePayloadSchema, request.body)

    await ensureProfileRow(userId, authed.user.email)
    const sortOrder = payload.sortOrder ?? (await getNextSortOrder('profile_experiences', userId))

    const { data, error } = await supabase
      .from('profile_experiences')
      .insert({
        user_id: userId,
        company: payload.company,
        location: payload.location || null,
        industry: payload.industry || null,
        position: payload.position,
        start_month: payload.startMonth,
        end_month: payload.isCurrent ? null : (payload.endMonth || null),
        is_current: payload.isCurrent,
        description: payload.description ?? null,
        sort_order: sortOrder,
      })
      .select(profileExperienceColumns)
      .single<DbProfileExperience>()

    if (error) throw error
    response.status(201).json({ item: mapProfileExperience(data) })
  }),
)

app.patch(
  '/api/profile/experiences/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const experienceId = routeParam(request.params.id)
    const payload = parseBody<ProfileExperienceUpdate>(profileExperienceUpdateSchema, request.body)

    const update: Record<string, unknown> = {}
    if (payload.company !== undefined) update.company = payload.company
    if (payload.location !== undefined) update.location = payload.location || null
    if (payload.industry !== undefined) update.industry = payload.industry || null
    if (payload.position !== undefined) update.position = payload.position
    if (payload.startMonth !== undefined) update.start_month = payload.startMonth
    if (payload.isCurrent !== undefined) update.is_current = payload.isCurrent
    if (payload.isCurrent === true) {
      update.end_month = null
    } else if (payload.endMonth !== undefined) {
      update.end_month = payload.endMonth || null
    }
    if (payload.description !== undefined) update.description = payload.description ?? null
    if (payload.sortOrder !== undefined) update.sort_order = payload.sortOrder

    const { data, error } = await supabase
      .from('profile_experiences')
      .update(update)
      .eq('id', experienceId)
      .eq('user_id', userId)
      .select(profileExperienceColumns)
      .maybeSingle<DbProfileExperience>()

    if (error) throw error
    if (!data) throw new ResponseError(404, 'Запись опыта не найдена')
    response.json({ item: mapProfileExperience(data) })
  }),
)

app.delete(
  '/api/profile/experiences/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const experienceId = routeParam(request.params.id)

    const { data, error } = await supabase
      .from('profile_experiences')
      .delete()
      .eq('id', experienceId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new ResponseError(404, 'Запись опыта не найдена')
    response.status(204).send()
  }),
)

app.post(
  '/api/profile/portfolio',
  asyncHandler(async (request, response) => {
    const authed = request as AuthedRequest
    const userId = authed.user.id
    const payload = parseBody<ProfilePortfolioPayload>(profilePortfolioPayloadSchema, request.body)

    await ensureProfileRow(userId, authed.user.email)
    const sortOrder = payload.sortOrder ?? (await getNextSortOrder('profile_portfolio', userId))

    const { data, error } = await supabase
      .from('profile_portfolio')
      .insert({
        user_id: userId,
        title: payload.title,
        category: payload.category || null,
        start_date: payload.startDate || null,
        end_date: payload.endDate || null,
        is_nda: Boolean(payload.isNda),
        description: payload.description ?? null,
        image_url: payload.imageUrl || null,
        url: payload.url || null,
        tags: payload.tags ?? [],
        sort_order: sortOrder,
      })
      .select(profilePortfolioColumns)
      .single<DbProfilePortfolio>()

    if (error) throw error
    response.status(201).json({ item: mapProfilePortfolio(data) })
  }),
)

app.patch(
  '/api/profile/portfolio/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const portfolioId = routeParam(request.params.id)
    const payload = parseBody<ProfilePortfolioUpdate>(profilePortfolioUpdateSchema, request.body)

    const update: Record<string, unknown> = {}
    if (payload.title !== undefined) update.title = payload.title
    if (payload.category !== undefined) update.category = payload.category || null
    if (payload.startDate !== undefined) update.start_date = payload.startDate || null
    if (payload.endDate !== undefined) update.end_date = payload.endDate || null
    if (payload.isNda !== undefined) update.is_nda = Boolean(payload.isNda)
    if (payload.description !== undefined) update.description = payload.description ?? null
    if (payload.imageUrl !== undefined) update.image_url = payload.imageUrl || null
    if (payload.url !== undefined) update.url = payload.url || null
    if (payload.tags !== undefined) update.tags = payload.tags
    if (payload.sortOrder !== undefined) update.sort_order = payload.sortOrder

    const { data, error } = await supabase
      .from('profile_portfolio')
      .update(update)
      .eq('id', portfolioId)
      .eq('user_id', userId)
      .select(profilePortfolioColumns)
      .maybeSingle<DbProfilePortfolio>()

    if (error) throw error
    if (!data) throw new ResponseError(404, 'Работа не найдена')
    response.json({ item: mapProfilePortfolio(data) })
  }),
)

app.delete(
  '/api/profile/portfolio/:id',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const portfolioId = routeParam(request.params.id)

    const { data, error } = await supabase
      .from('profile_portfolio')
      .delete()
      .eq('id', portfolioId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!data) throw new ResponseError(404, 'Работа не найдена')
    response.status(204).send()
  }),
)

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  if (error instanceof ResponseError) {
    response.status(error.statusCode).json({ error: error.message })
    return
  }

  if (error instanceof z.ZodError) {
    const firstIssue = error.issues[0]?.message
    response.status(400).json({
      error: firstIssue ?? 'Ошибка валидации',
      details: error.flatten(),
    })
    return
  }

  if (error instanceof Error) {
    response.status(500).json({ error: error.message })
    return
  }

  if (typeof error === 'object' && error !== null && 'message' in error && typeof (error as { message: unknown }).message === 'string') {
    response.status(500).json({ error: (error as { message: string }).message })
    return
  }

  response.status(500).json({ error: 'Неизвестная ошибка сервера' })
})

app.listen(env.PORT, () => {
  console.log(`API listening on :${env.PORT}`)
})
