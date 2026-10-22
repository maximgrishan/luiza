import { zodResolver } from '@hookform/resolvers/zod'
import type { Project, Task, TaskStatus } from '@luiza/shared'
import { plainTextFromHtml, taskPayloadSchema } from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Circle, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { DateTimePicker, Select } from '../components/form-controls'
import { RichTextEditor } from '../components/rich-text-editor'
import {
  Button,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
  ProjectDot,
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
import { taskStatusLabel } from '../lib/labels'
import { cn, formatTaskDeadline, getTaskGroupLabel, groupBy, toIsoDateTime } from '../lib/utils'

const taskTableColumnsWithPayment =
  'grid-cols-[1.5rem_minmax(0,2fr)_minmax(120px,1fr)_minmax(100px,1fr)_minmax(72px,0.75fr)_minmax(96px,0.85fr)_auto]'
const taskTableColumnsNoPayment = 'grid-cols-[1.5rem_minmax(0,2fr)_minmax(120px,1fr)_minmax(100px,1fr)_minmax(96px,0.85fr)_auto]'

const taskFormSchema = z
  .object({
    projectId: z.string().uuid(),
    title: z.string().trim().min(1),
    description: z.string().max(32000).optional(),
    startAt: z.string().min(1),
    endAt: z.string().min(1),
    paymentAmount: z.number().nonnegative(),
    status: z.enum(['todo', 'in_progress', 'done', 'cancelled']),
  })
  .superRefine((value, ctx) => {
    if (new Date(value.endAt).getTime() < new Date(value.startAt).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endAt'],
        message: 'Дата окончания должна быть позже даты начала',
      })
    }
  })

type TaskFormValues = z.infer<typeof taskFormSchema>

const taskStatusTone: Record<TaskStatus, 'gray' | 'blue' | 'green' | 'red'> = {
  todo: 'gray',
  in_progress: 'blue',
  done: 'green',
  cancelled: 'red',
}

const taskStatusOptions = (Object.keys(taskStatusLabel) as TaskStatus[]).map((status) => ({
  value: status,
  label: taskStatusLabel[status],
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
          startAt: task.startAt,
          endAt: task.endAt,
          paymentAmount: task.paymentAmount,
          status: task.status,
        }
      : {
          projectId: projects[0]?.id ?? '',
          title: '',
          description: '',
          startAt: '',
          endAt: '',
          paymentAmount: 0,
          status: 'todo',
        },
  })

  const projectId = useWatch({ control, name: 'projectId' })
  const selectedProject = projects.find((project) => project.id === projectId)
  const showPayment = selectedProject?.paymentType !== 'none'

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
        {errors.title?.message ? <p className="text-[12px] text-destructive">{errors.title.message}</p> : null}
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
        {errors.description?.message ? <p className="text-[12px] text-destructive">{errors.description.message}</p> : null}
      </div>
      <div className="space-y-2 rounded-lg border bg-muted/50 p-3">
        <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">Свойства</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Начало" error={errors.startAt?.message}>
            <Controller
              control={control}
              name="startAt"
              render={({ field }) => <DateTimePicker value={field.value} onChange={field.onChange} placeholder="Дата начала" />}
            />
          </Field>
          <Field label="Конец" error={errors.endAt?.message}>
            <Controller
              control={control}
              name="endAt"
              render={({ field }) => <DateTimePicker value={field.value} onChange={field.onChange} placeholder="Дата окончания" />}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Проект" error={errors.projectId?.message}>
            <Controller
              control={control}
              name="projectId"
              render={({ field }) => <Select value={field.value} onChange={field.onChange} options={projectOptions} placeholder="Выберите проект" />}
            />
          </Field>
          <Field label="Статус" error={errors.status?.message}>
            <Controller
              control={control}
              name="status"
              render={({ field }) => <Select value={field.value} onChange={field.onChange} options={taskStatusOptions} />}
            />
          </Field>
        </div>
        {showPayment ? (
          <Field label="Оплата" error={errors.paymentAmount?.message}>
            <Input type="number" min="0" step="0.01" {...register('paymentAmount', { valueAsNumber: true })} />
          </Field>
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
  onEdit,
  onDelete,
}: {
  tasks: Task[]
  projectMap: Map<string, Project>
  showPaymentColumn: boolean
  onToggle: (task: Task) => void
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

        return (
          <div
            key={task.id}
            className="col-span-full grid grid-cols-subgrid items-center gap-y-0.5 border-b border-border py-2.5 text-[13px] last:border-b-0"
          >
            <button
              type="button"
              onClick={() => onToggle(task)}
              className="flex h-4 w-4 items-center justify-center text-muted-foreground"
            >
              {task.status === 'done' ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4" />}
            </button>
            <div className={cn('min-w-0 truncate', task.status === 'done' && 'text-muted-foreground line-through')}>{task.title}</div>
            <div className="text-[12px] leading-[1.35] text-muted-foreground">
              <div>{formatTaskDeadline(task.startAt)}</div>
              <div>{formatTaskDeadline(task.endAt)}</div>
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
              <StatusBadge label={taskStatusLabel[task.status]} tone={taskStatusTone[task.status]} />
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
                onClick={() => {
                  if (window.confirm('Удалить задачу?')) {
                    onDelete(task.id)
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
  )
}

export const TasksPage = () => {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [statusTab, setStatusTab] = useState<'all' | 'active' | 'done'>('all')
  const [sheetTask, setSheetTask] = useState<Task | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)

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
  })

  const createTask = useMutation({
    mutationFn: async (values: TaskFormValues) => {
      const payload = taskPayloadSchema.parse({
        ...values,
        description: values.description && plainTextFromHtml(values.description) ? values.description : null,
        startAt: toIsoDateTime(values.startAt),
        endAt: toIsoDateTime(values.endAt),
      })
      await api.createTask(payload)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tasks'] })
      setIsSheetOpen(false)
      setSheetTask(null)
    },
  })

  const updateTask = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: TaskFormValues }) => {
      await api.updateTask(id, {
        ...values,
        description: values.description && plainTextFromHtml(values.description) ? values.description : null,
        startAt: toIsoDateTime(values.startAt),
        endAt: toIsoDateTime(values.endAt),
      })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tasks'] })
      setIsSheetOpen(false)
      setSheetTask(null)
    },
  })

  const deleteTask = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteTask(id)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tasks'] })
      setIsSheetOpen(false)
      setSheetTask(null)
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
  const groups = ['Сегодня', 'Завтра', 'На этой неделе', 'Позже', 'Просрочено'].filter((group) => groupedTasks[group]?.length)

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
                onEdit={(task) => {
                  setSheetTask(task)
                  setIsSheetOpen(true)
                }}
                onDelete={(taskId) => {
                  void deleteTask.mutateAsync(taskId)
                }}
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
          onDelete={
            sheetTask
              ? async () => {
                  if (window.confirm('Удалить задачу?')) {
                    await deleteTask.mutateAsync(sheetTask.id)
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
