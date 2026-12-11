import { zodResolver } from '@hookform/resolvers/zod'
import type {
  Project,
  ScheduleEntry,
  ScheduleEntryPayload,
  ScheduleEntryUpdate,
  ScheduleTimeEntry,
  Task,
  TaskTimeEntry,
} from '@luiza/shared'
import { formatTaskCode, scheduleEntryPayloadSchema, plainTextFromHtml, type ScheduleStatus } from '@luiza/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addMonths, addWeeks, eachDayOfInterval, format, subMonths, subWeeks } from 'date-fns'
import { ru } from 'date-fns/locale'
import { Calendar, CircleDot, Clock3, GripVertical, ListTodo, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useForm, Controller, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { DatePicker, SearchableSelect, Select } from '../components/form-controls'
import { InlineEstimatePopover, InlineStatusSelect, type StatusOption } from '../components/inline-controls'
import { PropertyRow, sheetFooterClass } from '../components/property-row'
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
import { cn, buildMonthRange, buildWeekRange, formatDateLabel, formatRangeDate } from '../lib/utils'

type ViewMode = 'week' | 'month'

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
  content: z.string().max(32000).refine((value) => plainTextFromHtml(value).length > 0, 'Введите текст'),
  taskId: z.string().optional(),
  status: z.enum(['not_started', 'in_progress', 'done']),
  plannedHours: z.number().int().min(0),
  plannedMinutePart: z.number().int().min(0).max(59),
  sortOrder: z.number().int().optional(),
})

type ScheduleEntryFormValues = z.infer<typeof scheduleEntryFormSchema>

