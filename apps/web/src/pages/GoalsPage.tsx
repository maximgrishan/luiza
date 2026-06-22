import { zodResolver } from '@hookform/resolvers/zod'
import { goalPayloadSchema, goalStepPayloadSchema, type Goal, type GoalPayload, type GoalStep, type GoalStepPayload } from '@laiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router-dom'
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
  StatusBadge,
  TextareaClassName,
} from '../components/ui'
import { api } from '../lib/api'
import { compareNullableDates, formatDateLabel, formatDateTimeInput, toIsoDateTime } from '../lib/utils'

const goalFormSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim(),
  targetDate: z.string().optional(),
  status: z.enum(['not_started', 'in_progress', 'completed']),
})

const goalStepFormSchema = z
  .object({
    title: z.string().trim().min(1),
    startAt: z.string().optional(),
    endAt: z.string().optional(),
    status: z.enum(['not_started', 'in_progress', 'completed']),
    sortOrder: z.number().int().nonnegative(),
  })
  .superRefine((value, ctx) => {
    if (value.startAt && value.endAt && new Date(value.endAt).getTime() < new Date(value.startAt).getTime()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endAt'], message: 'Дата окончания должна быть позже даты начала' })
    }
  })

type GoalFormValues = z.infer<typeof goalFormSchema>
type GoalStepFormValues = z.infer<typeof goalStepFormSchema>

const GoalForm = ({
  goal,
  onSubmit,
  onDelete,
}: {
  goal: Goal | null
  onSubmit: (values: GoalPayload) => Promise<void>
  onDelete: (() => Promise<void>) | null
}) => {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<GoalFormValues>({
    resolver: zodResolver(goalFormSchema),
    defaultValues: goal
      ? {
          title: goal.title,
          description: goal.description ?? '',
          targetDate: goal.targetDate ?? '',
          status: goal.status,
        }
      : {
          title: '',
          description: '',
          targetDate: '',
          status: 'not_started',
        },
  })

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit(async (values) =>
        onSubmit(
          goalPayloadSchema.parse({
            ...values,
            description: values.description || null,
            targetDate: values.targetDate || null,
          }),
        ),
      )}
    >
      <Field label="Название" error={errors.title?.message}>
        <input className={InputClassName} placeholder="Новая цель" {...register('title')} />
      </Field>
      <Field label="Описание" error={errors.description?.message}>
        <textarea className={TextareaClassName} placeholder="Что значит достижение этой цели" {...register('description')} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Целевая дата" error={errors.targetDate?.message}>
          <input type="date" className={InputClassName} {...register('targetDate')} />
        </Field>
        <Field label="Статус" error={errors.status?.message}>
          <select className={InputClassName} {...register('status')}>
            <option value="not_started">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
          </select>
        </Field>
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
        <Button type="submit" disabled={isSubmitting}>
          {goal ? 'Сохранить' : 'Создать цель'}
        </Button>
      </div>
    </form>
  )
}

const GoalStepForm = ({
  step,
  onSubmit,
  onDelete,
}: {
  step: GoalStep | null
  onSubmit: (values: GoalStepPayload) => Promise<void>
  onDelete: (() => Promise<void>) | null
}) => {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<GoalStepFormValues>({
    resolver: zodResolver(goalStepFormSchema),
    defaultValues: step
      ? {
          title: step.title,
          startAt: formatDateTimeInput(step.startAt),
          endAt: formatDateTimeInput(step.endAt),
          status: step.status,
          sortOrder: step.sortOrder,
        }
      : {
          title: '',
          startAt: '',
          endAt: '',
          status: 'not_started',
          sortOrder: 0,
        },
  })

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit(async (values) =>
        onSubmit(
          goalStepPayloadSchema.parse({
            ...values,
            startAt: values.startAt ? toIsoDateTime(values.startAt) : null,
            endAt: values.endAt ? toIsoDateTime(values.endAt) : null,
          }),
        ),
      )}
    >
      <Field label="Название шага" error={errors.title?.message}>
        <input className={InputClassName} placeholder="Новый шаг" {...register('title')} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Начало" error={errors.startAt?.message}>
          <input type="datetime-local" className={InputClassName} {...register('startAt')} />
        </Field>
        <Field label="Конец" error={errors.endAt?.message}>
          <input type="datetime-local" className={InputClassName} {...register('endAt')} />
        </Field>
      </div>
      <Field label="Статус" error={errors.status?.message}>
        <select className={InputClassName} {...register('status')}>
          <option value="not_started">Not started</option>
          <option value="in_progress">In progress</option>
          <option value="completed">Completed</option>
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
          {step ? 'Сохранить' : 'Добавить шаг'}
        </Button>
      </div>
    </form>
  )
}

