import { zodResolver } from '@hookform/resolvers/zod'
import type {
  ActiveTimerInfo,
  PaymentType,
  ProfileBundle,
  Project,
  Task,
  TaskPaymentStatus,
  TaskStatus,
  TaskStatusConfig,
  TaskStatusTone,
  TaskTimeEntry,
  TaskUpdate,
} from '@luiza/shared'
import { DEFAULT_TASK_STATUSES, formatTaskCode, plainTextFromHtml, taskPayloadSchema } from '@luiza/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { differenceInCalendarDays } from 'date-fns'
import {
  ArrowLeft,
  Banknote,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Circle,
  CircleDot,
  Clock3,
  Copy,
  CornerDownRight,
  FolderKanban,
  GripVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  SlidersHorizontal,
  Timer,
  Trash2,
  Wallet,
} from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { DateTimePicker, SearchableSelect, Select } from '../components/form-controls'
import { PropertyRow, sheetFooterClass } from '../components/property-row'
import { InlineEstimatePopover, InlineStatusSelect, type StatusOption } from '../components/inline-controls'
import { RichTextEditor } from '../components/rich-text-editor'
import {
  TaskSubtasksSection,
  TaskTimeSection,
  TaskTopActionBar,
  clearAllLocalTimerStarts,
  clearLocalTimerStart,
  computeTaskEarnedAmount,
  formatDurationCompact,
  isLocalTimerRunning,
  formatDurationVerbose,
  formatTimerClock,
  getElapsedSecondsSnapshot,
  registerLocalTimerStart,
  useLiveElapsedSeconds,
} from '../components/task-sheet-sections'
import { TasksPageSkeleton } from '../components/page-skeletons'
import {
  Badge,
  Button,
  ConfirmDeleteDialog,
  EmptyState,
  Input,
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
import {
  currencyOptions,
  formatMoney,
  getCurrencySymbol,
  paymentTypeLabel,
  taskPaymentStatusLabel,
} from '../lib/labels'
import { cn, formatTaskDateRange, getTaskGroupLabel, groupBy, toIsoDateTime } from '../lib/utils'

const taskTableColumns =
  'grid-cols-[1.5rem_minmax(180px,1.7fr)_minmax(168px,1fr)_minmax(96px,0.75fr)_minmax(130px,0.9fr)_minmax(108px,0.75fr)_minmax(76px,0.55fr)_auto]'

const paymentTypeOptions: { value: PaymentType; label: string }[] = [
  { value: 'none', label: paymentTypeLabel.none },
  { value: 'fixed', label: paymentTypeLabel.fixed },
  { value: 'hourly', label: paymentTypeLabel.hourly },
]

const taskPaymentStatusOptions: StatusOption<TaskPaymentStatus>[] = [
  { value: 'unpaid', label: taskPaymentStatusLabel.unpaid, tone: 'gray' },
  { value: 'partial', label: taskPaymentStatusLabel.partial, tone: 'yellow' },
  { value: 'paid', label: taskPaymentStatusLabel.paid, tone: 'green' },
]

const taskFormSchema = z
  .object({
    projectId: z.uuid('Выберите проект'),
    parentTaskId: z.string().nullable().optional(),
    title: z.string().trim().min(1, 'Введите название'),
    description: z.string().max(32000, 'Описание слишком длинное').optional(),
    startAt: z.string(),
    endAt: z.string(),
    plannedHours: z.number().int().min(0, 'Часы не могут быть отрицательными'),
    plannedMinutePart: z.number().int().min(0, 'Минуты не могут быть отрицательными').max(59, 'Минуты должны быть от 0 до 59'),
    paymentType: z.enum(['none', 'fixed', 'hourly']),
    paymentStatus: z.enum(['unpaid', 'partial', 'paid']),
    paidAmount: z.number().nonnegative('Сумма не может быть отрицательной'),
    currency: z.string().min(1),
    paymentAmount: z.number().nonnegative('Сумма не может быть отрицательной'),
    hourlyRate: z.number().nonnegative('Ставка не может быть отрицательной').nullable(),
    status: z.string().trim().min(1, 'Выберите статус').max(60),
  })
  .superRefine((value, ctx) => {
    if (value.startAt && value.endAt && new Date(value.endAt).getTime() < new Date(value.startAt).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endAt'],
        message: 'Дата окончания должна быть позже даты начала',
      })
    }
    if (value.paymentType === 'hourly' && (value.hourlyRate == null || Number.isNaN(value.hourlyRate))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hourlyRate'],
        message: 'Укажите ставку в час',
      })
    }
  })

type TaskFormValues = z.infer<typeof taskFormSchema>

const toTaskPayload = (values: TaskFormValues) =>
  taskPayloadSchema.parse({
    projectId: values.projectId,
    parentTaskId: values.parentTaskId ?? null,
    title: values.title,
    description: values.description && plainTextFromHtml(values.description) ? values.description : null,
    startAt: values.startAt ? toIsoDateTime(values.startAt) : null,
    endAt: values.endAt ? toIsoDateTime(values.endAt) : null,
    paymentType: values.paymentType,
    paymentStatus: values.paymentType === 'none' ? 'unpaid' : values.paymentStatus,
    paidAmount: values.paymentType !== 'none' && values.paymentStatus === 'partial' ? values.paidAmount : 0,
    currency: values.currency,
    paymentAmount: values.paymentType === 'fixed' ? values.paymentAmount : 0,
    hourlyRate: values.paymentType === 'hourly' ? values.hourlyRate : null,
    plannedMinutes: values.plannedHours * 60 + values.plannedMinutePart || null,
    status: values.status,
  })

const formatDaySpan = (startAt: string, endAt: string) => {
  if (!startAt || !endAt) return null
  const days = differenceInCalendarDays(new Date(endAt), new Date(startAt))
  if (!Number.isFinite(days) || days < 0) return null
  if (days === 0) return 'тот же день'
  const mod10 = days % 10
  const mod100 = days % 100
  const word = mod10 === 1 && mod100 !== 11 ? 'день' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'дня' : 'дней'
  return `${days} ${word}`
}

