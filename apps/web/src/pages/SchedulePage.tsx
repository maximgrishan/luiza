import { zodResolver } from '@hookform/resolvers/zod'
import type {
  ActiveTimerInfo,
  Project,
  ScheduleEntry,
  ScheduleEntryPayload,
  ScheduleEntryUpdate,
  ScheduleTimeEntry,
  Task,
  TaskTimeEntry,
} from '@luiza/shared'
import { formatTaskCode, hasRichContent, scheduleEntryPayloadSchema, plainTextFromHtml, type ScheduleStatus } from '@luiza/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, addMonths, addWeeks, eachDayOfInterval, format, parseISO, subDays, subMonths, subWeeks } from 'date-fns'
import { Calendar, CircleDot, Clock3, Copy, GripVertical, ListTodo, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, Controller, useWatch } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { ScheduleDateTimePicker, SearchableSelect, Select } from '../components/form-controls'
import { InlineEstimatePopover, InlineStatusSelect, type StatusOption } from '../components/inline-controls'
import { PropertyRow, sheetFooterClass, sheetTitleClass } from '../components/property-row'
import { RichTextEditor } from '../components/rich-text-editor'
import {
  ScheduleTimeSection,
  TaskTimeSection,
  TaskTopActionBar,
  clearAllLocalTimerStarts,
  clearLocalTimerStart,
  formatDurationCompact,
  formatTimerClock,
  getElapsedSecondsSnapshot,
  isLocalTimerRunning,
  registerLocalTimerStart,
  useLiveElapsedSeconds,
} from '../components/task-sheet-sections'
import {
  Badge,
  Button,
  ConfirmDeleteDialog,
  Input,
  LoadingBlock,
  PageHeader,
  ProjectDot,
  SectionGroup,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../components/ui'
import { api } from '../lib/api'
import { scheduleStatusLabel } from '../lib/labels'
import { cn, buildMonthRange, buildWeekRange, formatDateLabel, formatRangeDate, formatRuDate } from '../lib/utils'

type ViewMode = 'day' | 'week' | 'month'

const ScheduleRowTimerChip = ({
  id,
  timerStartedAt,
  trackedSeconds,
  onStart,
  onStop,
}: {
  id: string
  timerStartedAt: string | null
  trackedSeconds: number
  onStart: () => void
  onStop: () => void
}) => {
  const elapsed = useLiveElapsedSeconds(id, timerStartedAt)
  const isRunning = Boolean(timerStartedAt) || isLocalTimerRunning(id)
  const totalSeconds = trackedSeconds + elapsed

  if (isRunning) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onStop()
        }}
        title="Поставить таймер на паузу"
        className="inline-flex h-6 items-center gap-1 rounded-full bg-chart-4/35 px-2 text-[12px] leading-none font-medium tabular-nums text-[color-mix(in_oklch,var(--chart-5)_48%,black)] transition-colors hover:bg-chart-4/45 dark:text-chart-4"
      >
        <Pause className="size-3 shrink-0 fill-current" />
        <span>{formatTimerClock(elapsed)}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onStart()
      }}
      title="Запустить трекер времени"
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[12px] leading-none tabular-nums text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground',
        totalSeconds === 0 && 'opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100',
      )}
    >
      <Play className="size-3 shrink-0 fill-current" />
      <span>{totalSeconds > 0 ? formatDurationCompact(totalSeconds) : 'Старт'}</span>
    </button>
  )
}

const scheduleStatusOptions: StatusOption<ScheduleStatus>[] = [
  { value: 'not_started', label: scheduleStatusLabel.not_started, tone: 'gray' },
  { value: 'in_progress', label: scheduleStatusLabel.in_progress, tone: 'yellow' },
  { value: 'done', label: scheduleStatusLabel.done, tone: 'green' },
]

const scheduleEntryFormSchema = z.object({
  entryDate: z.string().min(1, 'Выберите дату'),
  startTime: z.string().nullable().optional(),
  endTime: z.string().nullable().optional(),
  content: z.string().trim().min(1, 'Введите заголовок').max(240, 'Заголовок слишком длинный'),
  notes: z.string().max(32000, 'Текст слишком длинный').optional(),
  taskId: z.string().optional(),
  status: z.enum(['not_started', 'in_progress', 'done']),
  plannedHours: z.number().int().min(0),
  plannedMinutePart: z.number().int().min(0).max(59),
  sortOrder: z.number().int().optional(),
})

type ScheduleEntryFormValues = z.infer<typeof scheduleEntryFormSchema>

