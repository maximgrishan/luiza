import { zodResolver } from '@hookform/resolvers/zod'
import type { ScheduleEntry, ScheduleEntryPayload, Task } from '@laiza/shared'
import { scheduleEntryPayloadSchema } from '@laiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addMonths, addWeeks, eachDayOfInterval, format, subMonths, subWeeks } from 'date-fns'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import {
  Button,
  EmptyState,
  Field,
  InputClassName,
  LoadingBlock,
  PageHeader,
  SectionGroup,
  Sheet,
  Tabs,
  TextareaClassName,
} from '../components/ui'
import { api } from '../lib/api'
import { buildMonthRange, buildWeekRange, formatDateLabel, formatRangeDate } from '../lib/utils'

type ViewMode = 'week' | 'month'

const scheduleEntryFormSchema = z.object({
  entryDate: z.string().min(1),
  content: z.string().trim().min(1),
  taskId: z.string().optional(),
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
      label: format(day, mode === 'week' ? 'EEEE, d MMM' : 'd MMMM'),
      items: entries.filter((entry) => entry.entryDate === format(day, 'yyyy-MM-dd')),
    }))
  }, [days, scheduleQuery.data?.items, mode])

  return (
    <div className="min-h-screen bg-[var(--surface)]">
      <PageHeader
        title="Расписание"
        tabs={
          <Tabs
            active={mode}
            onChange={(value) => setMode(value as ViewMode)}
            items={[
              { value: 'week', label: 'Неделя' },
              { value: 'month', label: 'Месяц' },
            ]}
          />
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
      <div className="space-y-4 px-8 py-6">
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
                      sortOrder: 0,
                      createdAt: '',
                      updatedAt: '',
                    })
                    setIsSheetOpen(true)
                  }}
                  className="text-[12px] font-medium text-[var(--accent)]"
                >
                  + Добавить
                </button>
              }
            >
              {day.items.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-[var(--text-muted)]">Нет записей</div>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {day.items.map((entry) => {
                    const task = entry.taskId ? taskMap.get(entry.taskId) : null
                    return (
                      <div key={entry.id} className="grid h-11 grid-cols-[minmax(260px,2fr)_1fr_auto] items-center gap-4 px-5 text-[13px]">
                        <div className="truncate">{entry.content}</div>
                        <div className="truncate text-[var(--text-secondary)]">{task ? task.title : 'Без задачи'}</div>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSheetEntry(entry)
                              setIsSheetOpen(true)
                            }}
                            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface)]"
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
                            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface)]"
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
      <Sheet open={isSheetOpen} title={sheetEntry?.id ? 'Редактировать запись' : 'Новая запись'} onClose={() => setIsSheetOpen(false)}>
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
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleEntryFormValues>({
    resolver: zodResolver(scheduleEntryFormSchema),
    defaultValues: entry
      ? {
          entryDate: entry.entryDate || format(new Date(), 'yyyy-MM-dd'),
          content: entry.content ?? '',
          taskId: entry.taskId ?? '',
          sortOrder: entry.sortOrder,
        }
      : {
          entryDate: format(new Date(), 'yyyy-MM-dd'),
          content: '',
          taskId: '',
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
            taskId: values.taskId || null,
          }),
        ),
      )}
    >
      <Field label="День" error={errors.entryDate?.message}>
        <input type="date" className={InputClassName} {...register('entryDate')} />
      </Field>
      <Field label="Текст" error={errors.content?.message}>
        <textarea className={TextareaClassName} placeholder="Что нужно сделать" {...register('content')} />
      </Field>
      <Field label="Связанная задача" error={errors.taskId?.message}>
        <select className={InputClassName} {...register('taskId')}>
          <option value="">Без задачи</option>
          {tasks.map((task) => (
            <option key={task.id} value={task.id}>
              {task.title} — {formatDateLabel(task.startAt)}
            </option>
          ))}
        </select>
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