const statusToneSelectOptions: { value: TaskStatusTone; label: string; icon: React.ReactNode }[] = [
  { value: 'gray', label: 'Серый', icon: <span className="inline-block size-3 shrink-0 rounded-full bg-muted-foreground/50" /> },
  { value: 'yellow', label: 'Жёлтый', icon: <span className="inline-block size-3 shrink-0 rounded-full bg-chart-4" /> },
  { value: 'orange', label: 'Оранжевый', icon: <span className="inline-block size-3 shrink-0 rounded-full bg-orange-500" /> },
  { value: 'red', label: 'Красный', icon: <span className="inline-block size-3 shrink-0 rounded-full bg-destructive" /> },
  { value: 'pink', label: 'Розовый', icon: <span className="inline-block size-3 shrink-0 rounded-full bg-pink-500" /> },
  { value: 'purple', label: 'Фиолетовый', icon: <span className="inline-block size-3 shrink-0 rounded-full bg-purple-500" /> },
  { value: 'blue', label: 'Синий', icon: <span className="inline-block size-3 shrink-0 rounded-full bg-chart-3" /> },
  { value: 'cyan', label: 'Бирюзовый', icon: <span className="inline-block size-3 shrink-0 rounded-full bg-cyan-500" /> },
  { value: 'green', label: 'Зелёный', icon: <span className="inline-block size-3 shrink-0 rounded-full bg-chart-2" /> },
]

const TaskStatusesSheetForm = ({
  statuses,
  onSave,
}: {
  statuses: TaskStatusConfig[]
  onSave: (next: TaskStatusConfig[]) => Promise<void>
}) => {
  const [items, setItems] = useState<TaskStatusConfig[]>(statuses)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dragIdRef = useRef<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)

  const reorderItems = (fromId: string, toId: string) => {
    if (fromId === toId) return
    setItems((current) => {
      const fromIdx = current.findIndex((row) => row.id === fromId)
      const toIdx = current.findIndex((row) => row.id === toId)
      if (fromIdx === -1 || toIdx === -1) return current
      const next = [...current]
      const [moved] = next.splice(fromIdx, 1)
      next.splice(toIdx, 0, moved)
      return next
    })
  }

  const handleSave = async () => {
    const cleaned = items
      .map((item) => ({
        id: item.id,
        label: item.label.trim(),
        tone: item.tone,
      }))
      .filter((item) => item.label.length > 0)

    if (cleaned.length === 0) {
      setError('Должен остаться хотя бы один статус')
      return
    }
    setError(null)
    setSaving(true)
    try {
      await onSave(cleaned)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void handleSave()
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">Доступные статусы задач</span>
        <button
          type="button"
          onClick={() =>
            setItems((current) => [
              ...current,
              { id: `custom_${crypto.randomUUID().slice(0, 8)}`, label: '', tone: 'blue' },
            ])
          }
          className="text-xs font-medium text-primary hover:text-primary/80"
        >
          + Добавить статус
        </button>
      </div>

      <div className="space-y-2">
        {items.map((item) => {
          const isSystemDone = item.id === 'done'
          return (
            <div
              key={item.id}
              draggable
              onDragStart={(event) => {
                if ((event.target as HTMLElement).closest('input, button')) {
                  event.preventDefault()
                  return
                }
                dragIdRef.current = item.id
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', item.id)
              }}
              onDragOver={(event) => {
                if (!dragIdRef.current || dragIdRef.current === item.id) return
                event.preventDefault()
                if (dragOverId !== item.id) setDragOverId(item.id)
              }}
              onDragLeave={() => {
                setDragOverId((current) => (current === item.id ? null : current))
              }}
              onDrop={(event) => {
                event.preventDefault()
                const fromId = dragIdRef.current
                dragIdRef.current = null
                setDragOverId(null)
                if (fromId && fromId !== item.id) reorderItems(fromId, item.id)
              }}
              onDragEnd={() => {
                dragIdRef.current = null
                setDragOverId(null)
              }}
              className={cn(
                'flex items-center gap-2 rounded-md transition-colors',
                dragOverId === item.id && 'ring-2 ring-foreground/20',
              )}
            >
              <span
                title="Перетащить для изменения порядка"
                className="flex size-6 shrink-0 cursor-grab items-center justify-center text-muted-foreground/60 hover:text-foreground active:cursor-grabbing"
              >
                <GripVertical className="size-4" />
              </span>
              <Input
                value={item.label}
                placeholder="Название статуса"
                className="h-8 flex-1 text-sm"
                onChange={(event) =>
                  setItems((current) =>
                    current.map((row) => (row.id === item.id ? { ...row, label: event.target.value } : row)),
                  )
                }
              />
              <div className="w-36 shrink-0 [&_button]:w-full">
                <Select
                  value={item.tone}
                  onChange={(nextTone) =>
                    setItems((current) =>
                      current.map((row) =>
                        row.id === item.id ? { ...row, tone: nextTone as TaskStatusTone } : row,
                      ),
                    )
                  }
                  options={statusToneSelectOptions}
                />
              </div>
              <button
                type="button"
                disabled={isSystemDone || items.length <= 1}
                title={isSystemDone ? 'Системный статус «Готово» нельзя удалить' : 'Удалить статус'}
                onClick={() => setItems((current) => current.filter((row) => row.id !== item.id))}
                className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          )
        })}
      </div>

      {error ? <p className="text-xs text-destructive">{error}</p> : null}

      <div className={sheetFooterClass}>
        <div />
        <Button type="submit" loading={saving}>
          Сохранить
        </Button>
      </div>
    </form>
  )
}

