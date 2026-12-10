import { zodResolver } from '@hookform/resolvers/zod'
import type { Project, Task, TaskStatus, TaskUpdate } from '@luiza/shared'
import { plainTextFromHtml, taskPayloadSchema } from '@luiza/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { differenceInCalendarDays } from 'date-fns'
import type { LucideIcon } from 'lucide-react'
import { Calendar, CheckCircle2, Circle, CircleDot, Clock3, FolderKanban, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { DateTimePicker, Select } from '../components/form-controls'
import { InlineEstimatePopover, InlineStatusSelect, type StatusOption } from '../components/inline-controls'
import { RichTextEditor } from '../components/rich-text-editor'
import {
  Badge,
  Button,
  ConfirmDeleteDialog,
  EmptyState,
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
import { taskStatusLabel } from '../lib/labels'
import { cn, formatTaskDateRange, getTaskGroupLabel, groupBy, toIsoDateTime } from '../lib/utils'

const taskTableColumnsWithPayment =
  'grid-cols-[1.5rem_minmax(0,2fr)_minmax(120px,1fr)_minmax(100px,1fr)_minmax(72px,0.75fr)_minmax(96px,0.85fr)_auto]'
const taskTableColumnsNoPayment = 'grid-cols-[1.5rem_minmax(0,2fr)_minmax(120px,1fr)_minmax(100px,1fr)_minmax(96px,0.85fr)_auto]'

const taskFormSchema = z
  .object({
    projectId: z.uuid('Выберите проект'),
    title: z.string().trim().min(1, 'Введите название'),
    description: z.string().max(32000, 'Описание слишком длинное').optional(),
    startAt: z.string(),
    endAt: z.string(),
    plannedHours: z.number().int().min(0, 'Часы не могут быть отрицательными').max(24, 'Не больше 24 часов'),
    plannedMinutePart: z.number().int().min(0, 'Минуты не могут быть отрицательными').max(59, 'Минуты должны быть от 0 до 59'),
    paymentAmount: z.number().nonnegative('Сумма не может быть отрицательной'),
    status: z.enum(['todo', 'in_progress', 'done', 'cancelled']),
  })
  .superRefine((value, ctx) => {
    if (value.plannedHours * 60 + value.plannedMinutePart > 1440) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['plannedMinutePart'], message: 'Не больше 24 часов' })
    }
    if (value.startAt && value.endAt && new Date(value.endAt).getTime() < new Date(value.startAt).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endAt'],
        message: 'Дата окончания должна быть позже даты начала',
      })
    }
  })

