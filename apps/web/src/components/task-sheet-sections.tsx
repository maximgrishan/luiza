import type { ScheduleEntry, Task, TaskStatus } from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { ru } from 'date-fns/locale'
import { CheckCircle2, ChevronDown, Circle, Pause, Pencil, Play, PlusCircle, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { cn, toIsoDateTime } from '../lib/utils'
import { DatePicker } from './form-controls'
import { Button, Input } from './ui'

const localTimerStartMs = new Map<string, number>()
let localTimerEpoch = 0
const localTimerListeners = new Set<() => void>()

const bumpLocalTimerEpoch = () => {
  localTimerEpoch += 1
  localTimerListeners.forEach((listener) => listener())
}

const useLocalTimerEpoch = () => {
  const [epoch, setEpoch] = useState(localTimerEpoch)
  useEffect(() => {
    const listener = () => setEpoch(localTimerEpoch)
    localTimerListeners.add(listener)
    return () => {
      localTimerListeners.delete(listener)
    }
  }, [])
  return epoch
}

export const registerLocalTimerStart = (taskId: string, startedMs = Date.now()) => {
  localTimerStartMs.set(taskId, startedMs)
  bumpLocalTimerEpoch()
}

export const clearLocalTimerStart = (taskId: string) => {
  localTimerStartMs.delete(taskId)
  bumpLocalTimerEpoch()
}

export const clearAllLocalTimerStarts = () => {
  localTimerStartMs.clear()
  bumpLocalTimerEpoch()
}

export const isLocalTimerRunning = (id: string) => localTimerStartMs.has(id)

export const getElapsedSecondsSnapshot = (taskId: string, timerStartedAt: string | null | undefined, nowMs = Date.now()) => {
  const localStart = localTimerStartMs.get(taskId)
  const startMs = localStart ?? (timerStartedAt ? Date.parse(timerStartedAt) : NaN)
  if (!Number.isFinite(startMs)) return 0
  return Math.max(0, Math.floor((nowMs - startMs) / 1000))
}

export const useLiveElapsedSeconds = (taskId: string | undefined, timerStartedAt: string | null | undefined) => {
  const [now, setNow] = useState(() => Date.now())
  useLocalTimerEpoch()
  const isActive = Boolean(taskId && (timerStartedAt || localTimerStartMs.has(taskId)))

  useEffect(() => {
    if (!isActive || !taskId) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [isActive, taskId, timerStartedAt])

  if (!isActive || !taskId) return 0
  return getElapsedSecondsSnapshot(taskId, timerStartedAt, now)
}

export const formatTimerClock = (totalSeconds: number) => {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  return [hours, mins, secs].map((n) => String(n).padStart(2, '0')).join(':')
}

export const formatDurationVerbose = (totalSeconds: number) => {
  const safe = Math.max(0, Math.floor(totalSeconds))
  if (safe === 0) return '0 сек'
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const parts: string[] = []
  if (hours > 0) parts.push(`${hours} ч`)
  if (mins > 0) parts.push(`${mins} мин`)
  if (secs > 0) parts.push(`${secs} сек`)
  return parts.join(' ')
}

export const formatDurationCompact = (totalSeconds: number) => {
  const safe = Math.max(0, Math.floor(totalSeconds))
  if (safe === 0) return '0с'
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const parts: string[] = []
  if (hours > 0) parts.push(`${hours}ч`)
  if (mins > 0) parts.push(`${mins}м`)
  if (secs > 0) parts.push(`${secs}с`)
  return parts.join(' ')
}

export const computeTaskEarnedAmount = (task: Task, activeElapsedSeconds = 0) => {
  if (task.paymentType === 'fixed') return task.paymentAmount
  if (task.paymentType === 'hourly') {
    const totalSeconds = task.trackedSeconds + activeElapsedSeconds
    return (totalSeconds / 3600) * (task.hourlyRate ?? 0)
  }
  return 0
}

export const TaskTopActionBar = ({
  task,
  isDone,
  onToggleDone,
  onStartTimer,
  onStopTimer,
}: {
  task: { id: string; timerStartedAt: string | null }
  isDone: boolean
  onToggleDone: () => void
  onStartTimer: () => void
  onStopTimer: () => void
}) => {
  const elapsed = useLiveElapsedSeconds(task.id, task.timerStartedAt)
  const isRunning = Boolean(task.timerStartedAt) || localTimerStartMs.has(task.id)

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onToggleDone}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors',
          isDone
            ? 'bg-chart-2/15 text-[color-mix(in_oklch,var(--chart-2)_70%,black)] hover:bg-chart-2/25 dark:text-chart-2'
            : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        )}
      >
        {isDone ? <CheckCircle2 className="size-3.5" /> : <Circle className="size-3.5" />}
        <span>{isDone ? 'Выполнено' : 'Выполнить'}</span>
      </button>

      <button
        type="button"
        onClick={isRunning ? onStopTimer : onStartTimer}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium tabular-nums transition-colors',
          isRunning
            ? 'bg-foreground font-mono text-background hover:bg-foreground/90'
            : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        )}
      >
        {isRunning ? (
          <>
            <Pause className="size-3 fill-current" />
            <span>{formatTimerClock(elapsed)}</span>
          </>
        ) : (
          <>
            <Play className="size-3.5 fill-current" />
            <span>Старт</span>
          </>
        )}
      </button>
    </div>
  )
}