export const SchedulePage = () => {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [mode, setMode] = useState<ViewMode>('week')
  const [anchorDate, setAnchorDate] = useState(new Date())
  const [sheetEntry, setSheetEntry] = useState<ScheduleEntry | null>(null)
  const [sheetFormKey, setSheetFormKey] = useState<string | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const pendingDuplicateRef = useRef<{ tempId: string; promise: Promise<ScheduleEntry> } | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [dragOverDayKey, setDragOverDayKey] = useState<string | null>(null)
  const [deleteEntryId, setDeleteEntryId] = useState<string | null>(null)
  const dragId = useRef<string | null>(null)
  const dragPreview = useRef<HTMLElement | null>(null)

  const range =
    mode === 'day'
      ? { from: anchorDate, to: anchorDate }
      : mode === 'week'
        ? buildWeekRange(anchorDate)
        : buildMonthRange(anchorDate)
  const from = formatRangeDate(range.from)
  const to = formatRangeDate(range.to)

  const scheduleQuery = useQuery({
    queryKey: ['schedule', mode, from, to],
    queryFn: () => api.listSchedule(from, to),
    placeholderData: keepPreviousData,
  })

  const tasksQuery = useQuery({
    queryKey: ['tasks', 'schedule-options'],
    queryFn: () => api.listTasks(new URLSearchParams()),
  })

  const projectsQuery = useQuery({
    queryKey: ['projects', false],
    queryFn: () => api.listProjects(false),
  })

  const createEntry = useMutation({
    mutationFn: api.createScheduleEntry,
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: ScheduleEntry[] }>(['schedule', mode, from, to], (old) => {
        if (!old) return { items: [item] }
        if (item.entryDate < from || item.entryDate > to) return old
        return {
          items: [...old.items, item].sort(
            (left, right) => left.entryDate.localeCompare(right.entryDate) || left.sortOrder - right.sortOrder,
          ),
        }
      })
      setIsSheetOpen(false)
      setSheetEntry(null)
      void queryClient.invalidateQueries({ queryKey: ['schedule'] })
    },
  })

  const updateEntry = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: ScheduleEntryPayload }) => api.updateScheduleEntry(id, values),
    onSuccess: ({ item }) => {
      queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) => {
        if (!old) return old
        return {
          items: old.items
            .map((entry) => (entry.id === item.id ? item : entry))
            .sort((left, right) => left.entryDate.localeCompare(right.entryDate) || left.sortOrder - right.sortOrder),
        }
      })
      setIsSheetOpen(false)
      setSheetEntry(null)
      void queryClient.invalidateQueries({ queryKey: ['schedule'] })
    },
  })

  const patchEntry = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: ScheduleEntryUpdate }) => api.updateScheduleEntry(id, values),
    onMutate: async ({ id, values }) => {
      await queryClient.cancelQueries({ queryKey: ['schedule'] })
      const snapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })
      queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) =>
        old
          ? {
              items: old.items.map((entry) => (entry.id === id ? { ...entry, ...values } : entry)),
            }
          : old,
      )
      return { snapshots }
    },
    onError: (_error, _variables, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSuccess: ({ item }) => {
      queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) =>
        old
          ? {
              items: old.items.map((entry) => (entry.id === item.id ? item : entry)),
            }
          : old,
      )
    },
  })

  const duplicateEntry = useMutation({
    mutationFn: async ({ source }: { source: ScheduleEntry; tempId: string }) => {
      const baseTitle = plainTextFromHtml(source.content) || source.content
      const res = await api.createScheduleEntry({
        entryDate: source.entryDate,
        endDate: null,
        startTime: source.startTime,
        endTime: source.endTime,
        content: `${baseTitle} - Копия`,
        notes: source.notes,
        taskId: source.taskId,
        status: 'not_started',
        plannedMinutes: source.plannedMinutes,
      })
      return res.item
    },
    onMutate: async ({ source, tempId }) => {
      const snapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })
      const baseTitle = plainTextFromHtml(source.content) || source.content
      const dayEntries = (scheduleQuery.data?.items ?? []).filter((item) => item.entryDate === source.entryDate)
      const maxSort = dayEntries.reduce((acc, item) => Math.max(acc, item.sortOrder), -1)
      const nowIso = new Date().toISOString()
      const tempEntry: ScheduleEntry = {
        ...source,
        id: tempId,
        endDate: null,
        content: `${baseTitle} - Копия`,
        status: 'not_started',
        trackedSeconds: 0,
        timerStartedAt: null,
        sortOrder: maxSort + 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) =>
        old ? { items: [...old.items, tempEntry] } : old,
      )
      setSheetFormKey(tempId)
      setSheetEntry(tempEntry)
      setIsSheetOpen(true)
      void queryClient.cancelQueries({ queryKey: ['schedule'] })
      return { snapshots, tempId }
    },
    onError: (_error, _variables, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      if (context && pendingDuplicateRef.current?.tempId === context.tempId) {
        pendingDuplicateRef.current = null
      }
      setSheetEntry((current) => {
        if (current?.id === context?.tempId) {
          setIsSheetOpen(false)
          return null
        }
        return current
      })
    },
    onSuccess: (item, { tempId }) => {
      queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) =>
        old ? { items: old.items.map((entry) => (entry.id === tempId ? item : entry)) } : old,
      )
      setSheetEntry((current) => (current?.id === tempId ? item : current))
      if (pendingDuplicateRef.current?.tempId === tempId) {
        pendingDuplicateRef.current = null
      }
    },
  })

  const handleDuplicate = (source: ScheduleEntry) => {
    const tempId = crypto.randomUUID()
    const promise = duplicateEntry.mutateAsync({ source, tempId })
    pendingDuplicateRef.current = { tempId, promise }
  }

  const deleteEntry = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteScheduleEntry(id)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['schedule'] })
      const snapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })
      queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) =>
        old ? { items: old.items.filter((entry) => entry.id !== id) } : old,
      )
      setIsSheetOpen(false)
      setSheetEntry(null)
      return { snapshots }
    },
    onError: (_error, _id, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['schedule'] })
    },
  })

  const moveEntry = async (fromId: string, targetDayKey: string, targetEntryId?: string) => {
    const allItems = scheduleQuery.data?.items ?? []
    const moved = allItems.find((entry) => entry.id === fromId)
    if (!moved) return

    const snapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })
    const updates = new Map<string, { entryDate?: string; sortOrder: number }>()

    if (moved.entryDate === targetDayKey) {
      if (!targetEntryId || targetEntryId === fromId) return
      const dayItems = allItems
        .filter((entry) => entry.entryDate === targetDayKey)
        .sort((left, right) => left.sortOrder - right.sortOrder)
      const fromIndex = dayItems.findIndex((entry) => entry.id === fromId)
      const toIndex = dayItems.findIndex((entry) => entry.id === targetEntryId)
      if (fromIndex < 0 || toIndex < 0) return

      const next = [...dayItems]
      const [removed] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, removed)
      next.forEach((entry, index) => {
        if (entry.sortOrder !== index) updates.set(entry.id, { sortOrder: index })
      })
    } else {
      const sourceItems = allItems
        .filter((entry) => entry.entryDate === moved.entryDate && entry.id !== fromId)
        .sort((left, right) => left.sortOrder - right.sortOrder)
      const targetItems = allItems
        .filter((entry) => entry.entryDate === targetDayKey)
        .sort((left, right) => left.sortOrder - right.sortOrder)

      const insertIndex = targetEntryId ? targetItems.findIndex((entry) => entry.id === targetEntryId) : -1
      const movedNext: ScheduleEntry = { ...moved, entryDate: targetDayKey }
      const nextTarget = [...targetItems]
      if (insertIndex >= 0) {
        nextTarget.splice(insertIndex, 0, movedNext)
      } else {
        nextTarget.push(movedNext)
      }

      sourceItems.forEach((entry, index) => {
        if (entry.sortOrder !== index) updates.set(entry.id, { sortOrder: index })
      })
      nextTarget.forEach((entry, index) => {
        if (entry.id === fromId) {
          updates.set(entry.id, { entryDate: targetDayKey, sortOrder: index })
        } else if (entry.sortOrder !== index) {
          updates.set(entry.id, { sortOrder: index })
        }
      })
    }

    if (updates.size === 0) return

    queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (current) => {
      if (!current) return current
      return {
        items: current.items
          .map((item) => {
            const patch = updates.get(item.id)
            return patch ? { ...item, ...patch } : item
          })
          .sort((left, right) => left.entryDate.localeCompare(right.entryDate) || left.sortOrder - right.sortOrder),
      }
    })

    try {
      await Promise.all(
        Array.from(updates.entries()).map(([id, patch]) => api.updateScheduleEntry(id, patch)),
      )
    } catch {
      snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    }
  }
  const days = eachDayOfInterval({ start: range.from, end: range.to })
  const tasks = tasksQuery.data?.items ?? []
  const taskMap = new Map(tasks.map((task) => [task.id, task]))
  const projects = projectsQuery.data?.items ?? []
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects])
  const scheduleEntries = scheduleQuery.data?.items ?? []

  const patchTasks = (updater: (items: Task[]) => Task[]) => {
    queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) => (old ? { items: updater(old.items) } : old))
  }

  const patchSchedule = (updater: (items: ScheduleEntry[]) => ScheduleEntry[]) => {
    queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) =>
      old ? { items: updater(old.items) } : old,
    )
  }

  const startTimer = useMutation({
    mutationFn: (taskId: string) => api.startTaskTimer(taskId),
    onMutate: async (taskId) => {
      const taskSnapshots = queryClient.getQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] })
      const scheduleSnapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })
      const prevActiveTimer = queryClient.getQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'])
      const nowMs = Date.now()
      const nowIso = new Date(nowMs).toISOString()
      clearAllLocalTimerStarts()
      registerLocalTimerStart(taskId, nowMs)
      const targetTask = tasks.find((task) => task.id === taskId)
      if (targetTask) {
        queryClient.setQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'], {
          active: {
            kind: 'task',
            id: targetTask.id,
            title: targetTask.title,
            code: formatTaskCode(targetTask, projectMap.get(targetTask.projectId)),
            timerStartedAt: nowIso,
            trackedSeconds: targetTask.trackedSeconds,
          },
        })
      }
      patchTasks((items) =>
        items.map((item) => {
          if (item.id === taskId) return { ...item, timerStartedAt: nowIso }
          if (item.timerStartedAt) {
            const elapsed = Math.max(1, getElapsedSecondsSnapshot(item.id, item.timerStartedAt, nowMs))
            return { ...item, timerStartedAt: null, trackedSeconds: item.trackedSeconds + elapsed }
          }
          return item
        }),
      )
      patchSchedule((items) =>
        items.map((item) => {
          if (!item.timerStartedAt) return item
          const elapsed = Math.max(1, getElapsedSecondsSnapshot(item.id, item.timerStartedAt, nowMs))
          return { ...item, timerStartedAt: null, trackedSeconds: item.trackedSeconds + elapsed }
        }),
      )
      void queryClient.cancelQueries({ queryKey: ['tasks'] })
      void queryClient.cancelQueries({ queryKey: ['schedule'] })
      return { taskSnapshots, scheduleSnapshots, prevActiveTimer }
    },
    onError: (_error, taskId, context) => {
      clearLocalTimerStart(taskId)
      context?.taskSnapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      context?.scheduleSnapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      if (context?.prevActiveTimer !== undefined) queryClient.setQueryData(['active-timer'], context.prevActiveTimer)
    },
    onSuccess: ({ item, stoppedEntries }) => {
      queryClient.setQueryData<{ items: TaskTimeEntry[] }>(['task-time-entries', item.taskId], (old) =>
        old ? { items: [item, ...old.items.filter((e) => e.id !== item.id)] } : old,
      )
      for (const stopped of stoppedEntries) {
        queryClient.setQueryData<{ items: TaskTimeEntry[] }>(['task-time-entries', stopped.taskId], (old) =>
          old ? { items: [stopped, ...old.items.filter((e) => e.id !== stopped.id && e.endedAt !== null)] } : old,
        )
      }
    },
  })

  const stopTimer = useMutation({
    mutationFn: (taskId: string) => api.stopTaskTimer(taskId),
    onMutate: async (taskId) => {
      const snapshots = queryClient.getQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] })
      const prevActiveTimer = queryClient.getQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'])
      const nowMs = Date.now()
      const current = tasks.find((task) => task.id === taskId)
      const optimisticElapsed = Math.max(1, getElapsedSecondsSnapshot(taskId, current?.timerStartedAt, nowMs))
      const baseTracked = current?.trackedSeconds ?? 0
      clearLocalTimerStart(taskId)
      queryClient.setQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'], { active: null })
      patchTasks((items) =>
        items.map((item) =>
          item.id === taskId ? { ...item, timerStartedAt: null, trackedSeconds: baseTracked + optimisticElapsed } : item,
        ),
      )
      void queryClient.cancelQueries({ queryKey: ['tasks'] })
      return { snapshots, baseTracked, prevActiveTimer }
    },
    onError: (_error, _taskId, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      if (context?.prevActiveTimer !== undefined) queryClient.setQueryData(['active-timer'], context.prevActiveTimer)
    },
    onSuccess: ({ item }, taskId, context) => {
      const baseTracked = context?.baseTracked ?? 0
      patchTasks((items) =>
        items.map((task) =>
          task.id === taskId ? { ...task, timerStartedAt: null, trackedSeconds: baseTracked + item.durationSeconds } : task,
        ),
      )
      queryClient.setQueryData<{ items: TaskTimeEntry[] }>(['task-time-entries', item.taskId], (old) => {
        if (!old) return old
        const filtered = old.items.filter((e) => e.id !== item.id && e.endedAt !== null)
        return { items: [item, ...filtered] }
      })
    },
  })

  const startScheduleTimer = useMutation({
    mutationFn: (entryId: string) => api.startScheduleTimer(entryId),
    onMutate: async (entryId) => {
      const scheduleSnapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })
      const taskSnapshots = queryClient.getQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] })
      const prevActiveTimer = queryClient.getQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'])
      const nowMs = Date.now()
      const nowIso = new Date(nowMs).toISOString()
      clearAllLocalTimerStarts()
      registerLocalTimerStart(entryId, nowMs)
      const targetEntry = scheduleEntries.find((item) => item.id === entryId)
      if (targetEntry) {
        queryClient.setQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'], {
          active: {
            kind: 'schedule',
            id: targetEntry.id,
            title: plainTextFromHtml(targetEntry.content) || 'Запись расписания',
            entryDate: targetEntry.entryDate,
            timerStartedAt: nowIso,
            trackedSeconds: targetEntry.trackedSeconds,
          },
        })
      }
      patchSchedule((items) =>
        items.map((item) => {
          if (item.id === entryId) return { ...item, timerStartedAt: nowIso }
          if (item.timerStartedAt) {
            const elapsed = Math.max(1, getElapsedSecondsSnapshot(item.id, item.timerStartedAt, nowMs))
            return { ...item, timerStartedAt: null, trackedSeconds: item.trackedSeconds + elapsed }
          }
          return item
        }),
      )
      patchTasks((items) =>
        items.map((item) => {
          if (!item.timerStartedAt) return item
          const elapsed = Math.max(1, getElapsedSecondsSnapshot(item.id, item.timerStartedAt, nowMs))
          return { ...item, timerStartedAt: null, trackedSeconds: item.trackedSeconds + elapsed }
        }),
      )
      void queryClient.cancelQueries({ queryKey: ['schedule'] })
      void queryClient.cancelQueries({ queryKey: ['tasks'] })
      return { scheduleSnapshots, taskSnapshots, prevActiveTimer }
    },
    onError: (_error, entryId, context) => {
      clearLocalTimerStart(entryId)
      context?.scheduleSnapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      context?.taskSnapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      if (context?.prevActiveTimer !== undefined) queryClient.setQueryData(['active-timer'], context.prevActiveTimer)
    },
    onSuccess: ({ item, stoppedEntries }) => {
      queryClient.setQueryData<{ items: ScheduleTimeEntry[] }>(['schedule-time-entries', item.scheduleEntryId], (old) =>
        old ? { items: [item, ...old.items.filter((e) => e.id !== item.id)] } : old,
      )
      for (const stopped of stoppedEntries) {
        queryClient.setQueryData<{ items: ScheduleTimeEntry[] }>(['schedule-time-entries', stopped.scheduleEntryId], (old) =>
          old ? { items: [stopped, ...old.items.filter((e) => e.id !== stopped.id && e.endedAt !== null)] } : old,
        )
      }
    },
  })

  const stopScheduleTimer = useMutation({
    mutationFn: (entryId: string) => api.stopScheduleTimer(entryId),
    onMutate: async (entryId) => {
      const snapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })
      const prevActiveTimer = queryClient.getQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'])
      const nowMs = Date.now()
      const current = scheduleEntries.find((item) => item.id === entryId)
      const optimisticElapsed = Math.max(1, getElapsedSecondsSnapshot(entryId, current?.timerStartedAt, nowMs))
      const baseTracked = current?.trackedSeconds ?? 0
      clearLocalTimerStart(entryId)
      queryClient.setQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'], { active: null })
      patchSchedule((items) =>
        items.map((item) =>
          item.id === entryId ? { ...item, timerStartedAt: null, trackedSeconds: baseTracked + optimisticElapsed } : item,
        ),
      )
      void queryClient.cancelQueries({ queryKey: ['schedule'] })
      return { snapshots, baseTracked, prevActiveTimer }
    },
    onError: (_error, _entryId, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      if (context?.prevActiveTimer !== undefined) queryClient.setQueryData(['active-timer'], context.prevActiveTimer)
    },
    onSuccess: ({ item }, entryId, context) => {
      const baseTracked = context?.baseTracked ?? 0
      patchSchedule((items) =>
        items.map((entry) =>
          entry.id === entryId ? { ...entry, timerStartedAt: null, trackedSeconds: baseTracked + item.durationSeconds } : entry,
        ),
      )
      queryClient.setQueryData<{ items: ScheduleTimeEntry[] }>(['schedule-time-entries', item.scheduleEntryId], (old) => {
        if (!old) return old
        const filtered = old.items.filter((e) => e.id !== item.id && e.endedAt !== null)
        return { items: [item, ...filtered] }
      })
    },
  })

  useEffect(() => {
    const targetDate = searchParams.get('date')
    const targetEntryId = searchParams.get('entryId')
    if (targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      const parsed = parseISO(targetDate)
      if (!Number.isNaN(parsed.getTime())) {
        setAnchorDate(parsed)
      }
    }
    if (!targetEntryId) return
    const found = scheduleEntries.find((item) => item.id === targetEntryId)
    if (found) {
      setSheetEntry(found)
      setIsSheetOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('entryId')
      next.delete('date')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, scheduleEntries, setSearchParams])

  const grouped = useMemo(() => {
    const entries = scheduleQuery.data?.items ?? []

    return days.map((day) => {
      const dayKey = format(day, 'yyyy-MM-dd')
      return {
        key: dayKey,
        label: formatRuDate(day, 'EEEE, d MMM'),
        items: entries
          .filter((entry) => entry.entryDate === dayKey)
          .sort((left, right) => left.sortOrder - right.sortOrder),
      }
    })
  }, [days, scheduleQuery.data?.items])

  return (
    <div className="min-h-full bg-background">
      <PageHeader
        title="Расписание"
        tabs={
          <Tabs
            value={mode}
            onValueChange={(value) => {
              const nextMode = value as ViewMode
              setMode(nextMode)
              if (nextMode === 'day') {
                setAnchorDate(new Date())
              }
            }}
          >
            <TabsList>
              <TabsTrigger value="day">День</TabsTrigger>
              <TabsTrigger value="week">Неделя</TabsTrigger>
              <TabsTrigger value="month">Месяц</TabsTrigger>
            </TabsList>
          </Tabs>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                setAnchorDate((value) =>
                  mode === 'day' ? subDays(value, 1) : mode === 'week' ? subWeeks(value, 1) : subMonths(value, 1),
                )
              }
            >
              Назад
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                setAnchorDate((value) =>
                  mode === 'day' ? addDays(value, 1) : mode === 'week' ? addWeeks(value, 1) : addMonths(value, 1),
                )
              }
            >
              Вперёд
            </Button>
            <Button
              onClick={() => {
                setSheetEntry(null)
                setIsSheetOpen(true)
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Новая запись
            </Button>
          </div>
        }
      />
      <div className="space-y-3 px-3 py-3 sm:px-5 sm:py-4">
        {scheduleQuery.isLoading ? (
          <LoadingBlock />
        ) : (
          grouped.map((day) => {
            const todayKey = format(new Date(), 'yyyy-MM-dd')
            const isCurrentDay = day.key === todayKey
            const isPastDay = day.key < todayKey
            const hasEntries = day.items.length > 0

            const openAddForDay = () => {
              setSheetEntry({
                id: '',
                userId: '',
                entryDate: day.key,
                endDate: null,
                startTime: null,
                endTime: null,
                content: '',
                notes: null,
                taskId: null,
                status: 'not_started',
                plannedMinutes: null,
                trackedSeconds: 0,
                timerStartedAt: null,
                sortOrder: 0,
                createdAt: '',
                updatedAt: '',
              })
              setIsSheetOpen(true)
            }

            return (
            <div
              key={day.key}
              onDragOver={(event) => {
                if (!dragId.current) return
                event.preventDefault()
                if (dragOverDayKey !== day.key) setDragOverDayKey(day.key)
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDragOverDayKey((current) => (current === day.key ? null : current))
                }
              }}
              onDrop={(event) => {
                event.preventDefault()
                const fromId = event.dataTransfer.getData('text/plain') || dragId.current
                setDragOverDayKey(null)
                setDragOverId(null)
                dragId.current = null
                if (fromId) void moveEntry(fromId, day.key)
              }}
            >
            <SectionGroup
              className={cn(
                'overflow-hidden transition-colors',
                isPastDay && 'bg-muted/40 text-muted-foreground',
                isCurrentDay && 'border-chart-3/40 bg-chart-3/[0.04]',
                !isPastDay && !isCurrentDay && !hasEntries && 'bg-muted/15',
                dragOverDayKey === day.key && 'border-primary/50 bg-accent/40',
              )}
              title={
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] sm:text-base">
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    {isCurrentDay ? <span className="size-2 shrink-0 rounded-full bg-chart-3" /> : null}
                    <span className={cn(isPastDay && 'text-muted-foreground', !isPastDay && !isCurrentDay && !hasEntries && 'text-muted-foreground')}>
                      {day.label}
                    </span>
                  </span>
                  {isCurrentDay ? <Badge variant="info">Сегодня</Badge> : null}
                  {hasEntries ? (
                    <Badge variant={isCurrentDay ? 'outline' : 'secondary'} className={isCurrentDay ? 'bg-background' : undefined}>
                      {day.items.length}
                    </Badge>
                  ) : null}
                </span>
              }
              action={
                <button
                  type="button"
                  onClick={openAddForDay}
                  className={cn(
                    'shrink-0 whitespace-nowrap text-xs font-medium transition-colors',
                    isCurrentDay
                      ? 'text-chart-3 hover:text-chart-3/80'
                      : isPastDay
                        ? 'text-muted-foreground hover:text-foreground'
                        : 'text-primary hover:text-primary/80',
                  )}
                >
                  + Добавить
                </button>
              }
            >
              {!hasEntries ? (
                <div className={cn('px-4 py-3.5 text-[13px] text-muted-foreground/70 sm:px-6', isCurrentDay && 'bg-card')}>Нет записей</div>
              ) : (
                <div className="overflow-x-auto">
                <div className={cn('min-w-[680px] divide-y divide-border', isCurrentDay && 'bg-card')}>
                  {day.items.map((entry) => {
                    const task = entry.taskId ? taskMap.get(entry.taskId) : null
                    const timerSource = task ?? entry
                    return (
                      <div
                        key={entry.id}
                        data-schedule-row
                        className={cn(
                          'group grid grid-cols-[1.25rem_minmax(210px,315px)_minmax(176px,220px)_minmax(140px,220px)_120px_1fr] items-center gap-3 px-4 py-2.5 text-sm sm:px-6',
                          dragOverId === entry.id && 'bg-accent',
                        )}
                        onDragOver={(event) => {
                          event.preventDefault()
                          if (dragId.current && dragId.current !== entry.id) setDragOverId(entry.id)
                        }}
                        onDragLeave={() => setDragOverId((current) => (current === entry.id ? null : current))}
                        onDrop={(event) => {
                          event.preventDefault()
                          event.stopPropagation()
                          const fromId = event.dataTransfer.getData('text/plain') || dragId.current
                          setDragOverDayKey(null)
                          setDragOverId(null)
                          dragId.current = null
                          if (fromId) void moveEntry(fromId, day.key, entry.id)
                        }}
                      >
                        <button
                          type="button"
                          draggable
                          aria-label="Перетащить"
                          className="cursor-grab text-muted-foreground active:cursor-grabbing"
                          onDragStart={(event) => {
                            dragId.current = entry.id
                            event.dataTransfer.effectAllowed = 'move'
                            event.dataTransfer.setData('text/plain', entry.id)
                            const row = event.currentTarget.closest('[data-schedule-row]')
                            if (row instanceof HTMLElement) {
                              const rect = row.getBoundingClientRect()
                              const clone = row.cloneNode(true) as HTMLElement
                              clone.style.position = 'fixed'
                              clone.style.top = '-1000px'
                              clone.style.left = '0'
                              clone.style.width = `${rect.width}px`
                              clone.style.background = 'var(--card)'
                              clone.style.borderRadius = '8px'
                              clone.style.boxShadow = '0 8px 24px rgb(0 0 0 / 0.12)'
                              document.body.appendChild(clone)
                              dragPreview.current?.remove()
                              dragPreview.current = clone
                              event.dataTransfer.setDragImage(clone, event.clientX - rect.left, event.clientY - rect.top)
                            }
                          }}
                          onDragEnd={() => {
                            dragPreview.current?.remove()
                            dragPreview.current = null
                            dragId.current = null
                            setDragOverId(null)
                            setDragOverDayKey(null)
                          }}
                        >
                          <GripVertical className="h-4 w-4" />
                        </button>
                        <div className="flex min-w-0 items-center gap-2 pr-5">
                          {entry.startTime ? (
                            <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                              {entry.endTime ? `${entry.startTime}–${entry.endTime}` : entry.startTime}
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => {
                              setSheetEntry(entry)
                              setIsSheetOpen(true)
                            }}
                            className={cn(
                              'min-w-0 truncate text-left transition-colors hover:text-foreground/75',
                              entry.status === 'done' && 'text-muted-foreground line-through',
                            )}
                          >
                            {plainTextFromHtml(entry.content) || '—'}
                          </button>
                        </div>
                        <div className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-1.5 text-[12px] text-muted-foreground">
                          <div className="min-w-0">
                            <InlineEstimatePopover
                              minutes={entry.plannedMinutes}
                              placeholder="+ Оценка"
                              className={cn(
                                '-ml-1.5 text-[12px]',
                                !entry.plannedMinutes && 'opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100',
                              )}
                              onSave={(nextMinutes) => patchEntry.mutate({ id: entry.id, values: { plannedMinutes: nextMinutes } })}
                            />
                          </div>
                          <div className="min-w-0">
                            <ScheduleRowTimerChip
                              id={timerSource.id}
                              timerStartedAt={timerSource.timerStartedAt}
                              trackedSeconds={timerSource.trackedSeconds}
                              onStart={() => (task ? startTimer.mutate(task.id) : startScheduleTimer.mutate(entry.id))}
                              onStop={() => (task ? stopTimer.mutate(task.id) : stopScheduleTimer.mutate(entry.id))}
                            />
                          </div>
                        </div>
                        <div className="min-w-0 truncate text-[13px] text-muted-foreground">{task ? task.title : 'Без задачи'}</div>
                        <div>
                          <InlineStatusSelect
                            value={entry.status}
                            options={scheduleStatusOptions}
                            onChange={(nextStatus) => patchEntry.mutate({ id: entry.id, values: { status: nextStatus } })}
                          />
                        </div>
                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            title="Дублировать"
                            onClick={() => handleDuplicate(entry)}
                            className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-background hover:text-foreground"
                          >
                            <Copy className="size-4" />
                          </button>
                          <button
                            type="button"
                            title="Редактировать"
                            onClick={() => {
                              setSheetEntry(entry)
                              setIsSheetOpen(true)
                            }}
                            className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-background hover:text-foreground"
                          >
                            <Pencil className="size-4" />
                          </button>
                          <button
                            type="button"
                            title="Удалить"
                            onClick={() => setDeleteEntryId(entry.id)}
                            className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-background hover:text-foreground"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
                </div>
              )}
            </SectionGroup>
            </div>
            )
          })
        )}
      </div>
      <Sheet
        open={isSheetOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsSheetOpen(false)
            setSheetFormKey(null)
          }
        }}
      >
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{sheetEntry?.id ? 'Редактировать запись' : 'Новая запись'}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
        <ScheduleEntryForm
          key={sheetFormKey ?? (sheetEntry?.id || (sheetEntry ? `new-${sheetEntry.entryDate}` : 'new'))}
          entry={
            sheetEntry?.id
              ? (scheduleQuery.data?.items.find((item) => item.id === sheetEntry.id) ?? sheetEntry)
              : sheetEntry
          }
          tasks={tasks}
          projectMap={projectMap}
          onSubmit={async (values) => {
            let targetId = sheetEntry?.id
            if (targetId && pendingDuplicateRef.current?.tempId === targetId) {
              const created = await pendingDuplicateRef.current.promise
              targetId = created.id
            }
            if (targetId) {
              await updateEntry.mutateAsync({ id: targetId, values })
              return
            }

            await createEntry.mutateAsync(values)
          }}
          onDuplicate={
            sheetEntry?.id
              ? () => {
                  const latest = scheduleQuery.data?.items.find((item) => item.id === sheetEntry.id) ?? sheetEntry
                  handleDuplicate(latest)
                }
              : null
          }
          isDuplicating={false}
          onDelete={sheetEntry?.id ? async () => setDeleteEntryId(sheetEntry.id) : null}
          onStartTaskTimer={(taskId) => startTimer.mutate(taskId)}
          onStopTaskTimer={(taskId) => stopTimer.mutate(taskId)}
          onStartScheduleTimer={(entryId) => startScheduleTimer.mutate(entryId)}
          onStopScheduleTimer={(entryId) => stopScheduleTimer.mutate(entryId)}
        />
          </div>
        </SheetContent>
      </Sheet>
      <ConfirmDeleteDialog
        open={deleteEntryId !== null}
        title="Удалить запись?"
        description="Запись исчезнет из расписания. Это действие нельзя отменить."
        onOpenChange={(open) => {
          if (!open) setDeleteEntryId(null)
        }}
        onConfirm={() => {
          if (deleteEntryId) void deleteEntry.mutateAsync(deleteEntryId)
        }}
      />
    </div>
  )
}

const ScheduleEntryForm = ({
  entry,
  tasks,
  projectMap,
  onSubmit,
  onDuplicate,
  isDuplicating,
  onDelete,
  onStartTaskTimer,
  onStopTaskTimer,
  onStartScheduleTimer,
  onStopScheduleTimer,
}: {
  entry: ScheduleEntry | null
  tasks: Task[]
  projectMap: Map<string, Project>
  onSubmit: (values: ScheduleEntryPayload) => Promise<void>
  onDuplicate: (() => void) | null
  isDuplicating?: boolean
  onDelete: (() => Promise<void>) | null
  onStartTaskTimer: (taskId: string) => void
  onStopTaskTimer: (taskId: string) => void
  onStartScheduleTimer: (entryId: string) => void
  onStopScheduleTimer: (entryId: string) => void
}) => {
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleEntryFormValues>({
    resolver: zodResolver(scheduleEntryFormSchema),
    defaultValues: entry
      ? {
          entryDate: entry.entryDate || format(new Date(), 'yyyy-MM-dd'),
          startTime: entry.startTime ?? null,
          endTime: entry.endTime ?? null,
          content: plainTextFromHtml(entry.content ?? ''),
          notes: entry.notes ?? '',
          taskId: entry.taskId ?? 'none',
          status: entry.status ?? 'not_started',
          plannedHours: entry.plannedMinutes ? Math.floor(entry.plannedMinutes / 60) : 0,
          plannedMinutePart: entry.plannedMinutes ? entry.plannedMinutes % 60 : 0,
          sortOrder: entry.id ? entry.sortOrder : undefined,
        }
      : {
          entryDate: format(new Date(), 'yyyy-MM-dd'),
          startTime: null,
          endTime: null,
          content: '',
          notes: '',
          taskId: 'none',
          status: 'not_started',
          plannedHours: 0,
          plannedMinutePart: 0,
          sortOrder: undefined,
        },
  })

  const selectedTaskId = useWatch({ control, name: 'taskId' })
  const selectedStatus = useWatch({ control, name: 'status' })
  const watchedEntryDate = useWatch({ control, name: 'entryDate' })
  const watchedStartTime = useWatch({ control, name: 'startTime' })
  const watchedEndTime = useWatch({ control, name: 'endTime' })
  const linkedTask = tasks.find((task) => task.id === selectedTaskId) ?? null

  const patchTasks = (updater: (items: Task[]) => Task[]) => {
    queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) => (old ? { items: updater(old.items) } : old))
  }

  const patchSchedule = (updater: (items: ScheduleEntry[]) => ScheduleEntry[]) => {
    queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) =>
      old ? { items: updater(old.items) } : old,
    )
  }

  const toggleTaskDone = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: Task['status'] }) => api.updateTask(taskId, { status }),
    onMutate: async ({ taskId, status }) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] })
      const snapshots = queryClient.getQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] })
      patchTasks((items) => items.map((item) => (item.id === taskId ? { ...item, status } : item)))
      return { snapshots }
    },
    onError: (_error, _variables, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
  })

  const toggleScheduleDone = useMutation({
    mutationFn: ({ entryId, status }: { entryId: string; status: ScheduleStatus }) =>
      api.updateScheduleEntry(entryId, { status }),
    onMutate: async ({ entryId, status }) => {
      await queryClient.cancelQueries({ queryKey: ['schedule'] })
      const snapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })
      setValue('status', status)
      patchSchedule((items) => items.map((item) => (item.id === entryId ? { ...item, status } : item)))
      return { snapshots }
    },
    onError: (_error, _variables, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
  })

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) =>
        onSubmit(
          scheduleEntryPayloadSchema.parse({
            entryDate: values.entryDate,
            endDate: null,
            startTime: values.startTime || null,
            endTime: values.endTime || null,
            content: values.content.trim(),
            notes: values.notes && hasRichContent(values.notes) ? values.notes : null,
            status: values.status,
            sortOrder: entry?.id ? values.sortOrder : undefined,
            taskId: !values.taskId || values.taskId === 'none' ? null : values.taskId,
            plannedMinutes: values.plannedHours * 60 + values.plannedMinutePart || null,
          }),
        ),
      )}
    >
      {linkedTask ? (
        <TaskTopActionBar
          task={linkedTask}
          isDone={linkedTask.status === 'done'}
          onToggleDone={() =>
            toggleTaskDone.mutate({
              taskId: linkedTask.id,
              status: linkedTask.status === 'done' ? 'todo' : 'done',
            })
          }
          onStartTimer={() => onStartTaskTimer(linkedTask.id)}
          onStopTimer={() => onStopTaskTimer(linkedTask.id)}
        />
      ) : entry?.id ? (
        <TaskTopActionBar
          task={entry}
          isDone={selectedStatus === 'done'}
          onToggleDone={() =>
            toggleScheduleDone.mutate({
              entryId: entry.id,
              status: selectedStatus === 'done' ? 'not_started' : 'done',
            })
          }
          onStartTimer={() => onStartScheduleTimer(entry.id)}
          onStopTimer={() => onStopScheduleTimer(entry.id)}
        />
      ) : null}
      <div>
        <input className={sheetTitleClass} placeholder="Название записи" {...register('content')} />
        {errors.content?.message ? <p className="mt-1 text-xs text-destructive">{errors.content.message}</p> : null}
      </div>
      <div className="space-y-0.5">
        <PropertyRow icon={Calendar} label="День" error={errors.entryDate?.message}>
          <ScheduleDateTimePicker
            entryDate={watchedEntryDate}
            startTime={watchedStartTime ?? null}
            endTime={watchedEndTime ?? null}
            onChange={(next) => {
              setValue('entryDate', next.entryDate, { shouldDirty: true, shouldValidate: true })
              setValue('startTime', next.startTime, { shouldDirty: true })
              setValue('endTime', next.endTime, { shouldDirty: true })
            }}
          />
        </PropertyRow>
        <PropertyRow icon={CircleDot} label="Статус" error={errors.status?.message}>
          <Controller
            control={control}
            name="status"
            render={({ field }) => <Select value={field.value} onChange={field.onChange} options={scheduleStatusOptions} />}
          />
        </PropertyRow>
        <PropertyRow icon={Clock3} label="Оценка времени" error={errors.plannedHours?.message ?? errors.plannedMinutePart?.message}>
          <Controller
            control={control}
            name="plannedHours"
            render={({ field }) => (
              <Input
                type="number"
                min={0}
                placeholder="0"
                className="h-8 w-20"
                value={field.value === 0 ? '' : field.value}
                onChange={(event) => field.onChange(event.target.value === '' ? 0 : Number(event.target.value))}
              />
            )}
          />
          <span className="text-sm text-muted-foreground">ч</span>
          <Controller
            control={control}
            name="plannedMinutePart"
            render={({ field }) => (
              <Input
                type="number"
                min={0}
                max={59}
                placeholder="0"
                className="h-8 w-20"
                value={field.value === 0 ? '' : field.value}
                onChange={(event) => field.onChange(event.target.value === '' ? 0 : Number(event.target.value))}
              />
            )}
          />
          <span className="text-sm text-muted-foreground">мин</span>
        </PropertyRow>
        <PropertyRow icon={ListTodo} label="Задача" error={errors.taskId?.message}>
          <Controller
            control={control}
            name="taskId"
            render={({ field }) => (
              <SearchableSelect
                value={field.value ?? 'none'}
                onChange={field.onChange}
                placeholder="Без задачи"
                searchPlaceholder="Поиск по задаче или проекту…"
                emptyText="Задачи не найдены"
                options={[
                  { value: 'none', label: 'Без задачи' },
                  ...tasks.map((task) => {
                    const project = projectMap.get(task.projectId)
                    const metaParts = [
                      formatTaskCode(task, project),
                      project?.name,
                      task.startAt ? formatDateLabel(task.startAt, 'd MMM') : null,
                    ].filter(Boolean)
                    return {
                      value: task.id,
                      label: task.title,
                      meta: metaParts.length > 0 ? metaParts.join(' · ') : undefined,
                      icon: project ? <ProjectDot color={project.color} /> : undefined,
                    }
                  }),
                ]}
              />
            )}
          />
        </PropertyRow>
      </div>
      <Controller
        control={control}
        name="notes"
        render={({ field }) => (
          <div className="border-t border-border pt-3">
            <div className="mb-1.5 text-sm font-medium">Заметки</div>
            <RichTextEditor value={field.value ?? ''} onChange={field.onChange} placeholder="Заметки…" />
            {errors.notes?.message ? <p className="mt-1 text-xs text-destructive">{errors.notes.message}</p> : null}
          </div>
        )}
      />
      {linkedTask ? (
        <TaskTimeSection
          task={linkedTask}
          onSyncTrackedSeconds={(exactTrackedSeconds) => {
            patchTasks((items) =>
              items.map((item) => (item.id === linkedTask.id ? { ...item, trackedSeconds: exactTrackedSeconds } : item)),
            )
          }}
        />
      ) : entry?.id ? (
        <ScheduleTimeSection
          entry={entry}
          onSyncTrackedSeconds={(exactTrackedSeconds) => {
            patchSchedule((items) =>
              items.map((item) => (item.id === entry.id ? { ...item, trackedSeconds: exactTrackedSeconds } : item)),
            )
          }}
        />
      ) : null}
      <div className={sheetFooterClass}>
        <div className="flex items-center gap-2">
          {onDelete ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                void onDelete()
              }}
            >
              Удалить
            </Button>
          ) : null}
          {onDuplicate ? (
            <Button type="button" variant="secondary" loading={isDuplicating} onClick={onDuplicate}>
              Дублировать
            </Button>
          ) : null}
        </div>
        <Button type="submit" loading={isSubmitting}>
          {entry?.id ? 'Сохранить' : 'Создать запись'}
        </Button>
      </div>
    </form>
  )
}