const TaskForm = ({
  projects,
  statusOptions,
  task,
  defaultParentTaskId,
  subtasks,
  onSubmit,
  onDelete,
  onStatusChange,
  onPaymentStatusChange,
  onPaidAmountChange,
  onStartTimer,
  onStopTimer,
  onAddLiveSubtask,
  onToggleSubtask,
  onOpenSubtask,
  onDeleteSubtask,
  onSyncTrackedSeconds,
}: {
  projects: Project[]
  statusOptions: StatusOption<TaskStatus>[]
  task: Task | null
  defaultParentTaskId: string | null
  subtasks: Task[]
  onSubmit: (values: TaskFormValues, draftSubtasks: string[]) => Promise<void>
  onDelete: (() => Promise<void>) | null
  onStatusChange?: (nextStatus: TaskStatus) => void
  onPaymentStatusChange?: (nextPaymentStatus: TaskPaymentStatus) => void
  onPaidAmountChange?: (nextPaidAmount: number) => void
  onStartTimer?: () => void
  onStopTimer?: () => void
  onAddLiveSubtask?: (title: string) => Promise<void>
  onToggleSubtask?: (subtask: Task) => void
  onOpenSubtask?: (subtask: Task) => void
  onDeleteSubtask?: (subtaskId: string) => void
  onSyncTrackedSeconds?: (exactTrackedSeconds: number) => void
}) => {
  const defaultProject = projects[0]
  const [draftSubtasks, setDraftSubtasks] = useState<string[]>([])

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: task
      ? {
          projectId: task.projectId,
          parentTaskId: task.parentTaskId,
          title: task.title,
          description: task.description ?? '',
          startAt: task.startAt ?? '',
          endAt: task.endAt ?? '',
          plannedHours: task.plannedMinutes ? Math.floor(task.plannedMinutes / 60) : 0,
          plannedMinutePart: task.plannedMinutes ? task.plannedMinutes % 60 : 0,
          paymentType: task.paymentType,
          paymentStatus: task.paymentStatus ?? 'unpaid',
          paidAmount: task.paidAmount ?? 0,
          currency: task.currency ?? 'USD',
          paymentAmount: task.paymentAmount,
          hourlyRate: task.hourlyRate,
          status: task.status,
        }
      : {
          projectId: defaultProject?.id ?? '',
          parentTaskId: defaultParentTaskId,
          title: '',
          description: '',
          startAt: '',
          endAt: '',
          plannedHours: 0,
          plannedMinutePart: 0,
          paymentType: defaultProject?.paymentType === 'hourly' ? 'hourly' : 'none',
          paymentStatus: 'unpaid',
          paidAmount: 0,
          currency: defaultProject?.currency ?? 'USD',
          paymentAmount: 0,
          hourlyRate: defaultProject?.paymentType === 'hourly' ? defaultProject.hourlyRate : null,
          status: 'todo',
        },
  })

  // Keep form status synced when task status is toggled externally (e.g. from table or top button)
  useEffect(() => {
    if (task) {
      setValue('status', task.status)
      setValue('paymentStatus', task.paymentStatus ?? 'unpaid')
      setValue('paidAmount', task.paidAmount ?? 0)
    }
  }, [task?.status, task?.paymentStatus, task, setValue])

  const startAt = useWatch({ control, name: 'startAt' })
  const endAt = useWatch({ control, name: 'endAt' })
  const watchedStatus = useWatch({ control, name: 'status' })
  const paymentType = useWatch({ control, name: 'paymentType' })
  const watchedPaymentStatus = useWatch({ control, name: 'paymentStatus' })
  const currency = useWatch({ control, name: 'currency' })
  const hourlyRate = useWatch({ control, name: 'hourlyRate' })
  const paymentAmount = useWatch({ control, name: 'paymentAmount' })
  const daySpan = formatDaySpan(startAt, endAt)

  const liveElapsed = useLiveElapsedSeconds(task?.id, task?.timerStartedAt)
  const totalTrackedSeconds = (task?.trackedSeconds ?? 0) + liveElapsed
  const liveHourlyEarned = paymentType === 'hourly' && hourlyRate ? (totalTrackedSeconds / 3600) * hourlyRate : 0
  const currentEarned = paymentType === 'fixed' ? paymentAmount : paymentType === 'hourly' ? liveHourlyEarned : 0

  const isSubtask = Boolean(task?.parentTaskId ?? defaultParentTaskId)
  const doneSubtasksCount = subtasks.filter((item) => item.status === 'done').length

  const projectOptions = projects.map((project) => ({
    value: project.id,
    label: project.name,
    icon: <ProjectDot color={project.color} />,
  }))

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => {
        await onSubmit(values, draftSubtasks)
      })}
    >
      {task && onStartTimer && onStopTimer ? (
        <TaskTopActionBar
          task={task}
          isDone={watchedStatus === 'done'}
          onToggleDone={() => {
            const nextStatus: TaskStatus = watchedStatus === 'done' ? 'todo' : 'done'
            setValue('status', nextStatus)
            onStatusChange?.(nextStatus)
          }}
          onStartTimer={onStartTimer}
          onStopTimer={onStopTimer}
        />
      ) : null}

      <div className="space-y-1.5">
        <input
          className="w-full border-0 bg-transparent px-0 text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground/70"
          placeholder={isSubtask ? 'Название подзадачи' : 'Название задачи'}
          {...register('title')}
        />
        {errors.title?.message ? <p className="text-xs text-destructive">{errors.title.message}</p> : null}

        {task && ((!isSubtask && subtasks.length > 0) || totalTrackedSeconds > 0 || currentEarned > 0) ? (
          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-muted-foreground">
            {!isSubtask && subtasks.length > 0 ? (
              <span>
                Подзадачи: {doneSubtasksCount}/{subtasks.length}
              </span>
            ) : null}
            {totalTrackedSeconds > 0 ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Timer className="size-3.5" />
                {formatDurationVerbose(totalTrackedSeconds)}
              </span>
            ) : null}
            {currentEarned > 0 ? (
              <span className="font-medium text-foreground">
                К оплате: {formatMoney(currentEarned, currency)}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="space-y-0.5">
        <PropertyRow icon={FolderKanban} label="Проект" error={errors.projectId?.message}>
          <Controller
            control={control}
            name="projectId"
            render={({ field }) => (
              <SearchableSelect
                value={field.value}
                onChange={(nextProjectId) => {
                  field.onChange(nextProjectId)
                  if (!task) {
                    const nextProject = projects.find((p) => p.id === nextProjectId)
                    if (nextProject) {
                      setValue('currency', nextProject.currency ?? 'USD')
                      if (nextProject.paymentType === 'hourly' && paymentType === 'none') {
                        setValue('paymentType', 'hourly')
                        setValue('hourlyRate', nextProject.hourlyRate)
                      }
                    }
                  }
                }}
                options={projectOptions}
                placeholder="Выберите проект"
                searchPlaceholder="Поиск по проекту…"
                emptyText="Проекты не найдены"
              />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Calendar} label="Дата" error={errors.startAt?.message ?? errors.endAt?.message}>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
            <Controller
              control={control}
              name="startAt"
              render={({ field }) => <DateTimePicker value={field.value} onChange={field.onChange} placeholder="Начало" />}
            />
            <span className="text-muted-foreground">–</span>
            <Controller
              control={control}
              name="endAt"
              render={({ field }) => <DateTimePicker value={field.value} onChange={field.onChange} placeholder="Конец" />}
            />
            {daySpan ? <Badge variant="secondary" className="ml-1">{daySpan}</Badge> : null}
          </div>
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
        <PropertyRow icon={CircleDot} label="Статус" error={errors.status?.message}>
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <Select
                value={field.value}
                onChange={(nextValue) => {
                  const nextStatus = nextValue as TaskStatus
                  field.onChange(nextStatus)
                  if (task) {
                    onStatusChange?.(nextStatus)
                  }
                }}
                options={statusOptions}
              />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Banknote} label="Оплата" error={errors.paymentType?.message}>
          <Controller
            control={control}
            name="paymentType"
            render={({ field }) => <Select value={field.value} onChange={field.onChange} options={paymentTypeOptions} />}
          />
        </PropertyRow>
        {paymentType === 'fixed' ? (
          <>
            <PropertyRow icon={Wallet} label="Стоимость" error={errors.paymentAmount?.message}>
              <Controller
                control={control}
                name="paymentAmount"
                render={({ field }) => (
                  <Input
                    className="h-8 w-28"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={field.value === 0 ? '' : field.value}
                    onChange={(event) => field.onChange(event.target.value === '' ? 0 : Number(event.target.value))}
                  />
                )}
              />
              <Controller
                control={control}
                name="currency"
                render={({ field }) => <Select value={field.value} onChange={field.onChange} options={currencyOptions} />}
              />
            </PropertyRow>
            <PropertyRow icon={CheckCheck} label="Расчёт" error={errors.paymentStatus?.message}>
              <Controller
                control={control}
                name="paymentStatus"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onChange={(nextValue) => {
                      const nextPaymentStatus = nextValue as TaskPaymentStatus
                      field.onChange(nextPaymentStatus)
                      if (task) {
                        onPaymentStatusChange?.(nextPaymentStatus)
                      }
                    }}
                    options={taskPaymentStatusOptions}
                  />
                )}
              />
            </PropertyRow>
            {watchedPaymentStatus === 'partial' ? (
              <PropertyRow icon={Wallet} label="Оплачено" error={errors.paidAmount?.message}>
                <Controller
                  control={control}
                  name="paidAmount"
                  render={({ field }) => (
                    <Input
                      className="h-8 w-28"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={field.value === 0 ? '' : field.value}
                      onChange={(event) => field.onChange(event.target.value === '' ? 0 : Number(event.target.value))}
                      onBlur={() => {
                        if (task) onPaidAmountChange?.(field.value)
                      }}
                    />
                  )}
                />
                <span className="text-sm text-muted-foreground">{getCurrencySymbol(currency)}</span>
              </PropertyRow>
            ) : null}
          </>
        ) : paymentType === 'hourly' ? (
          <>
            <PropertyRow icon={Wallet} label="Ставка в час" error={errors.hourlyRate?.message}>
              <Controller
                control={control}
                name="hourlyRate"
                render={({ field }) => (
                  <Input
                    className="h-8 w-24"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={field.value == null || field.value === 0 ? '' : field.value}
                    onChange={(event) => field.onChange(event.target.value === '' ? null : Number(event.target.value))}
                  />
                )}
              />
              <Controller
                control={control}
                name="currency"
                render={({ field }) => <Select value={field.value} onChange={field.onChange} options={currencyOptions} />}
              />
              <span className="text-xs text-muted-foreground">/ ч</span>
              {hourlyRate && totalTrackedSeconds > 0 ? (
                <Badge variant="secondary" className="ml-1 tabular-nums">
                  {formatMoney(liveHourlyEarned, currency)}
                </Badge>
              ) : null}
            </PropertyRow>
            <PropertyRow icon={CheckCheck} label="Расчёт" error={errors.paymentStatus?.message}>
              <Controller
                control={control}
                name="paymentStatus"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onChange={(nextValue) => {
                      const nextPaymentStatus = nextValue as TaskPaymentStatus
                      field.onChange(nextPaymentStatus)
                      if (task) {
                        onPaymentStatusChange?.(nextPaymentStatus)
                      }
                    }}
                    options={taskPaymentStatusOptions}
                  />
                )}
              />
            </PropertyRow>
            {watchedPaymentStatus === 'partial' ? (
              <PropertyRow icon={Wallet} label="Оплачено" error={errors.paidAmount?.message}>
                <Controller
                  control={control}
                  name="paidAmount"
                  render={({ field }) => (
                    <Input
                      className="h-8 w-28"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={field.value === 0 ? '' : field.value}
                      onChange={(event) => field.onChange(event.target.value === '' ? 0 : Number(event.target.value))}
                      onBlur={() => {
                        if (task) onPaidAmountChange?.(field.value)
                      }}
                    />
                  )}
                />
                <span className="text-sm text-muted-foreground">{getCurrencySymbol(currency)}</span>
              </PropertyRow>
            ) : null}
          </>
        ) : null}
      </div>

      <div className="border-t border-border pt-4">
        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <RichTextEditor
              value={field.value ?? ''}
              onChange={field.onChange}
              placeholder="Добавьте описание, список или заметки…"
              autoFocus={false}
            />
          )}
        />
        {errors.description?.message ? <p className="mt-1 text-xs text-destructive">{errors.description.message}</p> : null}
      </div>

      {!isSubtask ? (
        <TaskSubtasksSection
          subtasks={subtasks}
          draftSubtasks={draftSubtasks}
          isNewTask={!task}
          onAddSubtask={async (subTitle) => {
            if (!task) {
              setDraftSubtasks((prev) => [...prev, subTitle])
              return
            }
            await onAddLiveSubtask?.(subTitle)
          }}
          onToggleSubtask={onToggleSubtask}
          onOpenSubtask={onOpenSubtask}
          onDeleteSubtask={onDeleteSubtask}
          onRemoveDraftSubtask={(index) => setDraftSubtasks((prev) => prev.filter((_, i) => i !== index))}
        />
      ) : null}

      {task && onSyncTrackedSeconds ? <TaskTimeSection task={task} onSyncTrackedSeconds={onSyncTrackedSeconds} /> : null}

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
        <Button type="submit" disabled={projects.length === 0} loading={isSubmitting}>
          {task ? 'Сохранить' : isSubtask ? 'Создать подзадачу' : 'Создать задачу'}
        </Button>
      </div>
    </form>
  )
}