export const SchedulePage = () => {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<ViewMode>('week')
  const [anchorDate, setAnchorDate] = useState(new Date())
  const [sheetEntry, setSheetEntry] = useState<ScheduleEntry | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [dragOverDayKey, setDragOverDayKey] = useState<string | null>(null)
  const [deleteEntryId, setDeleteEntryId] = useState<string | null>(null)
  const dragId = useRef<string | null>(null)
  const dragPreview = useRef<HTMLElement | null>(null)

  const range = mode === 'week' ? buildWeekRange(anchorDate) : buildMonthRange(anchorDate)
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
      const nowMs = Date.now()
      const nowIso = new Date(nowMs).toISOString()
      clearAllLocalTimerStarts()
      registerLocalTimerStart(taskId, nowMs)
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
      return { taskSnapshots, scheduleSnapshots }
    },
    onError: (_error, taskId, context) => {
      clearLocalTimerStart(taskId)
      context?.taskSnapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      context?.scheduleSnapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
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
      await queryClient.cancelQueries({ queryKey: ['tasks'] })
      const snapshots = queryClient.getQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] })
      const nowMs = Date.now()
      const current = tasks.find((task) => task.id === taskId)
      const optimisticElapsed = Math.max(1, getElapsedSecondsSnapshot(taskId, current?.timerStartedAt, nowMs))
      const baseTracked = current?.trackedSeconds ?? 0
      clearLocalTimerStart(taskId)
      patchTasks((items) =>
        items.map((item) =>
          item.id === taskId ? { ...item, timerStartedAt: null, trackedSeconds: baseTracked + optimisticElapsed } : item,
        ),
      )
      return { snapshots, baseTracked }
    },
    onError: (_error, _taskId, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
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
      const nowMs = Date.now()
      const nowIso = new Date(nowMs).toISOString()
      clearAllLocalTimerStarts()
      registerLocalTimerStart(entryId, nowMs)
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
      return { scheduleSnapshots, taskSnapshots }
    },
    onError: (_error, entryId, context) => {
      clearLocalTimerStart(entryId)
      context?.scheduleSnapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      context?.taskSnapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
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
      await queryClient.cancelQueries({ queryKey: ['schedule'] })
      const snapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })
      const nowMs = Date.now()
      const current = scheduleEntries.find((item) => item.id === entryId)
      const optimisticElapsed = Math.max(1, getElapsedSecondsSnapshot(entryId, current?.timerStartedAt, nowMs))
      const baseTracked = current?.trackedSeconds ?? 0
      clearLocalTimerStart(entryId)
      patchSchedule((items) =>
        items.map((item) =>
          item.id === entryId ? { ...item, timerStartedAt: null, trackedSeconds: baseTracked + optimisticElapsed } : item,
        ),
      )
      return { snapshots, baseTracked }
    },
    onError: (_error, _entryId, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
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

  const grouped = useMemo(() => {
    const entries = scheduleQuery.data?.items ?? []

    return days.map((day) => ({
      key: format(day, 'yyyy-MM-dd'),
      label: format(day, mode === 'week' ? 'EEEE, d MMM' : 'd MMMM', { locale: ru }),
      items: entries
        .filter((entry) => entry.entryDate === format(day, 'yyyy-MM-dd'))
        .sort((left, right) => left.sortOrder - right.sortOrder),
    }))
  }, [days, scheduleQuery.data?.items, mode])

  return (
    <div className="min-h-full bg-background">
      <PageHeader
        title="Расписание"
        tabs={
          <Tabs value={mode} onValueChange={(value) => setMode(value as ViewMode)}>
            <TabsList>
              <TabsTrigger value="week">Неделя</TabsTrigger>
              <TabsTrigger value="month">Месяц</TabsTrigger>
            </TabsList>
          </Tabs>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => setAnchorDate((value) => (mode === 'week' ? subWeeks(value, 1) : subMonths(value, 1)))}
            >
              Назад
            </Button>
            <Button
              variant="secondary"
              onClick={() => setAnchorDate((value) => (mode === 'week' ? addWeeks(value, 1) : addMonths(value, 1)))}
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
                content: '',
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
                          'group grid grid-cols-[1.25rem_minmax(200px,300px)_minmax(176px,220px)_minmax(140px,220px)_120px_1fr] items-center gap-3 px-4 py-2.5 text-sm sm:px-6',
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
                        <div className="flex min-w-0 items-center gap-2">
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
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setSheetEntry(entry)
                              setIsSheetOpen(true)
                            }}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteEntryId(entry.id)}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
                          >
                            <Trash2 className="h-4 w-4" />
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
      <Sheet open={isSheetOpen} onOpenChange={(open) => { if (!open) setIsSheetOpen(false) }}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{sheetEntry?.id ? 'Редактировать запись' : 'Новая запись'}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
        <ScheduleEntryForm
          entry={
            sheetEntry?.id
              ? (scheduleQuery.data?.items.find((item) => item.id === sheetEntry.id) ?? sheetEntry)
              : sheetEntry
          }
          tasks={tasks}
          projectMap={projectMap}
          onSubmit={async (values) => {
            if (sheetEntry?.id) {
              await updateEntry.mutateAsync({ id: sheetEntry.id, values })
              return
            }

            await createEntry.mutateAsync(values)
          }}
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
  onDelete: (() => Promise<void>) | null
  onStartTaskTimer: (taskId: string) => void
  onStopTaskTimer: (taskId: string) => void
  onStartScheduleTimer: (entryId: string) => void
  onStopScheduleTimer: (entryId: string) => void
}) => {
  const queryClient = useQueryClient()
  const {
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleEntryFormValues>({
    resolver: zodResolver(scheduleEntryFormSchema),
    defaultValues: entry
      ? {
          entryDate: entry.entryDate || format(new Date(), 'yyyy-MM-dd'),
          content: entry.content ?? '',
          taskId: entry.taskId ?? 'none',
          status: entry.status ?? 'not_started',
          plannedHours: entry.plannedMinutes ? Math.floor(entry.plannedMinutes / 60) : 0,
          plannedMinutePart: entry.plannedMinutes ? entry.plannedMinutes % 60 : 0,
          sortOrder: entry.sortOrder,
        }
      : {
          entryDate: format(new Date(), 'yyyy-MM-dd'),
          content: '',
          taskId: 'none',
          status: 'not_started',
          plannedHours: 0,
          plannedMinutePart: 0,
          sortOrder: 0,
        },
  })

  const selectedTaskId = useWatch({ control, name: 'taskId' })
  const selectedStatus = useWatch({ control, name: 'status' })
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
      className="space-y-4"
      onSubmit={handleSubmit(async (values) =>
        onSubmit(
          scheduleEntryPayloadSchema.parse({
            entryDate: values.entryDate,
            content: values.content,
            status: values.status,
            sortOrder: values.sortOrder,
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
      <div className="space-y-0.5">
        <PropertyRow icon={Calendar} label="День" error={errors.entryDate?.message}>
          <Controller
            control={control}
            name="entryDate"
            render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} placeholder="Выберите день" />}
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
        name="content"
        render={({ field }) => (
          <div>
            <RichTextEditor value={field.value ?? ''} onChange={field.onChange} placeholder="Что нужно сделать" />
            {errors.content?.message ? <p className="mt-1 text-xs text-destructive">{errors.content.message}</p> : null}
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
        <div>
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
        </div>
        <Button type="submit" loading={isSubmitting}>
          {entry?.id ? 'Сохранить' : 'Создать запись'}
        </Button>
      </div>
    </form>
  )
}
