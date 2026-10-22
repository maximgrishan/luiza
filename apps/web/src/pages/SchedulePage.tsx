import { zodResolver } from '@hookform/resolvers/zod'
import type { ScheduleEntry, ScheduleEntryPayload, Task } from '@luiza/shared'
import { scheduleEntryPayloadSchema, plainTextFromHtml, type ScheduleStatus } from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addMonths, addWeeks, eachDayOfInterval, format, subMonths, subWeeks } from 'date-fns'
import { ru } from 'date-fns/locale'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { DatePicker, Select } from '../components/form-controls'
import { RichTextEditor } from '../components/rich-text-editor'
import {
  Button,
  EmptyState,
  Field,
  LoadingBlock,
  PageHeader,
  SectionGroup,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  StatusBadge,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../components/ui'
import { api } from '../lib/api'
import { scheduleStatusLabel } from '../lib/labels'
import { buildMonthRange, buildWeekRange, formatDateTimeLabel, formatRangeDate } from '../lib/utils'

type ViewMode = 'week' | 'month'

const scheduleStatusOptions: { value: ScheduleStatus; label: string }[] = [
  { value: 'not_started', label: scheduleStatusLabel.not_started },
  { value: 'in_progress', label: scheduleStatusLabel.in_progress },
  { value: 'done', label: scheduleStatusLabel.done },
]

const scheduleStatusTone: Record<ScheduleStatus, 'gray' | 'yellow' | 'green'> = {
  not_started: 'gray',
  in_progress: 'yellow',
  done: 'green',
}

const scheduleEntryFormSchema = z.object({
  entryDate: z.string().min(1),
  content: z.string().max(32000).refine((value) => plainTextFromHtml(value).length > 0, 'Введите текст'),
  taskId: z.string().optional(),
  status: z.enum(['not_started', 'in_progress', 'done']),
  sortOrder: z.number().int().optional(),
})

type ScheduleEntryFormValues = z.infer<typeof scheduleEntryFormSchema>

export const SchedulePage = () => {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<ViewMode>('week')
  const [anchorDate, setAnchorDate] = useState(new Date())
  const [sheetEntry, setSheetEntry] = useState<ScheduleEntry | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)

  const range = mode === 'week' ? buildWeekRange(anchorDate) : buildMonthRange(anchorDate)
  const from = formatRangeDate(range.from)
  const to = formatRangeDate(range.to)

  const scheduleQuery = useQuery({
    queryKey: ['schedule', mode, from, to],
    queryFn: () => api.listSchedule(from, to),
  })

  const tasksQuery = useQuery({
    queryKey: ['tasks', 'schedule-options'],
    queryFn: () => api.listTasks(new URLSearchParams()),
  })

  const createEntry = useMutation({
    mutationFn: api.createScheduleEntry,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['schedule'] })
      setIsSheetOpen(false)
      setSheetEntry(null)
    },
  })

  const updateEntry = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: ScheduleEntryPayload }) => {
      await api.updateScheduleEntry(id, values)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['schedule'] })
      setIsSheetOpen(false)
      setSheetEntry(null)
    },
  })

  const deleteEntry = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteScheduleEntry(id)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['schedule'] })
      setIsSheetOpen(false)
      setSheetEntry(null)
    },
  })

  const days = eachDayOfInterval({ start: range.from, end: range.to })
  const tasks = tasksQuery.data?.items ?? []
  const taskMap = new Map(tasks.map((task) => [task.id, task]))

  const grouped = useMemo(() => {
    const entries = scheduleQuery.data?.items ?? []

    return days.map((day) => ({
      key: format(day, 'yyyy-MM-dd'),
      label: format(day, mode === 'week' ? 'EEEE, d MMM' : 'd MMMM', { locale: ru }),
      items: entries.filter((entry) => entry.entryDate === format(day, 'yyyy-MM-dd')),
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
        ) : grouped.every((day) => day.items.length === 0) ? (
          <EmptyState title="План на период пуст" description="Добавьте запись и распределите задачи или текст по дням." />
        ) : (
          grouped.map((day) => (
            <SectionGroup
              key={day.key}
              title={day.label}
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSheetEntry({
                      id: '',
                      userId: '',
                      entryDate: day.key,
                      content: '',
                      taskId: null,
                      status: 'not_started',
                      sortOrder: 0,
                      createdAt: '',
                      updatedAt: '',
                    })
                    setIsSheetOpen(true)
                  }}
                  className="text-xs font-medium text-primary"
                >
                  + Добавить
                </button>
              }
            >
              {day.items.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-muted-foreground">Нет записей</div>
              ) : (
                <div className="divide-y divide-border">
                  {day.items.map((entry) => {
                    const task = entry.taskId ? taskMap.get(entry.taskId) : null
                    return (
                      <div key={entry.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div className="truncate">{plainTextFromHtml(entry.content) || '—'}</div>
                          <div className="truncate text-muted-foreground">{task ? task.title : 'Без задачи'}</div>
                        </div>
                        <StatusBadge label={scheduleStatusLabel[entry.status]} tone={scheduleStatusTone[entry.status]} />
                        <div className="flex shrink-0 justify-end">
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
                            onClick={() => {
                              if (window.confirm('Удалить запись?')) {
                                void deleteEntry.mutateAsync(entry.id)
                              }
                            }}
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
          ))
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
          onDelete={
            sheetEntry?.id
              ? async () => {
                  if (window.confirm('Удалить запись?')) {
                    await deleteEntry.mutateAsync(sheetEntry.id)
                  }
                }
              : null
          }
        />
          </div>
        </SheetContent>
      </Sheet>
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
          sortOrder: entry.sortOrder,
        }
      : {
          entryDate: format(new Date(), 'yyyy-MM-dd'),
          content: '',
          taskId: 'none',
          status: 'not_started',
          sortOrder: 0,
        },
  })

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit(async (values) =>
        onSubmit(
          scheduleEntryPayloadSchema.parse({
            ...values,
            taskId: !values.taskId || values.taskId === 'none' ? null : values.taskId,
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