const CopyTaskCodeButton = ({ code, className }: { code: string; className?: string }) => {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        void handleCopy()
      }}
      title={copied ? 'Скопировано' : `Скопировать ${code}`}
      className={cn(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground',
        className,
      )}
    >
      <span className="tabular-nums">{code}</span>
      {copied ? <Check className="size-3 shrink-0 text-chart-2" /> : <Copy className="size-3 shrink-0 opacity-60" />}
    </button>
  )
}

const TaskRowTimerChip = ({
  task,
  onStart,
  onStop,
}: {
  task: Task
  onStart: (taskId: string) => void
  onStop: (taskId: string) => void
}) => {
  const elapsed = useLiveElapsedSeconds(task.id, task.timerStartedAt)
  const isRunning = Boolean(task.timerStartedAt) || isLocalTimerRunning(task.id)
  const totalSeconds = task.trackedSeconds + elapsed

  if (isRunning) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onStop(task.id)
        }}
        title="Поставить таймер на паузу"
        className="inline-flex h-6 items-center gap-1.5 rounded-md bg-foreground px-2 font-mono text-[12px] leading-none font-medium tabular-nums text-background transition-colors hover:bg-foreground/90"
      >
        <Pause className="size-2.5 shrink-0 fill-current" />
        <span>{formatTimerClock(elapsed)}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onStart(task.id)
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

