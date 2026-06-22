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
} from '@laiza/shared'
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

const request = async <T>(path: string, options: RequestOptions = {}) => {
  const { data } = await supabase.auth.getSession()
  const accessToken = data.session?.access_token

  const response = await fetch(`${apiUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })

  if (response.status === 204) {
    return undefined as T
  }

  const payload = (await response.json()) as T & { error?: string }

  if (!response.ok) {
    throw new Error(payload.error ?? 'Request failed')
  }

  return payload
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
  deleteGoal: (id: string) => request<void>(`/api/goals/${id}`, { method: 'DELETE' }),
  listGoalSteps: (goalId: string) => request<{ items: GoalStep[] }>(`/api/goals/${goalId}/steps`),
  createGoalStep: (goalId: string, body: GoalStepPayload) =>
    request<{ item: GoalStep }>(`/api/goals/${goalId}/steps`, { method: 'POST', body }),
  updateGoalStep: (goalId: string, id: string, body: GoalStepUpdate) =>
    request<{ item: GoalStep }>(`/api/goals/${goalId}/steps/${id}`, { method: 'PATCH', body }),
  deleteGoalStep: (goalId: string, id: string) =>
    request<void>(`/api/goals/${goalId}/steps/${id}`, { method: 'DELETE' }),
}
