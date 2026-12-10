import { zodResolver } from '@hookform/resolvers/zod'
import type { ScheduleEntry, ScheduleEntryPayload, ScheduleEntryUpdate, Task } from '@luiza/shared'
import { scheduleEntryPayloadSchema, plainTextFromHtml, type ScheduleStatus } from '@luiza/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addMonths, addWeeks, eachDayOfInterval, format, subMonths, subWeeks } from 'date-fns'
import { ru } from 'date-fns/locale'
import { Pencil, Plus, Trash2, GripVertical } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { DatePicker, Select } from '../components/form-controls'
import { InlineEstimatePopover, InlineStatusSelect, type StatusOption } from '../components/inline-controls'
import { RichTextEditor } from '../components/rich-text-editor'
import {
  Badge,
  Button,
  ConfirmDeleteDialog,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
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
import { cn, buildMonthRange, buildWeekRange, formatDateTimeLabel, formatRangeDate } from '../lib/utils'

type ViewMode = 'week' | 'month'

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
  plannedHours: z.number().int().min(0).max(24),
  plannedMinutePart: z.number().int().min(0).max(59),
  sortOrder: z.number().int().optional(),
}).refine((value) => value.plannedHours * 60 + value.plannedMinutePart <= 1440, {
  path: ['plannedMinutePart'],
  message: 'Не больше 24 часов',
})

type ScheduleEntryFormValues = z.infer<typeof scheduleEntryFormSchema>

