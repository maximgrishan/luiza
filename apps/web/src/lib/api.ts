import type {
  Goal,
  GoalPayload,
  GoalStep,
  GoalStepPayload,
  GoalStepUpdate,
  GoalUpdate,
  Project,
  ProjectPayload,
  ProjectUpdate,
  ScheduleEntry,
  ScheduleEntryPayload,
  ScheduleEntryUpdate,
  Task,
  TaskPayload,
  TaskUpdate,
} from '@luiza/shared'
import { supabase } from './supabase'

const apiUrl = import.meta.env.VITE_API_URL

if (!apiUrl) {
  throw new Error('Missing VITE_API_URL')
}

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE'

type RequestOptions = {
  method?: HttpMethod
  body?: unknown
}

const request = async <T>(path: string, options: RequestOptions = {}, allowRefresh = true): Promise<T> => {
  const accessToken = await getAccessToken()

  const response = await fetch(`${apiUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })

  if (response.status === 401 && allowRefresh) {
    cachedToken = null
    cachedTokenExpiresAt = 0
    const refreshedToken = await refreshAccessToken()
    if (refreshedToken) {
      return request<T>(path, options, false)
    }

    await supabase.auth.signOut()
  }

  if (response.status === 204) {
    return undefined as T
  }

  const payload = (await response.json()) as T & { error?: string }

  if (!response.ok) {
    const error = new Error(payload.error ?? 'Request failed') as Error & { status?: number }
    error.status = response.status
    throw error
  }

  return payload
}

let cachedToken: string | null = null
let cachedTokenExpiresAt = 0
let refreshInFlight: Promise<string | null> | null = null

const setCachedSession = (session: { access_token: string; expires_at?: number } | null) => {
  cachedToken = session?.access_token ?? null
  cachedTokenExpiresAt = (session?.expires_at ?? 0) * 1000
}

supabase.auth.onAuthStateChange((_event, session) => {
  setCachedSession(session)
})

const refreshAccessToken = async (): Promise<string | null> => {
  if (refreshInFlight) {
    return refreshInFlight
  }

  refreshInFlight = (async () => {
    const { data } = await supabase.auth.refreshSession()
    setCachedSession(data.session)
    return data.session?.access_token ?? null
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}

const getAccessToken = async () => {
  if (cachedToken && cachedTokenExpiresAt - Date.now() > 60_000) {
    return cachedToken
  }

  const { data } = await supabase.auth.getSession()
  const session = data.session
  if (!session) {
    setCachedSession(null)
    return null
  }

  const expiresAt = (session.expires_at ?? 0) * 1000
  if (expiresAt - Date.now() > 60_000) {
    setCachedSession(session)
    return session.access_token
  }

  return refreshAccessToken()
}

export const api = {
  getMe: () => request<{ user: { id: string; email: string | null } }>('/api/me'),
  listProjects: (archived = false) =>
    request<{ items: Project[] }>(`/api/projects?archived=${archived ? 'true' : 'false'}`),
  createProject: (body: ProjectPayload) => request<{ item: Project }>('/api/projects', { method: 'POST', body }),
  updateProject: (id: string, body: ProjectUpdate) =>
    request<{ item: Project }>(`/api/projects/${id}`, { method: 'PATCH', body }),
  deleteProject: (id: string) => request<void>(`/api/projects/${id}`, { method: 'DELETE' }),
  listTasks: (query: URLSearchParams) => request<{ items: Task[] }>(`/api/tasks?${query.toString()}`),
  createTask: (body: TaskPayload) => request<{ item: Task }>('/api/tasks', { method: 'POST', body }),
  updateTask: (id: string, body: TaskUpdate) => request<{ item: Task }>(`/api/tasks/${id}`, { method: 'PATCH', body }),
  deleteTask: (id: string) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),
  listSchedule: (from: string, to: string) =>
    request<{ items: ScheduleEntry[] }>(`/api/schedule?from=${from}&to=${to}`),
  createScheduleEntry: (body: ScheduleEntryPayload) =>
    request<{ item: ScheduleEntry }>('/api/schedule', { method: 'POST', body }),
  updateScheduleEntry: (id: string, body: ScheduleEntryUpdate) =>
    request<{ item: ScheduleEntry }>(`/api/schedule/${id}`, { method: 'PATCH', body }),
  deleteScheduleEntry: (id: string) => request<void>(`/api/schedule/${id}`, { method: 'DELETE' }),
  listGoals: (archived = false) =>
    request<{ items: Goal[] }>(`/api/goals?archived=${archived ? 'true' : 'false'}`),
  getGoal: (id: string) => request<{ item: Goal }>(`/api/goals/${id}`),
  createGoal: (body: GoalPayload) => request<{ item: Goal }>('/api/goals', { method: 'POST', body }),
  updateGoal: (id: string, body: GoalUpdate) => request<{ item: Goal }>(`/api/goals/${id}`, { method: 'PATCH', body }),
  deleteGoal: (id: string, permanent = false) =>
    request<void>(`/api/goals/${id}${permanent ? '?permanent=true' : ''}`, { method: 'DELETE' }),
  restoreGoal: (id: string) => request<{ item: Goal }>(`/api/goals/${id}/restore`, { method: 'POST' }),
  listGoalSteps: (goalId: string) => request<{ items: GoalStep[] }>(`/api/goals/${goalId}/steps`),
  createGoalStep: (goalId: string, body: GoalStepPayload) =>
    request<{ item: GoalStep }>(`/api/goals/${goalId}/steps`, { method: 'POST', body }),
  updateGoalStep: (goalId: string, id: string, body: GoalStepUpdate) =>
    request<{ item: GoalStep }>(`/api/goals/${goalId}/steps/${id}`, { method: 'PATCH', body }),
  deleteGoalStep: (goalId: string, id: string) =>
    request<void>(`/api/goals/${goalId}/steps/${id}`, { method: 'DELETE' }),
}
