import type {
  ActiveTimerInfo,
  AuthCredentials,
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
  ScheduleTimeEntry,
  ScheduleTimeEntryPayload,
  ScheduleTimeEntryUpdate,
  Task,
  TaskPayload,
  TaskTimeEntry,
  TaskTimeEntryPayload,
  TaskTimeEntryUpdate,
  TaskUpdate,
  Note,
  NoteItem,
  NoteItemPayload,
  NoteItemUpdate,
  NotePayload,
  NoteTag,
  NoteTagPayload,
  NoteTagUpdate,
  NoteUpdate,
  Profile,
  ProfileBundle,
  ProfileExperience,
  ProfileExperiencePayload,
  ProfileExperienceUpdate,
  ProfilePortfolioItem,
  ProfilePortfolioPayload,
  ProfilePortfolioUpdate,
  ProfileUpdate,
} from '@luiza/shared'
import { type AuthSession, readSession, subscribeSession, writeSession } from './supabase'

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

type RequestOptions = {
  method?: HttpMethod
  body?: unknown
}

const request = async <T>(path: string, options: RequestOptions = {}, allowRefresh = true): Promise<T> => {
  const accessToken = await getAccessToken()

  const response = await fetch(path, {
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

    writeSession(null)
  }

  if (response.status === 204) {
    return undefined as T
  }

  const payload = (await response.json()) as T & { error?: string }

  if (!response.ok) {
    const error = new Error(payload.error ?? 'Ошибка запроса') as Error & { status?: number }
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

subscribeSession((session) => {
  setCachedSession(session)
})

const refreshAccessToken = async (): Promise<string | null> => {
  if (refreshInFlight) {
    return refreshInFlight
  }

  refreshInFlight = (async () => {
    const current = readSession()
    if (!current?.refresh_token) {
      writeSession(null)
      return null
    }

    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: current.refresh_token }),
    })
    const payload = (await response.json()) as { session?: AuthSession; error?: string }

    if (!response.ok || !payload.session) {
      writeSession(null)
      return null
    }

    writeSession(payload.session)
    return payload.session.access_token
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}

const getAccessToken = async () => {
  if (cachedToken && cachedTokenExpiresAt - Date.now() > 60_000) {
    return cachedToken
  }

  const session = readSession()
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
  signIn: async (body: AuthCredentials) => {
    const response = await fetch('/api/auth/sign-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const payload = (await response.json()) as { session?: AuthSession; error?: string }
    if (!response.ok || !payload.session) {
      throw new Error(payload.error ?? 'Не удалось войти')
    }
    writeSession(payload.session)
    return payload.session
  },
  signOut: () => {
    writeSession(null)
  },
  getMe: () => request<{ user: { id: string; email: string | null } }>('/api/me'),
  getActiveTimer: () => request<{ active: ActiveTimerInfo | null }>('/api/timer/active'),
  uploadImage: async (file: Blob, allowRefresh = true): Promise<{ url: string }> => {
    const accessToken = await getAccessToken()
    const response = await fetch('/api/uploads/image', {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'image/png',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: file,
    })

    if (response.status === 401 && allowRefresh) {
      cachedToken = null
      cachedTokenExpiresAt = 0
      const refreshedToken = await refreshAccessToken()
      if (refreshedToken) {
        return api.uploadImage(file, false)
      }
      writeSession(null)
    }

    const payload = (await response.json()) as { url?: string; error?: string }
    if (!response.ok || !payload.url) {
      throw new Error(payload.error ?? 'Не удалось загрузить изображение')
    }
    return { url: payload.url }
  },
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
  listTaskTimeEntries: (taskId: string) =>
    request<{ items: TaskTimeEntry[] }>(`/api/tasks/${taskId}/time-entries`),
  startTaskTimer: (taskId: string) =>
    request<{ item: TaskTimeEntry; stoppedEntries: TaskTimeEntry[] }>(`/api/tasks/${taskId}/timer/start`, {
      method: 'POST',
    }),
  stopTaskTimer: (taskId: string) =>
    request<{ item: TaskTimeEntry }>(`/api/tasks/${taskId}/timer/stop`, { method: 'POST' }),
  createTaskTimeEntry: (taskId: string, body: TaskTimeEntryPayload) =>
    request<{ item: TaskTimeEntry }>(`/api/tasks/${taskId}/time-entries`, { method: 'POST', body }),
  updateTaskTimeEntry: (taskId: string, id: string, body: TaskTimeEntryUpdate) =>
    request<{ item: TaskTimeEntry }>(`/api/tasks/${taskId}/time-entries/${id}`, { method: 'PATCH', body }),
  deleteTaskTimeEntry: (taskId: string, id: string) =>
    request<void>(`/api/tasks/${taskId}/time-entries/${id}`, { method: 'DELETE' }),
  listSchedule: (from: string, to: string) =>
    request<{ items: ScheduleEntry[] }>(`/api/schedule?from=${from}&to=${to}`),
  createScheduleEntry: (body: ScheduleEntryPayload) =>
    request<{ item: ScheduleEntry }>('/api/schedule', { method: 'POST', body }),
  updateScheduleEntry: (id: string, body: ScheduleEntryUpdate) =>
    request<{ item: ScheduleEntry }>(`/api/schedule/${id}`, { method: 'PATCH', body }),
  deleteScheduleEntry: (id: string) => request<void>(`/api/schedule/${id}`, { method: 'DELETE' }),
  cleanupScheduleBefore: (before: string) =>
    request<{ deletedCount: number }>(`/api/schedule/cleanup?before=${before}`, { method: 'DELETE' }),
  listScheduleTimeEntries: (entryId: string) =>
    request<{ items: ScheduleTimeEntry[] }>(`/api/schedule/${entryId}/time-entries`),
  startScheduleTimer: (entryId: string) =>
    request<{ item: ScheduleTimeEntry; stoppedEntries: ScheduleTimeEntry[] }>(`/api/schedule/${entryId}/timer/start`, {
      method: 'POST',
    }),
  stopScheduleTimer: (entryId: string) =>
    request<{ item: ScheduleTimeEntry }>(`/api/schedule/${entryId}/timer/stop`, { method: 'POST' }),
  createScheduleTimeEntry: (entryId: string, body: ScheduleTimeEntryPayload) =>
    request<{ item: ScheduleTimeEntry }>(`/api/schedule/${entryId}/time-entries`, { method: 'POST', body }),
  updateScheduleTimeEntry: (entryId: string, id: string, body: ScheduleTimeEntryUpdate) =>
    request<{ item: ScheduleTimeEntry }>(`/api/schedule/${entryId}/time-entries/${id}`, { method: 'PATCH', body }),
  deleteScheduleTimeEntry: (entryId: string, id: string) =>
    request<void>(`/api/schedule/${entryId}/time-entries/${id}`, { method: 'DELETE' }),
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
  listNotes: (archived = false) =>
    request<{ items: Note[] }>(`/api/notes?archived=${archived ? 'true' : 'false'}`),
  createNote: (body: NotePayload) => request<{ item: Note }>('/api/notes', { method: 'POST', body }),
  updateNote: (id: string, body: NoteUpdate) => request<{ item: Note }>(`/api/notes/${id}`, { method: 'PATCH', body }),
  deleteNote: (id: string, permanent = false) =>
    request<void>(`/api/notes/${id}${permanent ? '?permanent=true' : ''}`, { method: 'DELETE' }),
  restoreNote: (id: string) => request<{ item: Note }>(`/api/notes/${id}/restore`, { method: 'POST' }),
  setNoteTags: (id: string, tagIds: string[]) =>
    request<{ item: Note }>(`/api/notes/${id}/tags`, { method: 'PUT', body: { tagIds } }),
  createNoteItem: (noteId: string, body: NoteItemPayload) =>
    request<{ item: NoteItem }>(`/api/notes/${noteId}/items`, { method: 'POST', body }),
  updateNoteItem: (noteId: string, id: string, body: NoteItemUpdate) =>
    request<{ item: NoteItem }>(`/api/notes/${noteId}/items/${id}`, { method: 'PATCH', body }),
  deleteNoteItem: (noteId: string, id: string) =>
    request<void>(`/api/notes/${noteId}/items/${id}`, { method: 'DELETE' }),
  listNoteTags: () => request<{ items: NoteTag[] }>('/api/note-tags'),
  createNoteTag: (body: NoteTagPayload) => request<{ item: NoteTag }>('/api/note-tags', { method: 'POST', body }),
  updateNoteTag: (id: string, body: NoteTagUpdate) =>
    request<{ item: NoteTag }>(`/api/note-tags/${id}`, { method: 'PATCH', body }),
  deleteNoteTag: (id: string) => request<void>(`/api/note-tags/${id}`, { method: 'DELETE' }),
  getProfile: () => request<ProfileBundle>('/api/profile'),
  updateProfile: (body: ProfileUpdate) => request<{ profile: Profile }>('/api/profile', { method: 'PATCH', body }),
  createProfileExperience: (body: ProfileExperiencePayload) =>
    request<{ item: ProfileExperience }>('/api/profile/experiences', { method: 'POST', body }),
  updateProfileExperience: (id: string, body: ProfileExperienceUpdate) =>
    request<{ item: ProfileExperience }>(`/api/profile/experiences/${id}`, { method: 'PATCH', body }),
  deleteProfileExperience: (id: string) => request<void>(`/api/profile/experiences/${id}`, { method: 'DELETE' }),
  createProfilePortfolioItem: (body: ProfilePortfolioPayload) =>
    request<{ item: ProfilePortfolioItem }>('/api/profile/portfolio', { method: 'POST', body }),
  updateProfilePortfolioItem: (id: string, body: ProfilePortfolioUpdate) =>
    request<{ item: ProfilePortfolioItem }>(`/api/profile/portfolio/${id}`, { method: 'PATCH', body }),
  deleteProfilePortfolioItem: (id: string) => request<void>(`/api/profile/portfolio/${id}`, { method: 'DELETE' }),
}