const toTaskPayload = (values: TaskFormValues) =>
  taskPayloadSchema.parse({
    projectId: values.projectId,
    title: values.title,
    description: values.description && plainTextFromHtml(values.description) ? values.description : null,
    startAt: values.startAt ? toIsoDateTime(values.startAt) : null,
    endAt: values.endAt ? toIsoDateTime(values.endAt) : null,
    paymentAmount: values.paymentAmount,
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

const PropertyRow = ({
  icon: Icon,
  label,
  badge,
  error,
  children,
}: {
  icon: LucideIcon
  label: string
  badge?: ReactNode
  error?: string
  children: ReactNode
}) => (
  <div className="border-b border-border px-3 py-1.5 last:border-b-0">
    <div className="flex min-h-8 items-center gap-3">
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <div className="flex w-28 shrink-0 flex-col items-start gap-1">
        <span className="text-sm text-muted-foreground">{label}</span>
        {badge}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-1.5 [&_button]:h-8 [&_button]:w-auto [&_button]:shrink-0 [&_button]:border-0 [&_button]:bg-transparent [&_button]:px-1.5 [&_button]:shadow-none">
        {children}
      </div>
    </div>
    {error ? <p className="mt-1 truncate pl-11 text-xs text-destructive">{error}</p> : null}
  </div>
)

type TaskFormValues = z.infer<typeof taskFormSchema>

const taskStatusTone: Record<TaskStatus, 'gray' | 'yellow' | 'green' | 'red'> = {
  todo: 'gray',
  in_progress: 'yellow',
  done: 'green',
  cancelled: 'red',
}

const taskStatusOptions: StatusOption<TaskStatus>[] = (Object.keys(taskStatusLabel) as TaskStatus[]).map((status) => ({
  value: status,
  label: taskStatusLabel[status],
  tone: taskStatusTone[status],
}))

const TaskForm = ({
  projects,
  task,
  onSubmit,
  onDelete,
}: {
  projects: Project[]
  task: Task | null
  onSubmit: (values: TaskFormValues) => Promise<void>
  onDelete: (() => Promise<void>) | null
}) => {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: task
      ? {
          projectId: task.projectId,
          title: task.title,
          description: task.description ?? '',
          startAt: task.startAt ?? '',
          endAt: task.endAt ?? '',
          plannedHours: task.plannedMinutes ? Math.floor(task.plannedMinutes / 60) : 0,
          plannedMinutePart: task.plannedMinutes ? task.plannedMinutes % 60 : 0,
          paymentAmount: task.paymentAmount,
          status: task.status,
        }
      : {
          projectId: projects[0]?.id ?? '',
          title: '',
          description: '',
          startAt: '',
          endAt: '',
          plannedHours: 0,
          plannedMinutePart: 0,
          paymentAmount: 0,
          status: 'todo',
        },
  })

  const projectId = useWatch({ control, name: 'projectId' })
  const startAt = useWatch({ control, name: 'startAt' })
  const endAt = useWatch({ control, name: 'endAt' })
  const selectedProject = projects.find((project) => project.id === projectId)
  const showPayment = selectedProject?.paymentType !== 'none'
  const daySpan = formatDaySpan(startAt, endAt)

  const projectOptions = projects.map((project) => ({
    value: project.id,
    label: project.name,
    icon: <ProjectDot color={project.color} />,
  }))

  return (
    <form
      className="space-y-5"
      onSubmit={handleSubmit(async (values) => {
        await onSubmit({
          ...values,
          paymentAmount: showPayment ? values.paymentAmount : 0,
        })
      })}
    >
      <div className="space-y-3">
        <input
          className="w-full border-0 bg-transparent px-0 text-base font-semibold tracking-tight outline-none placeholder:text-muted-foreground"
          placeholder="Название задачи"
          {...register('title')}
        />
        {errors.title?.message ? <p className="text-xs text-destructive">{errors.title.message}</p> : null}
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
        {errors.description?.message ? <p className="text-xs text-destructive">{errors.description.message}</p> : null}
      </div>
      <div className="overflow-hidden rounded-lg border">
        <div className="border-b px-3 py-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Свойства</div>
        <PropertyRow icon={FolderKanban} label="Проект" error={errors.projectId?.message}>
          <Controller
            control={control}
            name="projectId"
            render={({ field }) => <Select value={field.value} onChange={field.onChange} options={projectOptions} placeholder="Выберите проект" />}
          />
        </PropertyRow>
        <PropertyRow
          icon={Calendar}
          label="Дата"
          badge={daySpan ? <Badge variant="secondary">{daySpan}</Badge> : null}
          error={errors.startAt?.message ?? errors.endAt?.message}
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-xs text-muted-foreground">Начало</span>
              <Controller
                control={control}
                name="startAt"
                render={({ field }) => <DateTimePicker value={field.value} onChange={field.onChange} placeholder="Не указано" />}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-xs text-muted-foreground">Конец</span>
              <Controller
                control={control}
                name="endAt"
                render={({ field }) => <DateTimePicker value={field.value} onChange={field.onChange} placeholder="Не указано" />}
              />
            </div>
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
                max={24}
                className="h-8 w-16"
                value={field.value}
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
                className="h-8 w-16"
                value={field.value}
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
            render={({ field }) => <Select value={field.value} onChange={field.onChange} options={taskStatusOptions} />}
          />
        </PropertyRow>
        {showPayment ? (
          <PropertyRow icon={Wallet} label="Стоимость" error={errors.paymentAmount?.message}>
            <Input className="h-8 w-28" type="number" min="0" step="0.01" {...register('paymentAmount', { valueAsNumber: true })} />
            <span className="text-sm text-muted-foreground">₽</span>
          </PropertyRow>
        ) : null}
      </div>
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
        <Button type="submit" disabled={isSubmitting || projects.length === 0}>
          {task ? 'Сохранить' : 'Создать задачу'}
        </Button>
      </div>
    </form>
  )
}