export const SchedulePage = () => {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<ViewMode>('week')
  const [anchorDate, setAnchorDate] = useState(new Date())
  const [sheetEntry, setSheetEntry] = useState<ScheduleEntry | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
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

  const reorderDay = async (dayKey: string, fromId: string, toId: string) => {
    if (fromId === toId) return

    const items = (scheduleQuery.data?.items ?? [])
      .filter((entry) => entry.entryDate === dayKey)
      .sort((left, right) => left.sortOrder - right.sortOrder)
    const fromIndex = items.findIndex((entry) => entry.id === fromId)
    const toIndex = items.findIndex((entry) => entry.id === toId)
    if (fromIndex < 0 || toIndex < 0) return

    const next = [...items]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)
    const order = new Map(next.map((entry, index) => [entry.id, index]))
    const snapshots = queryClient.getQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] })

    queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (current) => {
      if (!current) return current

      return {
        items: current.items
          .map((item) => (order.has(item.id) ? { ...item, sortOrder: order.get(item.id) ?? item.sortOrder } : item))
          .sort((left, right) => left.entryDate.localeCompare(right.entryDate) || left.sortOrder - right.sortOrder),
      }
    })

    try {
      await Promise.all(
        next
          .map((entry, index) => (entry.sortOrder === index ? null : api.updateScheduleEntry(entry.id, { sortOrder: index })))
          .filter((request) => request !== null),
      )
    } catch {
      snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    }
  }
  const days = eachDayOfInterval({ start: range.from, end: range.to })
  const tasks = tasksQuery.data?.items ?? []
  const taskMap = new Map(tasks.map((task) => [task.id, task]))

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
      <div className="space-y-3 px-5 py-4">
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
                sortOrder: 0,
                createdAt: '',
                updatedAt: '',
              })
              setIsSheetOpen(true)
            }

            return (
            <SectionGroup
              key={day.key}
              className={cn(
                isPastDay && 'bg-muted/40 text-muted-foreground',
                isCurrentDay && 'border-chart-3/40 bg-chart-3/[0.04]',
                !isPastDay && !isCurrentDay && !hasEntries && 'bg-muted/15',
              )}
              title={
                <span className="inline-flex items-center gap-2">
                  {isCurrentDay ? <span className="size-2 rounded-full bg-chart-3" /> : null}
                  <span className={cn(isPastDay && 'text-muted-foreground', !isPastDay && !isCurrentDay && !hasEntries && 'text-muted-foreground')}>
                    {day.label}
                  </span>
                  {isCurrentDay ? <Badge variant="info">Сегодня</Badge> : null}
                  {hasEntries ? <Badge variant="secondary">{day.items.length}</Badge> : null}
                </span>
              }
              action={
                <button
                  type="button"
                  onClick={openAddForDay}
                  className={cn(
                    'text-xs font-medium transition-colors',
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
                <div className="px-6 py-3.5 text-[13px] text-muted-foreground/70">Нет записей</div>
              ) : (
                <div className="divide-y divide-border">
                  {day.items.map((entry) => {
                    const task = entry.taskId ? taskMap.get(entry.taskId) : null
                    return (
                      <div
                        key={entry.id}
                        data-schedule-row
                        className={cn(
                          'grid grid-cols-[1.25rem_minmax(220px,320px)_110px_minmax(140px,220px)_120px_1fr] items-center gap-3 px-6 py-2.5 text-sm',
                          dragOverId === entry.id && 'bg-accent',
                        )}
                        onDragOver={(event) => {
                          event.preventDefault()
                          if (dragId.current && dragId.current !== entry.id) setDragOverId(entry.id)
                        }}
                        onDragLeave={() => setDragOverId((current) => (current === entry.id ? null : current))}
                        onDrop={(event) => {
                          event.preventDefault()
                          const fromId = event.dataTransfer.getData('text/plain') || dragId.current
                          setDragOverId(null)
                          dragId.current = null
                          if (fromId) void reorderDay(day.key, fromId, entry.id)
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
                          }}
                        >
                          <GripVertical className="h-4 w-4" />
                        </button>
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
                        <div className="min-w-0">
                          <InlineEstimatePopover
                            minutes={entry.plannedMinutes}
                            onSave={(nextMinutes) => patchEntry.mutate({ id: entry.id, values: { plannedMinutes: nextMinutes } })}
                          />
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
              )}
            </SectionGroup>
            )
          })
        )}
      </div>
      <Sheet open={isSheetOpen} onOpenChange={(open) => { if (!open) setIsSheetOpen(false) }}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{sheetEntry?.id ? 'Редактировать запись' : 'Новая запись'}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
        <ScheduleEntryForm
          entry={sheetEntry}
          tasks={tasks}
          onSubmit={async (values) => {
            if (sheetEntry?.id) {
              await updateEntry.mutateAsync({ id: sheetEntry.id, values })
              return
            }

            await createEntry.mutateAsync(values)
          }}
          onDelete={sheetEntry?.id ? async () => setDeleteEntryId(sheetEntry.id) : null}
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
  onSubmit,
  onDelete,
}: {
  entry: ScheduleEntry | null
  tasks: Task[]
  onSubmit: (values: ScheduleEntryPayload) => Promise<void>
  onDelete: (() => Promise<void>) | null
}) => {
  const {
    handleSubmit,
    control,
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
      <Field label="День" error={errors.entryDate?.message}>
        <Controller
          control={control}
          name="entryDate"
          render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} placeholder="Выберите день" />}
        />
      </Field>
      <Field label="Текст" error={errors.content?.message}>
        <Controller
          control={control}
          name="content"
          render={({ field }) => (
            <RichTextEditor value={field.value ?? ''} onChange={field.onChange} placeholder="Что нужно сделать" />
          )}
        />
      </Field>
      <Field label="Статус" error={errors.status?.message}>
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <Select
              value={field.value}
              onChange={field.onChange}
              options={scheduleStatusOptions}
            />
          )}
        />
      </Field>
      <Field label="Планируемое время" error={errors.plannedHours?.message ?? errors.plannedMinutePart?.message}>
        <div className="grid grid-cols-2 gap-2">
          <Controller
            control={control}
            name="plannedHours"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  max={24}
                  value={field.value}
                  onChange={(event) => field.onChange(event.target.value === '' ? 0 : Number(event.target.value))}
                />
                <span className="text-sm text-muted-foreground">ч</span>
              </div>
            )}
          />
          <Controller
            control={control}
            name="plannedMinutePart"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  max={59}
                  value={field.value}
                  onChange={(event) => field.onChange(event.target.value === '' ? 0 : Number(event.target.value))}
                />
                <span className="text-sm text-muted-foreground">мин</span>
              </div>
            )}
          />
        </div>
      </Field>
      <Field label="Связанная задача" error={errors.taskId?.message}>
        <Controller
          control={control}
          name="taskId"
          render={({ field }) => (
            <Select
              value={field.value ?? ''}
              onChange={field.onChange}
              placeholder="Без задачи"
              options={[
                { value: 'none', label: 'Без задачи' },
                ...tasks.map((task) => ({
                  value: task.id,
                  label: `${task.title} — ${formatDateTimeLabel(task.startAt)}`,
                })),
              ]}
            />
          )}
        />
      </Field>
      <div className="flex items-center justify-between pt-2">
        <div>
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                void onDelete()
              }}
            >
              Удалить
            </Button>
          ) : null}
        </div>
        <Button type="submit" disabled={isSubmitting}>
          {entry?.id ? 'Сохранить' : 'Создать запись'}
        </Button>
      </div>
    </form>
  )
}