export const TaskSubtasksSection = ({
  subtasks,
  draftSubtasks,
  isNewTask,
  onAddSubtask,
  onToggleSubtask,
  onOpenSubtask,
  onDeleteSubtask,
  onRemoveDraftSubtask,
}: {
  subtasks: Task[]
  draftSubtasks?: string[]
  isNewTask: boolean
  onAddSubtask: (title: string) => Promise<void> | void
  onToggleSubtask?: (subtask: Task) => void
  onOpenSubtask?: (subtask: Task) => void
  onDeleteSubtask?: (subtaskId: string) => void
  onRemoveDraftSubtask?: (index: number) => void
}) => {
  const [expanded, setExpanded] = useState(true)
  const [newTitle, setNewTitle] = useState('')
  const [isAdding, setIsAdding] = useState(false)

  const totalCount = isNewTask ? (draftSubtasks?.length ?? 0) : subtasks.length
  const doneCount = isNewTask ? 0 : subtasks.filter((item) => item.status === 'done').length

  const submitNew = async () => {
    const trimmed = newTitle.trim()
    if (!trimmed || isAdding) return
    setIsAdding(true)
    try {
      await onAddSubtask(trimmed)
      setNewTitle('')
    } finally {
      setIsAdding(false)
    }
  }

  return (
    <div className="border-t border-border pt-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-2 py-1 text-left text-sm font-medium text-foreground"
      >
        <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', !expanded && '-rotate-90')} />
        <span>Подзадачи</span>
        <span className="text-xs font-normal text-muted-foreground">
          {doneCount}/{totalCount}
        </span>
      </button>

      {expanded ? (
        <div className="mt-1.5 space-y-0.5">
          {isNewTask
            ? (draftSubtasks ?? []).map((title, index) => (
                <div key={`${title}-${index}`} className="group flex min-h-8 items-center gap-2.5 rounded-md px-1.5 py-1 text-sm hover:bg-muted/40">
                  <Circle className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{title}</span>
                  {onRemoveDraftSubtask ? (
                    <button
                      type="button"
                      onClick={() => onRemoveDraftSubtask(index)}
                      className="rounded p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              ))
            : subtasks.map((subtask) => (
                <div key={subtask.id} className="group flex min-h-8 items-center gap-2.5 rounded-md px-1.5 py-1 text-sm hover:bg-muted/40">
                  <button
                    type="button"
                    onClick={() => onToggleSubtask?.(subtask)}
                    className="flex size-4 shrink-0 items-center justify-center text-muted-foreground"
                  >
                    {subtask.status === 'done' ? <CheckCircle2 className="size-4 text-primary" /> : <Circle className="size-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSubtask?.(subtask)}
                    className={cn(
                      'min-w-0 flex-1 truncate text-left transition-colors hover:text-foreground/75',
                      subtask.status === 'done' && 'text-muted-foreground line-through',
                    )}
                  >
                    {subtask.title}
                  </button>
                  {subtask.trackedSeconds > 0 ? (
                    <span className="shrink-0 text-xs text-muted-foreground">{formatDurationCompact(subtask.trackedSeconds)}</span>
                  ) : null}
                  {onDeleteSubtask ? (
                    <button
                      type="button"
                      onClick={() => onDeleteSubtask(subtask.id)}
                      className="rounded p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground"
                      title="Удалить подзадачу"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}

          <div className="flex h-8 items-center gap-2.5 px-1.5">
            <PlusCircle className="size-4 shrink-0 text-muted-foreground/70" />
            <input
              type="text"
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void submitNew()
                }
              }}
              placeholder="Новая подзадача…"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
            />
            <Button
              type="button"
              variant="secondary"
              size="xs"
              loading={isAdding}
              onClick={() => void submitNew()}
              className={cn(!newTitle.trim() && 'pointer-events-none invisible')}
            >
              Добавить
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

type TimeFormState = {
  id: string | null
  entryDate: string
  hours: number
  minutes: number
  seconds: number
  note: string
}

const emptyTimeForm = (): TimeFormState => ({
  id: null,
  entryDate: format(new Date(), 'yyyy-MM-dd'),
  hours: 0,
  minutes: 0,
  seconds: 0,
  note: '',
})

type TimeEntryLike = {
  id: string
  startedAt: string
  endedAt: string | null
  durationSeconds: number
  note: string | null
}

const TimeEntriesSection = ({
  entity,
  queryKey,
  listEntries,
  createEntryApi,
  updateEntryApi,
  deleteEntryApi,
  onSyncTrackedSeconds,
}: {
  entity: { id: string; trackedSeconds: number; timerStartedAt: string | null }
  queryKey: readonly unknown[]
  listEntries: () => Promise<{ items: TimeEntryLike[] }>
  createEntryApi: (payload: { startedAt: string; durationSeconds: number; note: string | null }) => Promise<{ item: TimeEntryLike }>
  updateEntryApi: (
    id: string,
    payload: { startedAt: string; durationSeconds: number; note: string | null },
  ) => Promise<{ item: TimeEntryLike }>
  deleteEntryApi: (id: string) => Promise<void>
  onSyncTrackedSeconds: (exactTrackedSeconds: number) => void
}) => {
  const queryClient = useQueryClient()
  const [expanded, setExpanded] = useState(() => entity.trackedSeconds > 0 || Boolean(entity.timerStartedAt))
  const [editingForm, setEditingForm] = useState<TimeFormState | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const liveElapsed = useLiveElapsedSeconds(entity.id, entity.timerStartedAt)

  const entriesQuery = useQuery({
    queryKey,
    queryFn: listEntries,
    enabled: expanded,
    staleTime: 0,
  })

  const completedEntries = useMemo(
    () => (entriesQuery.data?.items ?? []).filter((entry) => entry.endedAt !== null),
    [entriesQuery.data?.items],
  )

  const completedSum = useMemo(
    () => completedEntries.reduce((sum, entry) => sum + entry.durationSeconds, 0),
    [completedEntries],
  )

  useEffect(() => {
    if (entriesQuery.isSuccess && completedSum !== entity.trackedSeconds) {
      onSyncTrackedSeconds(completedSum)
    }
  }, [completedSum, entriesQuery.isSuccess, onSyncTrackedSeconds, entity.trackedSeconds])

  const baseSeconds = entriesQuery.isSuccess ? completedSum : entity.trackedSeconds
  const totalSeconds = baseSeconds + liveElapsed

  const createEntry = useMutation({
    mutationFn: (payload: { startedAt: string; durationSeconds: number; note: string | null }) => createEntryApi(payload),
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: TimeEntryLike[] }>(queryKey, (old) =>
        old ? { items: [item, ...old.items] } : { items: [item] },
      )
      setEditingForm(null)
      setFormError(null)
    },
  })

  const updateEntry = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { startedAt: string; durationSeconds: number; note: string | null } }) =>
      updateEntryApi(id, payload),
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: TimeEntryLike[] }>(queryKey, (old) =>
        old ? { items: old.items.map((e) => (e.id === item.id ? item : e)) } : old,
      )
      setEditingForm(null)
      setFormError(null)
    },
  })

  const deleteEntry = useMutation({
    mutationFn: ({ id }: { id: string }) => deleteEntryApi(id),
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey })
      const snapshot = queryClient.getQueryData<{ items: TimeEntryLike[] }>(queryKey)
      queryClient.setQueryData<{ items: TimeEntryLike[] }>(queryKey, (old) =>
        old ? { items: old.items.filter((e) => e.id !== id) } : old,
      )
      return { snapshot }
    },
    onError: (_err, _vars, context) => {
      if (context?.snapshot !== undefined) {
        queryClient.setQueryData(queryKey, context.snapshot)
      }
    },
  })

  const openEdit = (entry: TimeEntryLike) => {
    const h = Math.floor(entry.durationSeconds / 3600)
    const m = Math.floor((entry.durationSeconds % 3600) / 60)
    const s = entry.durationSeconds % 60
    setEditingForm({
      id: entry.id,
      entryDate: format(parseISO(entry.startedAt), 'yyyy-MM-dd'),
      hours: h,
      minutes: m,
      seconds: s,
      note: entry.note ?? '',
    })
    setFormError(null)
    setExpanded(true)
  }

  const handleSaveForm = () => {
    if (!editingForm) return
    const h = Math.max(0, Math.floor(editingForm.hours || 0))
    const m = Math.max(0, Math.min(59, Math.floor(editingForm.minutes || 0)))
    const s = Math.max(0, Math.min(59, Math.floor(editingForm.seconds || 0)))
    const durationSeconds = h * 3600 + m * 60 + s
    if (durationSeconds <= 0) {
      setFormError('Укажите время больше 0')
      return
    }

    const startedAt = toIsoDateTime(editingForm.entryDate || format(new Date(), 'yyyy-MM-dd'))
    const note = editingForm.note.trim() || null

    if (editingForm.id) {
      updateEntry.mutate({
        id: editingForm.id,
        payload: { startedAt, durationSeconds, note },
      })
    } else {
      createEntry.mutate({ startedAt, durationSeconds, note })
    }
  }

  return (
    <div className="border-t border-border pt-3">
      <div className="flex items-center justify-between py-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-left text-sm font-medium text-foreground"
        >
          <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', !expanded && '-rotate-90')} />
          <span>Время</span>
          <span className="text-xs font-normal tabular-nums text-muted-foreground">
            {formatDurationVerbose(totalSeconds)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setEditingForm(emptyTimeForm())
            setFormError(null)
            setExpanded(true)
          }}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <PlusCircle className="size-3.5" />
          <span>Добавить</span>
        </button>
      </div>

      {expanded ? (
        <div className="mt-2 space-y-2">
          {editingForm ? (
            <div className="space-y-2.5 rounded-lg bg-muted/40 p-3">
              <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[8.5rem_1fr_1fr_1fr]">
                <div className="space-y-1">
                  <span className="block text-xs text-muted-foreground">Дата</span>
                  <DatePicker
                    value={editingForm.entryDate}
                    onChange={(value) => setEditingForm((prev) => (prev ? { ...prev, entryDate: value } : prev))}
                  />
                </div>
                <label className="space-y-1">
                  <span className="block text-xs text-muted-foreground">Часы</span>
                  <Input
                    type="number"
                    min={0}
                    placeholder="0"
                    className="h-9 w-full bg-background"
                    value={editingForm.hours === 0 ? '' : editingForm.hours}
                    onChange={(e) =>
                      setEditingForm((prev) => (prev ? { ...prev, hours: e.target.value === '' ? 0 : Number(e.target.value) } : prev))
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs text-muted-foreground">Минуты</span>
                  <Input
                    type="number"
                    min={0}
                    max={59}
                    placeholder="0"
                    className="h-9 w-full bg-background"
                    value={editingForm.minutes === 0 ? '' : editingForm.minutes}
                    onChange={(e) =>
                      setEditingForm((prev) => (prev ? { ...prev, minutes: e.target.value === '' ? 0 : Number(e.target.value) } : prev))
                    }
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs text-muted-foreground">Секунды</span>
                  <Input
                    type="number"
                    min={0}
                    max={59}
                    placeholder="0"
                    className="h-9 w-full bg-background"
                    value={editingForm.seconds === 0 ? '' : editingForm.seconds}
                    onChange={(e) =>
                      setEditingForm((prev) => (prev ? { ...prev, seconds: e.target.value === '' ? 0 : Number(e.target.value) } : prev))
                    }
                  />
                </label>
              </div>
              <Input
                placeholder="Комментарий (необязательно)"
                value={editingForm.note}
                onChange={(e) => setEditingForm((prev) => (prev ? { ...prev, note: e.target.value } : prev))}
                className="h-8 bg-background text-xs"
              />
              {formError ? <p className="text-xs text-destructive">{formError}</p> : null}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => {
                    setEditingForm(null)
                    setFormError(null)
                  }}
                >
                  Отмена
                </Button>
                <Button
                  type="button"
                  size="xs"
                  loading={createEntry.isPending || updateEntry.isPending}
                  onClick={handleSaveForm}
                >
                  {editingForm.id ? 'Сохранить' : 'Добавить'}
                </Button>
              </div>
            </div>
          ) : null}

          {entity.timerStartedAt ? (
            <div className="flex items-center justify-between gap-3 rounded-md bg-muted/60 px-2 py-1.5 text-xs">
              <span className="font-medium text-foreground">Сейчас идёт отсчёт</span>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono font-medium tabular-nums text-foreground">{formatDurationCompact(liveElapsed)}</span>
                <div className="w-[42px]" aria-hidden="true" />
              </div>
            </div>
          ) : null}

          {completedEntries.length === 0 && !entity.timerStartedAt && !editingForm ? (
            <div className="px-1.5 py-1.5 text-xs text-muted-foreground">Записей времени пока нет</div>
          ) : (
            <div className="divide-y divide-border/60">
              {completedEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="group flex items-center justify-between gap-3 rounded-md px-1.5 py-1.5 text-xs hover:bg-muted/40"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="shrink-0 text-muted-foreground">
                      {format(parseISO(entry.startedAt), 'd MMM yyyy', { locale: ru }).replace(/\./g, '')}
                    </span>
                    {entry.note ? <span className="truncate text-foreground/80">{entry.note}</span> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums font-medium text-foreground">
                      {formatDurationCompact(entry.durationSeconds)}
                    </span>
                    <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => openEdit(entry)}
                        className="rounded p-1 text-muted-foreground hover:text-foreground"
                        title="Изменить запись"
                      >
                        <Pencil className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEntry.mutate({ id: entry.id })}
                        className="rounded p-1 text-muted-foreground hover:text-foreground"
                        title="Удалить запись"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

export const TaskTimeSection = ({
  task,
  onSyncTrackedSeconds,
}: {
  task: Task
  onSyncTrackedSeconds: (exactTrackedSeconds: number) => void
}) => (
  <TimeEntriesSection
    entity={task}
    queryKey={['task-time-entries', task.id]}
    listEntries={() => api.listTaskTimeEntries(task.id)}
    createEntryApi={(payload) => api.createTaskTimeEntry(task.id, payload)}
    updateEntryApi={(id, payload) => api.updateTaskTimeEntry(task.id, id, payload)}
    deleteEntryApi={(id) => api.deleteTaskTimeEntry(task.id, id)}
    onSyncTrackedSeconds={onSyncTrackedSeconds}
  />
)

export const ScheduleTimeSection = ({
  entry,
  onSyncTrackedSeconds,
}: {
  entry: ScheduleEntry
  onSyncTrackedSeconds: (exactTrackedSeconds: number) => void
}) => (
  <TimeEntriesSection
    entity={entry}
    queryKey={['schedule-time-entries', entry.id]}
    listEntries={() => api.listScheduleTimeEntries(entry.id)}
    createEntryApi={(payload) => api.createScheduleTimeEntry(entry.id, payload)}
    updateEntryApi={(id, payload) => api.updateScheduleTimeEntry(entry.id, id, payload)}
    deleteEntryApi={(id) => api.deleteScheduleTimeEntry(entry.id, id)}
    onSyncTrackedSeconds={onSyncTrackedSeconds}
  />
)

export const getNextToggleTaskStatus = (status: TaskStatus): TaskStatus => (status === 'done' ? 'todo' : 'done')
