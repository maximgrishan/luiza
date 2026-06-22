import { zodResolver } from '@hookform/resolvers/zod'
import type { Project, Task, TaskStatus } from '@laiza/shared'
import { taskPayloadSchema } from '@laiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Circle, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import {
  Button,
  EmptyState,
  Field,
  InputClassName,
  LoadingBlock,
  PageHeader,
  ProjectDot,
  SectionGroup,
  Sheet,
  StatusBadge,
  TableHeader,
  Tabs,
  TextareaClassName,
} from '../components/ui'
import { api } from '../lib/api'
import { cn, formatDateLabel, formatDateTimeInput, getTaskGroupLabel, groupBy, toIsoDateTime } from '../lib/utils'

const taskFormSchema = z
  .object({
    projectId: z.string().uuid(),
    title: z.string().trim().min(1),
    description: z.string().trim().optional(),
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

const taskStatusLabel: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
  cancelled: 'Cancelled',
}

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
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: task
      ? {
          projectId: task.projectId,
          title: task.title,
          description: task.description ?? '',
          startAt: formatDateTimeInput(task.startAt),
          endAt: formatDateTimeInput(task.endAt),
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

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => {
        await onSubmit(values)
      })}
    >
      <Field label="Название" error={errors.title?.message}>
        <input className={InputClassName} placeholder="Новая задача" {...register('title')} />
      </Field>
      <Field label="Описание" error={errors.description?.message}>
        <textarea className={TextareaClassName} placeholder="Короткое описание" {...register('description')} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Начало" error={errors.startAt?.message}>
          <input type="datetime-local" className={InputClassName} {...register('startAt')} />
        </Field>
        <Field label="Конец" error={errors.endAt?.message}>
          <input type="datetime-local" className={InputClassName} {...register('endAt')} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Проект" error={errors.projectId?.message}>
          <select className={InputClassName} {...register('projectId')}>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Статус" error={errors.status?.message}>
          <select className={InputClassName} {...register('status')}>
            <option value="todo">To do</option>
            <option value="in_progress">In progress</option>
            <option value="done">Done</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </Field>
      </div>
      <Field label="Оплата" error={errors.paymentAmount?.message}>
        <input type="number" min="0" step="0.01" className={InputClassName} {...register('paymentAmount', { valueAsNumber: true })} />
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
        <Button type="submit" disabled={isSubmitting || projects.length === 0}>
          {task ? 'Сохранить' : 'Создать задачу'}
        </Button>
      </div>
    </form>
  )
}

export const TasksPage = ({ mode }: { mode: 'mine' | 'all' }) => {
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
    queryKey: ['tasks', mode, projectId, statusTab],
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
        description: values.description || null,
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
        description: values.description || null,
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
    mutationFn: async (task: Task) => {
      await api.updateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  const projects = projectsQuery.data?.items ?? []
  const projectMap = new Map(projects.map((project) => [project.id, project]))
  const tasks = tasksQuery.data?.items ?? []
  const groupedTasks = groupBy(
    tasks.filter((task) => (mode === 'mine' ? task.status !== 'cancelled' : true)),
    (task) => getTaskGroupLabel(task.startAt),
  )
  const groups = ['Сегодня', 'Завтра', 'На этой неделе', 'Позже', 'Просрочено'].filter((group) => groupedTasks[group]?.length)

  return (
    <div className="min-h-screen bg-[var(--surface)]">
      <PageHeader
        title={mode === 'mine' ? 'Мои задачи' : 'Все задачи'}
        tabs={
          <Tabs
            active={statusTab}
            onChange={(value) => setStatusTab(value as 'all' | 'active' | 'done')}
            items={[
              { value: 'all', label: 'Все' },
              { value: 'active', label: 'В работе' },
              { value: 'done', label: 'Готово' },
            ]}
          />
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
      <div className="space-y-4 px-8 py-6">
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
                  className="text-[12px] font-medium text-[var(--accent)]"
                >
                  + Новая задача
                </button>
              }
            >
              <TableHeader>
                <div className="grid grid-cols-[minmax(280px,2.1fr)_1fr_1fr_0.8fr_0.8fr_auto] gap-4">
                  <span>Наименование</span>
                  <span>Срок</span>
                  <span>Проект</span>
                  <span>Оплата</span>
                  <span>Статус</span>
                  <span />
                </div>
              </TableHeader>
              <div className="divide-y divide-[var(--line)]">
                {groupedTasks[group]?.map((task) => {
                  const project = projectMap.get(task.projectId)
                  return (
                    <div
                      key={task.id}
                      className="grid h-11 grid-cols-[minmax(280px,2.1fr)_1fr_1fr_0.8fr_0.8fr_auto] items-center gap-4 px-5 text-[13px]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            void toggleTaskStatus.mutateAsync(task)
                          }}
                          className="text-[var(--text-muted)]"
                        >
                          {task.status === 'done' ? (
                            <CheckCircle2 className="h-4 w-4 text-[#10b981]" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>
                        <div className={cn('truncate', task.status === 'done' && 'text-[var(--text-muted)] line-through')}>
                          {task.title}
                        </div>
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        {formatDateLabel(task.startAt)} — {formatDateLabel(task.endAt)}
                      </div>
                      <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                        {project ? <ProjectDot color={project.color} /> : null}
                        <span className="truncate">{project?.name ?? '—'}</span>
                      </div>
                      <div className="text-[var(--text-secondary)]">{task.paymentAmount.toLocaleString('ru-RU')} ₽</div>
                      <div>
                        <StatusBadge label={taskStatusLabel[task.status]} tone={taskStatusTone[task.status]} />
                      </div>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSheetTask(task)
                            setIsSheetOpen(true)
                          }}
                          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface)]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Удалить задачу?')) {
                              void deleteTask.mutateAsync(task.id)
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
            </SectionGroup>
          ))
        )}
      </div>
      <Sheet open={isSheetOpen} title={sheetTask ? 'Редактировать задачу' : 'Новая задача'} onClose={() => setIsSheetOpen(false)}>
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
      </Sheet>
    </div>
  )
}