const TaskPaymentCell = ({
  task,
  onPaymentStatusChange,
}: {
  task: Task
  onPaymentStatusChange: (taskId: string, nextPaymentStatus: TaskPaymentStatus) => void
}) => {
  const elapsed = useLiveElapsedSeconds(task.id, task.timerStartedAt)
  const earned = computeTaskEarnedAmount(task, elapsed)
  const symbol = getCurrencySymbol(task.currency)

  if (task.paymentType === 'none') {
    return <div />
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
      <span className={cn('truncate font-medium', earned > 0 ? 'text-foreground' : 'text-muted-foreground')}>
        {formatMoney(earned, task.currency)}
      </span>
      <InlineStatusSelect
        value={task.paymentStatus ?? 'unpaid'}
        options={taskPaymentStatusOptions}
        onChange={(nextPaymentStatus) => onPaymentStatusChange(task.id, nextPaymentStatus)}
      />
      {task.paymentStatus === 'partial' ? (
        <span className="w-full text-[11px] text-muted-foreground">
          оплачено {formatMoney(task.paidAmount ?? 0, task.currency)}
        </span>
      ) : task.paymentType === 'hourly' ? (
        <span className="w-full truncate text-[11px] text-muted-foreground">
          {(task.hourlyRate ?? 0).toLocaleString('ru-RU')} {symbol}/ч
        </span>
      ) : null}
    </div>
  )
}