export const GoalsPage = () => {
  const navigate = useNavigate()
  const { goalId } = useParams()
  const queryClient = useQueryClient()
  const [goalSheet, setGoalSheet] = useState<Goal | null>(null)
  const [isGoalSheetOpen, setIsGoalSheetOpen] = useState(false)
  const [stepSheet, setStepSheet] = useState<GoalStep | null>(null)
  const [isStepSheetOpen, setIsStepSheetOpen] = useState(false)

  const goalsQuery = useQuery({
    queryKey: ['goals', false],
    queryFn: () => api.listGoals(false),
  })

  const stepsQuery = useQuery({
    queryKey: ['goal-steps', goalId],
    queryFn: () => api.listGoalSteps(goalId as string),
    enabled: Boolean(goalId),
  })

  const createGoal = useMutation({
    mutationFn: api.createGoal,
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['goals'] })
      setIsGoalSheetOpen(false)
      setGoalSheet(null)
      navigate(`/goals/${data.item.id}`)
    },
  })

  const updateGoal = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: GoalPayload }) => {
      await api.updateGoal(id, values)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['goals'] })
      setIsGoalSheetOpen(false)
      setGoalSheet(null)
    },
  })

  const deleteGoal = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteGoal(id)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['goals'] })
      await queryClient.invalidateQueries({ queryKey: ['goal-steps'] })
      setIsGoalSheetOpen(false)
      setGoalSheet(null)
      navigate('/goals')
    },
  })

  const createStep = useMutation({
    mutationFn: async (values: GoalStepPayload) => {
      await api.createGoalStep(goalId as string, values)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['goal-steps', goalId] })
      setIsStepSheetOpen(false)
      setStepSheet(null)
    },
  })

  const updateStep = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: GoalStepPayload }) => {
      await api.updateGoalStep(goalId as string, id, values)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['goal-steps', goalId] })
      setIsStepSheetOpen(false)
      setStepSheet(null)
    },
  })

  const deleteStep = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteGoalStep(goalId as string, id)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['goal-steps', goalId] })
      setIsStepSheetOpen(false)
      setStepSheet(null)
    },
  })

  const goals = useMemo(
    () => [...(goalsQuery.data?.items ?? [])].sort((left, right) => compareNullableDates(left.targetDate, right.targetDate)),
    [goalsQuery.data?.items],
  )
  const selectedGoal = goals.find((goal) => goal.id === goalId) ?? null
  const steps = stepsQuery.data?.items ?? []

  useEffect(() => {
    if (!goalId && goals.length > 0) {
      navigate(`/goals/${goals[0].id}`, { replace: true })
    }
  }, [goalId, goals, navigate])

  return (
    <div className="min-h-screen bg-[var(--surface)]">
      <PageHeader
        title="Цели"
        actions={
          <Button
            onClick={() => {
              setGoalSheet(null)
              setIsGoalSheetOpen(true)
            }}
          >
            <Plus className="mr-2 h-4 w-4" />
            Новая цель
          </Button>
        }
      />
      <div className="grid min-h-[calc(100vh-112px)] grid-cols-[320px_minmax(0,1fr)] gap-6 px-8 py-6">
        <SectionGroup title="Список целей">
          {goalsQuery.isLoading ? (
            <div className="p-5">
              <LoadingBlock />
            </div>
          ) : goals.length === 0 ? (
            <div className="p-5">
              <EmptyState title="Пока нет целей" description="Создайте цель и добавляйте к ней шаги как к мини-задачам." />
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {goals.map((goal) => (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => navigate(`/goals/${goal.id}`)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-[var(--surface)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium">{goal.title}</div>
                    <div className="mt-1 text-[12px] text-[var(--text-secondary)]">
                      {goal.targetDate ? `До ${formatDateLabel(goal.targetDate, 'd MMM yyyy')}` : 'Без срока'}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                </button>
              ))}
            </div>
          )}
        </SectionGroup>
        {!selectedGoal ? (
          <EmptyState title="Выберите цель" description="Слева появится список целей, а справа шаги и детали." />
        ) : (
          <div className="space-y-4">
            <SectionGroup
              title={selectedGoal.title}
              action={
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={selectedGoal.status}
                    tone={selectedGoal.status === 'completed' ? 'green' : selectedGoal.status === 'in_progress' ? 'blue' : 'gray'}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setGoalSheet(selectedGoal)
                      setIsGoalSheetOpen(true)
                    }}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface)]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
              }
            >
              <div className="space-y-3 px-5 py-4">
                <div className="text-[13px] text-[var(--text-secondary)]">{selectedGoal.description || 'Описание не заполнено'}</div>
                <div className="text-[12px] text-[var(--text-muted)]">
                  {selectedGoal.targetDate ? `Целевая дата: ${formatDateLabel(selectedGoal.targetDate, 'd MMM yyyy')}` : 'Целевая дата не указана'}
                </div>
              </div>
            </SectionGroup>
            <SectionGroup
              title="Шаги"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setStepSheet(null)
                    setIsStepSheetOpen(true)
                  }}
                  className="text-[12px] font-medium text-[var(--accent)]"
                >
                  + Новый шаг
                </button>
              }
            >
              {stepsQuery.isLoading ? (
                <div className="p-5">
                  <LoadingBlock />
                </div>
              ) : steps.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="Шагов пока нет" description="Добавьте первый шаг, чтобы декомпозировать цель." />
                </div>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {steps.map((step) => (
                    <div key={step.id} className="grid h-12 grid-cols-[minmax(240px,1.7fr)_1fr_1fr_auto] items-center gap-4 px-5 text-[13px]">
                      <div className={step.status === 'completed' ? 'text-[var(--text-muted)] line-through' : ''}>{step.title}</div>
                      <div className="text-[var(--text-secondary)]">
                        {step.startAt ? `${formatDateLabel(step.startAt)} — ${formatDateLabel(step.endAt)}` : 'Без срока'}
                      </div>
                      <div>
                        <StatusBadge
                          label={step.status}
                          tone={step.status === 'completed' ? 'green' : step.status === 'in_progress' ? 'blue' : 'gray'}
                        />
                      </div>
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setStepSheet(step)
                            setIsStepSheetOpen(true)
                          }}
                          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface)]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Удалить шаг?')) {
                              void deleteStep.mutateAsync(step.id)
                            }
                          }}
                          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionGroup>
          </div>
        )}
      </div>
      <Sheet open={isGoalSheetOpen} title={goalSheet ? 'Редактировать цель' : 'Новая цель'} onClose={() => setIsGoalSheetOpen(false)}>
        <GoalForm
          goal={goalSheet}
          onSubmit={async (values) => {
            if (goalSheet) {
              await updateGoal.mutateAsync({ id: goalSheet.id, values })
              return
            }

            await createGoal.mutateAsync(values)
          }}
          onDelete={
            goalSheet
              ? async () => {
                  if (window.confirm('Удалить цель?')) {
                    await deleteGoal.mutateAsync(goalSheet.id)
                  }
                }
              : null
          }
        />
      </Sheet>
      <Sheet open={isStepSheetOpen} title={stepSheet ? 'Редактировать шаг' : 'Новый шаг'} onClose={() => setIsStepSheetOpen(false)}>
        <GoalStepForm
          step={stepSheet}
          onSubmit={async (values) => {
            if (stepSheet) {
              await updateStep.mutateAsync({ id: stepSheet.id, values })
              return
            }

            await createStep.mutateAsync(values)
          }}
          onDelete={
            stepSheet
              ? async () => {
                  if (window.confirm('Удалить шаг?')) {
                    await deleteStep.mutateAsync(stepSheet.id)
                  }
                }
              : null
          }
        />
      </Sheet>
    </div>
  )
}
