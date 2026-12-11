import 'dotenv/config'
import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import helmet from 'helmet'
import {
  authCredentialsSchema,
  goalPayloadSchema,
  goalStepPayloadSchema,
  goalStepUpdateSchema,
  goalUpdateSchema,
  projectPayloadSchema,
  projectUpdateSchema,
  scheduleEntryPayloadSchema,
  scheduleEntryUpdateSchema,
  scheduleFilterSchema,
  taskPayloadSchema,
  taskUpdateSchema,
  tasksFilterSchema,
  type AuthCredentials,
  type GoalPayload,
  type GoalStepPayload,
  type GoalStepUpdate,
  type GoalUpdate,
  type ProjectPayload,
  type ProjectUpdate,
  type ScheduleEntryPayload,
  type ScheduleEntryUpdate,
  type TaskPayload,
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
  description: string | null
  payment_type: 'hourly' | 'fixed' | 'none'
  hourly_rate: number | null
  fixed_amount: number | null
  color: string
  status: 'active' | 'paused' | 'completed' | 'archived'
  created_at: string
  updated_at: string
}

type DbTask = {
  id: string
  user_id: string
  project_id: string
  title: string
  description: string | null
  start_at: string | null
  end_at: string | null
  payment_amount: number
  planned_minutes: number | null
  status: 'todo' | 'in_progress' | 'done' | 'cancelled'
  created_at: string
  updated_at: string
}