const TaskTable = ({
  tasks,
  subtasksByParentId,
  projectMap,
  statusOptions,
  onToggle,
  onStatusChange,
  onPaymentStatusChange,
  onEstimateChange,
  onStartTimer,
  onStopTimer,
  onAddSubtaskClick,
  onEdit,
  onDelete,
}: {
  tasks: Task[]
  subtasksByParentId: Map<string, Task[]>
  projectMap: Map<string, Project>
  statusOptions: StatusOption<TaskStatus>[]
  onToggle: (task: Task) => void
  onStatusChange: (taskId: string, nextStatus: TaskStatus) => void
  onPaymentStatusChange: (taskId: string, nextPaymentStatus: TaskPaymentStatus) => void
  onEstimateChange: (taskId: string, nextMinutes: number | null) => void
  onStartTimer: (taskId: string) => void
  onStopTimer: (taskId: string) => void
  onAddSubtaskClick: (parentTask: Task) => void
  onEdit: (task: Task) => void
  onDelete: (taskId: string, hasSubtasks?: boolean) => void
}) => {
  const renderRow = (task: Task, isSubtask: boolean) => {
    const project = projectMap.get(task.projectId)
    const dateRange = formatTaskDateRange(task.startAt, task.endAt)
    const subtasks = isSubtask ? [] : (subtasksByParentId.get(task.id) ?? [])
    const doneSubtasks = subtasks.filter((s) => s.status === 'done').length

    return (
      <div
        key={task.id}
        className={cn(
          'group col-span-full grid grid-cols-subgrid items-center gap-y-0.5 border-b border-border py-2.5 text-[13px] last:border-b-0',
          isSubtask && 'bg-muted/20 text-[12.5px]',
        )}
      >
        <button
          type="button"
          onClick={() => onToggle(task)}
          className={cn('flex h-4 w-4 items-center justify-center text-muted-foreground', isSubtask && 'ml-5')}
        >
          {task.status === 'done' ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4" />}
        </button>

        <div className={cn('flex min-w-0 items-center gap-1.5', isSubtask && 'pl-4')}>
          {isSubtask ? <CornerDownRight className="size-3.5 shrink-0 text-muted-foreground/70" /> : null}
          <button
            type="button"
            onClick={() => onEdit(task)}
            className={cn(
              'min-w-0 truncate text-left transition-colors hover:text-foreground/75',
              !isSubtask && 'font-medium',
              task.status === 'done' && 'text-muted-foreground line-through',
            )}
          >
            {task.title}
          </button>
          {!isSubtask && subtasks.length > 0 ? (
            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {doneSubtasks}/{subtasks.length}
            </span>
          ) : null}
        </div>

        <div className="space-y-0.5 text-[12px] text-muted-foreground">
          {dateRange ? <div className="whitespace-nowrap">{dateRange}</div> : null}
          <div className="grid grid-cols-[68px_minmax(0,1fr)] items-center gap-1.5">
            <div className="min-w-0">
              <InlineEstimatePopover
                minutes={task.plannedMinutes}
                placeholder="+ Оценка"
                className={cn(
                  '-ml-1.5 text-[12px]',
                  !task.plannedMinutes && 'opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100',
                )}
                onSave={(nextMinutes) => onEstimateChange(task.id, nextMinutes)}
              />
            </div>
            <div className="min-w-0">
              <TaskRowTimerChip task={task} onStart={onStartTimer} onStop={onStopTimer} />
            </div>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
          {project ? <ProjectDot color={project.color} /> : null}
          <span className="truncate">{project?.name ?? '—'}</span>
        </div>

        <TaskPaymentCell task={task} onPaymentStatusChange={onPaymentStatusChange} />

        <div>
          <InlineStatusSelect
            value={task.status}
            options={statusOptions}
            onChange={(nextStatus) => onStatusChange(task.id, nextStatus)}
          />
        </div>

        <div className="min-w-0">
          <CopyTaskCodeButton code={formatTaskCode(task, project)} className="-ml-1.5" />
        </div>

        <div className="flex items-center justify-end gap-0.5">
          {!isSubtask ? (
            <button
              type="button"
              title="Добавить подзадачу"
              onClick={() => onAddSubtaskClick(task)}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
            >
              <Plus className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            title="Редактировать"
            onClick={() => onEdit(task)}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Удалить"
            onClick={() => onDelete(task.id, subtasks.length > 0)}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <div className={cn('grid min-w-[800px] gap-x-4 px-5', taskTableColumns)}>
        <div className="col-span-full grid grid-cols-subgrid items-center border-b border-border py-2.5 text-[11px] font-medium uppercase text-muted-foreground">
          <span />
          <span>Наименование</span>
          <span>Срок и время</span>
          <span>Проект</span>
          <span>Оплата</span>
          <span>Статус</span>
          <span>Номер</span>
          <span />
        </div>
        {tasks.map((task) => {
          const subtasks = subtasksByParentId.get(task.id) ?? []
          return (
            <Fragment key={task.id}>
              {renderRow(task, false)}
              {subtasks.map((subtask) => renderRow(subtask, true))}
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}

export const TasksPage = () => {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [statusTab, setStatusTab] = useState<string>('all')
  const [statusesSheetOpen, setStatusesSheetOpen] = useState(false)
  const [sheetTaskId, setSheetTaskId] = useState<string | null>(null)
  const [newSubtaskParentId, setNewSubtaskParentId] = useState<string | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{ id: string; hasSubtasks?: boolean } | null>(null)

  const projectId = searchParams.get('projectId') ?? ''

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: api.getProfile,
  })

  const taskStatuses = useMemo<TaskStatusConfig[]>(() => {
    const raw = profileQuery.data?.profile?.taskStatuses
    return raw && raw.length > 0 ? raw : DEFAULT_TASK_STATUSES
  }, [profileQuery.data?.profile?.taskStatuses])

  const statusOptions = useMemo<StatusOption<TaskStatus>[]>(
    () =>
      taskStatuses.map((s) => ({
        value: s.id,
        label: s.label,
        tone: s.tone,
      })),
    [taskStatuses],
  )

  const updateTaskStatuses = useMutation({
    mutationFn: (nextStatuses: TaskStatusConfig[]) => api.updateProfile({ taskStatuses: nextStatuses }),
    onSuccess: ({ profile }) => {
      queryClient.setQueryData<ProfileBundle>(['profile'], (old) => (old ? { ...old, profile } : old))
      setStatusesSheetOpen(false)
    },
  })

  const projectsQuery = useQuery({
    queryKey: ['projects', false],
    queryFn: () => api.listProjects(false),
  })

  const tasksQuery = useQuery({
    queryKey: ['tasks', projectId],
    queryFn: () => {
      const query = new URLSearchParams()
      if (projectId) query.set('projectId', projectId)
      return api.listTasks(query)
    },
    placeholderData: keepPreviousData,
  })

  const allTasks = tasksQuery.data?.items ?? []
  const sheetTask = useMemo(
    () => (sheetTaskId ? (allTasks.find((item) => item.id === sheetTaskId) ?? null) : null),
    [allTasks, sheetTaskId],
  )
  const parentOfSheetTask = useMemo(
    () => (sheetTask?.parentTaskId ? (allTasks.find((item) => item.id === sheetTask.parentTaskId) ?? null) : null),
    [allTasks, sheetTask?.parentTaskId],
  )

  const updateTasksCache = (updater: (items: Task[]) => Task[]) => {
    queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) => {
      if (!old) return old
      return { items: updater(old.items) }
    })
  }

  const createTask = useMutation({
    mutationFn: async ({ values, draftSubtasks }: { values: TaskFormValues; draftSubtasks: string[] }) => {
      const payload = toTaskPayload(values)
      const created = await api.createTask(payload)
      const createdSubtasks: Task[] = []
      for (const subTitle of draftSubtasks) {
        const sub = await api.createTask(
          taskPayloadSchema.parse({
            projectId: created.item.projectId,
            parentTaskId: created.item.id,
            title: subTitle,
            description: null,
            startAt: null,
            endAt: null,
            paymentType: 'none',
            currency: created.item.currency,
            paymentAmount: 0,
            hourlyRate: null,
            plannedMinutes: null,
            status: 'todo',
          }),
        )
        createdSubtasks.push(sub.item)
      }
      return { item: created.item, createdSubtasks }
    },
    onSuccess: ({ item, createdSubtasks }) => {
      queryClient.setQueryData<{ items: Task[] }>(['tasks', projectId], (old) => {
        const additions = [item, ...createdSubtasks]
        if (!old) return { items: additions }
        if (projectId && item.projectId !== projectId) return old
        return { items: [...old.items, ...additions] }
      })
      setIsSheetOpen(false)
      setSheetTaskId(null)
      setNewSubtaskParentId(null)
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  const createQuickSubtask = useMutation({
    mutationFn: async ({ parentTask, title }: { parentTask: Task; title: string }) => {
      return api.createTask(
        taskPayloadSchema.parse({
          projectId: parentTask.projectId,
          parentTaskId: parentTask.id,
          title,
          description: null,
          startAt: null,
          endAt: null,
          paymentType: 'none',
          currency: parentTask.currency,
          paymentAmount: 0,
          hourlyRate: null,
          plannedMinutes: null,
          status: 'todo',
        }),
      )
    },
    onSuccess: ({ item }) => {
      updateTasksCache((items) => [...items, item])
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  const updateTask = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: TaskFormValues }) => api.updateTask(id, toTaskPayload(values)),
    onSuccess: ({ item }) => {
      updateTasksCache((items) =>
        items.map((task) => (task.id === item.id ? item : task)).filter((task) => task.status !== 'cancelled'),
      )
      setIsSheetOpen(false)
      setSheetTaskId(null)
      setNewSubtaskParentId(null)
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  const deleteTask = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteTask(id)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] })
      const snapshots = queryClient.getQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] })
      clearLocalTimerStart(id)
      updateTasksCache((items) => items.filter((task) => task.id !== id && task.parentTaskId !== id))
      if (sheetTaskId === id) {
        setIsSheetOpen(false)
        setSheetTaskId(null)
      }
      return { snapshots }
    },
    onError: (_error, _id, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  const patchTask = useMutation({
    mutationFn: async ({ taskId, values }: { taskId: string; values: TaskUpdate }) => {
      const { item } = await api.updateTask(taskId, values)
      return item
    },
    onMutate: async ({ taskId, values }) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] })
      const snapshots = queryClient.getQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] })
      updateTasksCache((items) =>
        items
          .map((item) => (item.id === taskId ? { ...item, ...values } : item))
          .filter((item) => item.status !== 'cancelled'),
      )
      return { snapshots }
    },
    onError: (_error, _variables, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSuccess: (updatedTask) => {
      updateTasksCache((items) =>
        items
          .map((item) => (item.id === updatedTask.id ? updatedTask : item))
          .filter((item) => item.status !== 'cancelled'),
      )
    },
  })

  const startTimer = useMutation({
    mutationFn: (taskId: string) => api.startTaskTimer(taskId),
    onMutate: async (taskId) => {
      const snapshots = queryClient.getQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] })
      const prevActiveTimer = queryClient.getQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'])
      const nowMs = Date.now()
      const nowIso = new Date(nowMs).toISOString()

      clearAllLocalTimerStarts()
      registerLocalTimerStart(taskId, nowMs)

      const targetTask = allTasks.find((t) => t.id === taskId)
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

      updateTasksCache((items) =>
        items.map((item) => {
          if (item.id === taskId) {
            return { ...item, timerStartedAt: nowIso }
          }
          if (item.timerStartedAt) {
            const elapsed = Math.max(1, getElapsedSecondsSnapshot(item.id, item.timerStartedAt, nowMs))
            return { ...item, timerStartedAt: null, trackedSeconds: item.trackedSeconds + elapsed }
          }
          return item
        }),
      )
      void queryClient.cancelQueries({ queryKey: ['tasks'] })
      return { snapshots, prevActiveTimer }
    },
    onError: (_err, taskId, context) => {
      clearLocalTimerStart(taskId)
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      if (context?.prevActiveTimer !== undefined) {
        queryClient.setQueryData(['active-timer'], context.prevActiveTimer)
      }
    },
    onSuccess: ({ item, stoppedEntries }) => {
      queryClient.setQueryData<{ items: TaskTimeEntry[] }>(['task-time-entries', item.taskId], (old) =>
        old ? { items: [item, ...old.items.filter((e) => e.id !== item.id)] } : { items: [item] },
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
      const optimisticElapsed = Math.max(
        1,
        getElapsedSecondsSnapshot(
          taskId,
          allTasks.find((t) => t.id === taskId)?.timerStartedAt,
          nowMs,
        ),
      )
      const baseTracked = allTasks.find((t) => t.id === taskId)?.trackedSeconds ?? 0
      clearLocalTimerStart(taskId)
      queryClient.setQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'], { active: null })

      updateTasksCache((items) =>
        items.map((item) => {
          if (item.id !== taskId) return item
          return { ...item, timerStartedAt: null, trackedSeconds: baseTracked + optimisticElapsed }
        }),
      )
      void queryClient.cancelQueries({ queryKey: ['tasks'] })
      return { snapshots, baseTracked, prevActiveTimer }
    },
    onError: (_err, _taskId, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
      if (context?.prevActiveTimer !== undefined) {
        queryClient.setQueryData(['active-timer'], context.prevActiveTimer)
      }
    },
    onSuccess: ({ item }, taskId, context) => {
      const baseTracked = context?.baseTracked ?? 0
      updateTasksCache((items) =>
        items.map((t) => (t.id === taskId ? { ...t, timerStartedAt: null, trackedSeconds: baseTracked + item.durationSeconds } : t)),
      )
      queryClient.setQueryData<{ items: TaskTimeEntry[] }>(['task-time-entries', item.taskId], (old) => {
        if (!old) return old
        const filtered = old.items.filter((e) => e.id !== item.id && e.endedAt !== null)
        return { items: [item, ...filtered] }
      })
    },
  })

  useEffect(() => {
    const targetTaskId = searchParams.get('taskId')
    if (!targetTaskId) return
    const found = allTasks.find((task) => task.id === targetTaskId)
    if (found) {
      setSheetTaskId(found.id)
      setNewSubtaskParentId(null)
      setIsSheetOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('taskId')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, allTasks, setSearchParams])

  const projects = projectsQuery.data?.items ?? []
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects])

  const { rootTasks, subtasksByParentId } = useMemo(() => {
    const byParent = new Map<string, Task[]>()
    const roots: Task[] = []
    for (const task of allTasks) {
      if (task.parentTaskId) {
        const list = byParent.get(task.parentTaskId) ?? []
        list.push(task)
        byParent.set(task.parentTaskId, list)
      } else {
        roots.push(task)
      }
    }

    const filteredRoots = roots.filter((task) => {
      if (statusTab === 'all') return true
      return task.status === statusTab
    })

    return { rootTasks: filteredRoots, subtasksByParentId: byParent }
  }, [allTasks, statusTab])

  const groupedTasks = groupBy(rootTasks, (task) => {
    if (task.status === 'done') return 'Выполнено'
    if (task.status === 'review') return 'На проверке'
    return getTaskGroupLabel(task.startAt)
  })
  const groups = ['Без срока', 'Сегодня', 'Завтра', 'На этой неделе', 'Позже', 'Просрочено', 'На проверке', 'Выполнено'].filter(
    (group) => groupedTasks[group]?.length,
  )

  const sheetSubtasks = sheetTask ? (subtasksByParentId.get(sheetTask.id) ?? []) : []

  return (
    <div className="min-h-full bg-background">
      <PageHeader
        title="Задачи"
        tabs={
          <Tabs value={statusTab} onValueChange={(value) => setStatusTab(value)}>
            <TabsList>
              <TabsTrigger value="all">Все</TabsTrigger>
              {taskStatuses.map((s) => (
                <TabsTrigger key={s.id} value={s.id}>
                  {s.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
        actions={
          <div className="flex items-center gap-2">
            {projectId ? (
              <Button
                variant="secondary"
                onClick={() => {
                  const next = new URLSearchParams(searchParams)
                  next.delete('projectId')
                  setSearchParams(next)
                }}
              >
                Сбросить проект
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setStatusesSheetOpen(true)}>
              <SlidersHorizontal className="size-4" />
              Статусы
            </Button>
            <Button
              onClick={() => {
                setSheetTaskId(null)
                setNewSubtaskParentId(null)
                setIsSheetOpen(true)
              }}
              disabled={projects.length === 0}
            >
              <Plus className="size-4" />
              Новая задача
            </Button>
          </div>
        }
      />
      <div className="space-y-3 p-3 sm:p-5">
        {projects.length === 0 ? (
          <EmptyState title="Сначала создайте проект" description="У задачи обязательно должен быть выбран проект." />
        ) : tasksQuery.isLoading || projectsQuery.isLoading ? (
          <TasksPageSkeleton />
        ) : groups.length === 0 ? (
          <EmptyState title="Задач пока нет" description="Создайте первую задачу и она появится в нужной группе." />
        ) : (
          groups.map((group) => (
            <SectionGroup
              key={group}
              title={group}
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSheetTaskId(null)
                    setNewSubtaskParentId(null)
                    setIsSheetOpen(true)
                  }}
                  className="text-xs font-medium text-primary"
                >
                  + Новая задача
                </button>
              }
            >
              <TaskTable
                tasks={groupedTasks[group] ?? []}
                subtasksByParentId={subtasksByParentId}
                projectMap={projectMap}
                statusOptions={statusOptions}
                onToggle={(task) => {
                  patchTask.mutate({
                    taskId: task.id,
                    values: { status: task.status === 'done' ? 'todo' : 'done' },
                  })
                }}
                onStatusChange={(taskId, nextStatus) => {
                  patchTask.mutate({ taskId, values: { status: nextStatus } })
                }}
                onPaymentStatusChange={(taskId, nextPaymentStatus) => {
                  patchTask.mutate({ taskId, values: { paymentStatus: nextPaymentStatus } })
                }}
                onEstimateChange={(taskId, plannedMinutes) => {
                  patchTask.mutate({ taskId, values: { plannedMinutes } })
                }}
                onStartTimer={(taskId) => startTimer.mutate(taskId)}
                onStopTimer={(taskId) => stopTimer.mutate(taskId)}
                onAddSubtaskClick={(parentTask) => {
                  setSheetTaskId(null)
                  setNewSubtaskParentId(parentTask.id)
                  setIsSheetOpen(true)
                }}
                onEdit={(task) => {
                  setSheetTaskId(task.id)
                  setNewSubtaskParentId(null)
                  setIsSheetOpen(true)
                }}
                onDelete={(taskId, hasSubtasks) => setPendingDelete({ id: taskId, hasSubtasks })}
              />
            </SectionGroup>
          ))
        )}
      </div>

      <Sheet
        open={isSheetOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsSheetOpen(false)
            setNewSubtaskParentId(null)
          }
        }}
      >
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            {sheetTask ? (
              <div className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
                {parentOfSheetTask ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSheetTaskId(parentOfSheetTask.id)}
                      title={`К задаче «${parentOfSheetTask.title}»`}
                      className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <ArrowLeft className="size-3.5" />
                      <span>{formatTaskCode(parentOfSheetTask, projectMap.get(parentOfSheetTask.projectId))}</span>
                    </button>
                    <ChevronRight className="size-3.5 text-muted-foreground/60" />
                  </>
                ) : null}
                <CopyTaskCodeButton code={formatTaskCode(sheetTask, projectMap.get(sheetTask.projectId))} />
              </div>
            ) : parentOfSheetTask ? (
              <button
                type="button"
                onClick={() => setSheetTaskId(parentOfSheetTask.id)}
                className="mb-1 inline-flex w-fit items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />
                <span className="truncate">К задаче «{parentOfSheetTask.title}»</span>
              </button>
            ) : null}
            <SheetTitle>
              {sheetTask
                ? sheetTask.parentTaskId
                  ? 'Редактировать подзадачу'
                  : 'Редактировать задачу'
                : newSubtaskParentId
                  ? 'Новая подзадача'
                  : 'Новая задача'}
            </SheetTitle>
          </SheetHeader>
          <div className="px-4">
            <TaskForm
              key={sheetTask?.id ?? (newSubtaskParentId ? `sub-${newSubtaskParentId}` : 'new')}
              projects={projects}
              statusOptions={statusOptions}
              task={sheetTask}
              defaultParentTaskId={newSubtaskParentId}
              subtasks={sheetSubtasks}
              onSubmit={async (values, draftSubtasks) => {
                if (sheetTask) {
                  await updateTask.mutateAsync({ id: sheetTask.id, values })
                  return
                }

                await createTask.mutateAsync({ values, draftSubtasks })
              }}
              onDelete={
                sheetTask
                  ? async () => setPendingDelete({ id: sheetTask.id, hasSubtasks: sheetSubtasks.length > 0 })
                  : null
              }
              onStatusChange={
                sheetTask
                  ? (nextStatus) =>
                      patchTask.mutate({
                        taskId: sheetTask.id,
                        values: { status: nextStatus },
                      })
                  : undefined
              }
              onPaymentStatusChange={
                sheetTask
                  ? (nextPaymentStatus) =>
                      patchTask.mutate({
                        taskId: sheetTask.id,
                        values: { paymentStatus: nextPaymentStatus },
                      })
                  : undefined
              }
              onPaidAmountChange={
                sheetTask
                  ? (nextPaidAmount) =>
                      patchTask.mutate({
                        taskId: sheetTask.id,
                        values: { paidAmount: nextPaidAmount },
                      })
                  : undefined
              }
              onStartTimer={sheetTask ? () => startTimer.mutate(sheetTask.id) : undefined}
              onStopTimer={sheetTask ? () => stopTimer.mutate(sheetTask.id) : undefined}
              onAddLiveSubtask={
                sheetTask
                  ? async (title) => {
                      await createQuickSubtask.mutateAsync({ parentTask: sheetTask, title })
                    }
                  : undefined
              }
              onToggleSubtask={(subtask) =>
                patchTask.mutate({
                  taskId: subtask.id,
                  values: { status: subtask.status === 'done' ? 'todo' : 'done' },
                })
              }
              onOpenSubtask={(subtask) => setSheetTaskId(subtask.id)}
              onDeleteSubtask={(subtaskId) => setPendingDelete({ id: subtaskId })}
              onSyncTrackedSeconds={
                sheetTask
                  ? (exactTrackedSeconds) => {
                      updateTasksCache((items) =>
                        items.map((item) =>
                          item.id === sheetTask.id ? { ...item, trackedSeconds: exactTrackedSeconds } : item,
                        ),
                      )
                    }
                  : undefined
              }
            />
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={statusesSheetOpen} onOpenChange={setStatusesSheetOpen}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Статусы задач</SheetTitle>
          </SheetHeader>
          <div className="px-4">
            <TaskStatusesSheetForm
              key={statusesSheetOpen ? JSON.stringify(taskStatuses) : 'closed'}
              statuses={taskStatuses}
              onSave={async (next) => {
                await updateTaskStatuses.mutateAsync(next)
              }}
            />
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        title="Удалить задачу?"
        description={
          pendingDelete?.hasSubtasks
            ? 'Задача и все её подзадачи исчезнут из списка. Это действие нельзя отменить.'
            : 'Задача исчезнет из списка. Это действие нельзя отменить.'
        }
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        onConfirm={() => {
          if (pendingDelete) void deleteTask.mutateAsync(pendingDelete.id)
        }}
      />
    </div>
  )
}