const TaskTable = ({
  tasks,
  projectMap,
  showPaymentColumn,
  onToggle,
  onStatusChange,
  onEstimateChange,
  onEdit,
  onDelete,
}: {
  tasks: Task[]
  projectMap: Map<string, Project>
  showPaymentColumn: boolean
  onToggle: (task: Task) => void
  onStatusChange: (taskId: string, nextStatus: TaskStatus) => void
  onEstimateChange: (taskId: string, nextMinutes: number | null) => void
  onEdit: (task: Task) => void
  onDelete: (taskId: string) => void
}) => {
  const columns = showPaymentColumn ? taskTableColumnsWithPayment : taskTableColumnsNoPayment

  return (
    <div className={cn('grid gap-x-4 px-5', columns)}>
      <div className="col-span-full grid grid-cols-subgrid items-center border-b border-border py-2.5 text-[11px] font-medium uppercase text-muted-foreground">
        <span />
        <span>Наименование</span>
        <span>Срок</span>
        <span>Проект</span>
        {showPaymentColumn ? <span>Оплата</span> : null}
        <span>Статус</span>
        <span />
      </div>
      {tasks.map((task) => {
        const project = projectMap.get(task.projectId)
        const showPayment = project?.paymentType !== 'none'
        const dateRange = formatTaskDateRange(task.startAt, task.endAt)

        return (
          <div
            key={task.id}
            className="group col-span-full grid grid-cols-subgrid items-center gap-y-0.5 border-b border-border py-2.5 text-[13px] last:border-b-0"
          >
            <button
              type="button"
              onClick={() => onToggle(task)}
              className="flex h-4 w-4 items-center justify-center text-muted-foreground"
            >
              {task.status === 'done' ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onEdit(task)}
              className={cn(
                'min-w-0 truncate text-left transition-colors hover:text-foreground/75',
                task.status === 'done' && 'text-muted-foreground line-through',
              )}
            >
              {task.title}
            </button>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
              {dateRange ? <span className="whitespace-nowrap">{dateRange}</span> : null}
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
            <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
              {project ? <ProjectDot color={project.color} /> : null}
              <span className="truncate">{project?.name ?? '—'}</span>
            </div>
            {showPaymentColumn ? (
              <div className="text-muted-foreground">
                {showPayment ? `${task.paymentAmount.toLocaleString('ru-RU')} ₽` : null}
              </div>
            ) : null}
            <div>
              <InlineStatusSelect
                value={task.status}
                options={taskStatusOptions}
                onChange={(nextStatus) => onStatusChange(task.id, nextStatus)}
              />
            </div>
            <div className="flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={() => onEdit(task)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(task.id)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export const TasksPage = () => {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [statusTab, setStatusTab] = useState<'all' | 'active' | 'done'>('all')
  const [sheetTask, setSheetTask] = useState<Task | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [deleteTaskId, setDeleteTaskId] = useState<string | null>(null)

  const projectId = searchParams.get('projectId') ?? ''

  const projectsQuery = useQuery({
    queryKey: ['projects', false],
    queryFn: () => api.listProjects(false),
  })

  const tasksQuery = useQuery({
    queryKey: ['tasks', projectId, statusTab],
    queryFn: () => {
      const query = new URLSearchParams()
      if (projectId) query.set('projectId', projectId)
      if (statusTab === 'active') query.set('status', 'in_progress')
      if (statusTab === 'done') query.set('status', 'done')
      return api.listTasks(query)
    },
    placeholderData: keepPreviousData,
  })

  const createTask = useMutation({
    mutationFn: async (values: TaskFormValues) => {
      const payload = toTaskPayload(values)
      return api.createTask(payload)
    },
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: Task[] }>(['tasks', projectId, statusTab], (old) => {
        if (!old) return { items: [item] }
        const matchesProject = !projectId || item.projectId === projectId
        const matchesTab =
          statusTab === 'all'
            ? item.status !== 'cancelled'
            : statusTab === 'active'
              ? item.status === 'in_progress'
              : item.status === 'done'
        if (!matchesProject || !matchesTab) return old
        return { items: [...old.items, item] }
      })
      setIsSheetOpen(false)
      setSheetTask(null)
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  const updateTask = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: TaskFormValues }) => api.updateTask(id, toTaskPayload(values)),
    onSuccess: ({ item }) => {
      queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) => {
        if (!old) return old
        return {
          items: old.items
            .map((task) => (task.id === item.id ? item : task))
            .filter((task) => task.status !== 'cancelled'),
        }
      })
      setIsSheetOpen(false)
      setSheetTask(null)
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
      queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) =>
        old ? { items: old.items.filter((task) => task.id !== id) } : old,
      )
      setIsSheetOpen(false)
      setSheetTask(null)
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
      queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) =>
        old ? { items: old.items.map((item) => (item.id === taskId ? { ...item, ...values } : item)) } : old,
      )
      return { snapshots }
    },
    onError: (_error, _variables, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSuccess: (updatedTask) => {
      queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) =>
        old ? { items: old.items.map((item) => (item.id === updatedTask.id ? updatedTask : item)) } : old,
      )
    },
  })

  const toggleTaskStatus = useMutation({
    mutationFn: async ({ taskId, nextStatus }: { taskId: string; nextStatus: TaskStatus }) => {
      const { item } = await api.updateTask(taskId, { status: nextStatus })
      return item
    },
    onMutate: async ({ taskId, nextStatus }) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] })

      const snapshots = queryClient
        .getQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] })
        .map(([queryKey, data]) => ({ queryKey, data }))

      snapshots.forEach(({ queryKey, data }) => {
        if (!data) {
          return
        }

        const [, queryProjectId, queryStatusTab] = queryKey as ['tasks', string, 'all' | 'active' | 'done']
        const task = data.items.find((item) => item.id === taskId)

        if (!task) {
          return
        }

        if (queryProjectId && task.projectId !== queryProjectId) {
          return
        }

        let nextItems = data.items

        if (queryStatusTab === 'done' && nextStatus !== 'done') {
          nextItems = data.items.filter((item) => item.id !== taskId)
        } else if (queryStatusTab === 'active' && nextStatus !== 'in_progress') {
          nextItems = data.items.filter((item) => item.id !== taskId)
        } else {
          nextItems = data.items.map((item) => (item.id === taskId ? { ...item, status: nextStatus } : item))
        }

        queryClient.setQueryData(queryKey, { items: nextItems })
      })

      return { snapshots }
    },
    onError: (_error, _variables, context) => {
      context?.snapshots.forEach(({ queryKey, data }) => {
        queryClient.setQueryData(queryKey, data)
      })
    },
    onSuccess: (updatedTask) => {
      queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) => {
        if (!old) {
          return old
        }

        if (!old.items.some((item) => item.id === updatedTask.id)) {
          return old
        }

        return {
          items: old.items.map((item) => (item.id === updatedTask.id ? updatedTask : item)),
        }
      })
    },
  })

  const projects = projectsQuery.data?.items ?? []
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects])
  const tasks = tasksQuery.data?.items ?? []
  const groupedTasks = groupBy(tasks, (task) => getTaskGroupLabel(task.startAt))
  const groups = ['Без срока', 'Сегодня', 'Завтра', 'На этой неделе', 'Позже', 'Просрочено'].filter((group) => groupedTasks[group]?.length)

  const showPaymentColumn = useMemo(
    () => tasks.some((task) => projectMap.get(task.projectId)?.paymentType !== 'none'),
    [tasks, projectMap],
  )

  return (
    <div className="min-h-full bg-background">
      <PageHeader
        title="Задачи"
        tabs={
          <Tabs value={statusTab} onValueChange={(value) => setStatusTab(value as 'all' | 'active' | 'done')}>
            <TabsList>
              <TabsTrigger value="all">Все</TabsTrigger>
              <TabsTrigger value="active">В работе</TabsTrigger>
              <TabsTrigger value="done">Готово</TabsTrigger>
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
            <Button
              onClick={() => {
                setSheetTask(null)
                setIsSheetOpen(true)
              }}
              disabled={projects.length === 0}
            >
              <Plus className="mr-2 h-4 w-4" />
              Новая задача
            </Button>
          </div>
        }
      />
      <div className="space-y-3 px-5 py-4">
        {projects.length === 0 ? (
          <EmptyState title="Сначала создайте проект" description="У задачи обязательно должен быть выбран проект." />
        ) : tasksQuery.isLoading || projectsQuery.isLoading ? (
          <LoadingBlock />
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
                    setSheetTask(null)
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
                projectMap={projectMap}
                showPaymentColumn={showPaymentColumn}
                onToggle={(task) => {
                  toggleTaskStatus.mutate({
                    taskId: task.id,
                    nextStatus: task.status === 'done' ? 'todo' : 'done',
                  })
                }}
                onStatusChange={(taskId, nextStatus) => {
                  toggleTaskStatus.mutate({ taskId, nextStatus })
                }}
                onEstimateChange={(taskId, plannedMinutes) => {
                  patchTask.mutate({ taskId, values: { plannedMinutes } })
                }}
                onEdit={(task) => {
                  setSheetTask(task)
                  setIsSheetOpen(true)
                }}
                onDelete={(taskId) => setDeleteTaskId(taskId)}
              />
            </SectionGroup>
          ))
        )}
      </div>
      <Sheet open={isSheetOpen} onOpenChange={(open) => { if (!open) setIsSheetOpen(false) }}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{sheetTask ? 'Редактировать задачу' : 'Новая задача'}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
        <TaskForm
          projects={projects}
          task={sheetTask}
          onSubmit={async (values) => {
            if (sheetTask) {
              await updateTask.mutateAsync({ id: sheetTask.id, values })
              return
            }

            await createTask.mutateAsync(values)
          }}
          onDelete={sheetTask ? async () => setDeleteTaskId(sheetTask.id) : null}
        />
          </div>
        </SheetContent>
      </Sheet>
      <ConfirmDeleteDialog
        open={deleteTaskId !== null}
        title="Удалить задачу?"
        description="Задача исчезнет из списка. Это действие нельзя отменить."
        onOpenChange={(open) => {
          if (!open) setDeleteTaskId(null)
        }}
        onConfirm={() => {
          if (deleteTaskId) void deleteTask.mutateAsync(deleteTaskId)
        }}
      />
    </div>
  )
}