type DbScheduleEntry = {
  id: string
  user_id: string
  entry_date: string
  content: string
  task_id: string | null
  status: 'not_started' | 'in_progress' | 'done'
  planned_minutes: number | null
  sort_order: number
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
  'id,user_id,name,description,payment_type,hourly_rate,fixed_amount,color,status,created_at,updated_at'
const taskColumns =
  'id,user_id,project_id,title,description,start_at,end_at,payment_amount,planned_minutes,status,created_at,updated_at'
const scheduleColumns = 'id,user_id,entry_date,content,task_id,status,planned_minutes,sort_order,created_at,updated_at'
const goalColumns = 'id,user_id,title,description,target_date,status,sort_order,created_at,updated_at'
const goalStepColumns = 'id,goal_id,parent_step_id,title,description,start_at,end_at,status,sort_order,created_at,updated_at'

const mapProject = (row: DbProject) => ({
  id: row.id,
  userId: row.user_id,
  name: row.name,
  description: row.description,
  paymentType: row.payment_type,
  hourlyRate: row.hourly_rate,
  fixedAmount: row.fixed_amount,
  color: row.color,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapTask = (row: DbTask) => ({
  id: row.id,
  userId: row.user_id,
  projectId: row.project_id,
  title: row.title,
  description: row.description,
  startAt: row.start_at,
  endAt: row.end_at,
  paymentAmount: row.payment_amount,
  plannedMinutes: row.planned_minutes,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapScheduleEntry = (row: DbScheduleEntry) => ({
  id: row.id,
  userId: row.user_id,
  entryDate: row.entry_date,
  content: row.content,
  taskId: row.task_id,
  status: row.status,
  plannedMinutes: row.planned_minutes,
  sortOrder: row.sort_order,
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
    response.status(401).json({ error: 'Missing bearer token' })
    return
  }

  const user = await resolveUserFromToken(token)

  if (!user) {
    response.status(401).json({ error: 'Invalid session token' })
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
    throw new ResponseError(404, 'Project not found')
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
    throw new ResponseError(404, 'Task not found')
  }

  return data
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
    throw new ResponseError(404, 'Goal not found')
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
    throw new ResponseError(404, 'Goal step not found')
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
    throw new ResponseError(404, 'Schedule entry not found')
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

app.get('/api/health', (_request, response) => {
  response.json({ ok: true })
})

app.post(
  '/api/auth/sign-in',
  asyncHandler(async (request, response) => {
    const credentials = parseBody<AuthCredentials>(authCredentialsSchema, request.body)
    const { data, error } = await supabase.auth.signInWithPassword(credentials)

    if (error || !data.session || !data.user) {
      response.status(401).json({ error: error?.message ?? 'Unable to sign in' })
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
        description: payload.description ?? null,
        payment_type: payload.paymentType,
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
    if (payload.description !== undefined) update.description = payload.description ?? null
    if (payload.paymentType !== undefined) update.payment_type = payload.paymentType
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
      throw new ResponseError(404, 'Project not found')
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
      throw new ResponseError(404, 'Project not found')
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

    const { data, error } = await query.order('start_at', { ascending: true })

    if (error) {
      throw error
    }

    const items = (data as DbTask[]).filter((item) => (filters.archived ? true : item.status !== 'cancelled')).map(mapTask)
    response.json({ items })
  }),
)

app.post(
  '/api/tasks',
  asyncHandler(async (request, response) => {
    const userId = (request as AuthedRequest).user.id
    const payload = parseBody<TaskPayload>(taskPayloadSchema, request.body)

    await requireProject(userId, payload.projectId)

    const { data, error } = await supabase
      .from('tasks')
      .insert({
        user_id: userId,
        project_id: payload.projectId,
        title: payload.title,
        description: payload.description ?? null,
        start_at: payload.startAt,
        end_at: payload.endAt,
        payment_amount: payload.paymentAmount,
        planned_minutes: payload.plannedMinutes ?? null,
        status: payload.status,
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

    const update: Record<string, unknown> = {}

    if (payload.projectId !== undefined) update.project_id = payload.projectId
    if (payload.title !== undefined) update.title = payload.title
    if (payload.description !== undefined) update.description = payload.description ?? null
    if (payload.startAt !== undefined) update.start_at = payload.startAt
    if (payload.endAt !== undefined) update.end_at = payload.endAt
    if (payload.paymentAmount !== undefined) update.payment_amount = payload.paymentAmount
    if (payload.plannedMinutes !== undefined) update.planned_minutes = payload.plannedMinutes
    if (payload.status !== undefined) update.status = payload.status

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
      throw new ResponseError(404, 'Task not found')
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
      throw new ResponseError(404, 'Task not found')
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
      .gte('entry_date', filters.from)
      .lte('entry_date', filters.to)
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
        content: payload.content,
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
    if (payload.content !== undefined) update.content = payload.content
    if (payload.taskId !== undefined) update.task_id = payload.taskId
    if (payload.status !== undefined) update.status = payload.status
    if (payload.plannedMinutes !== undefined) update.planned_minutes = payload.plannedMinutes
    if (payload.sortOrder !== undefined) update.sort_order = payload.sortOrder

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
      throw new ResponseError(404, 'Schedule entry not found')
    }

    response.json({ item: mapScheduleEntry(data) })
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
      throw new ResponseError(404, 'Schedule entry not found')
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
      throw new ResponseError(404, 'Goal not found')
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
      throw new ResponseError(404, 'Goal not found')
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
      throw new ResponseError(404, 'Goal not found')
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
        throw new ResponseError(400, 'Substeps cannot be nested more than one level')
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
        throw new ResponseError(400, 'Step cannot be its own parent')
      }
      const parentStep = await requireGoalStep(goalId, payload.parentStepId)
      if (parentStep.parent_step_id !== null) {
        throw new ResponseError(400, 'Substeps cannot be nested more than one level')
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
      throw new ResponseError(404, 'Goal step not found')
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
      throw new ResponseError(404, 'Goal step not found')
    }

    response.status(204).send()
  }),
)

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  if (error instanceof ResponseError) {
    response.status(error.statusCode).json({ error: error.message })
    return
  }

  if (error instanceof z.ZodError) {
    response.status(400).json({
      error: 'Validation error',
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

  response.status(500).json({ error: 'Unknown server error' })
})

app.listen(env.PORT, () => {
  console.log(`API listening on :${env.PORT}`)
})
