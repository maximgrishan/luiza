import { zodResolver } from '@hookform/resolvers/zod'
import { goalPayloadSchema, goalStepPayloadSchema, plainTextFromHtml, type Goal, type GoalPayload, type GoalStep, type GoalStepPayload } from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { DatePicker, DateTimePicker, Select } from '../components/form-controls'
import { RichTextContent, RichTextEditor } from '../components/rich-text-editor'
import {
  Button,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
  SectionGroup,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  StatusBadge,
} from '../components/ui'
import { api } from '../lib/api'
import { goalStatusLabel } from '../lib/labels'
import { compareNullableDates, formatDateLabel, formatDateTimeLabel, toIsoDateTime } from '../lib/utils'

const goalStatusOptions = [
  { value: 'not_started', label: goalStatusLabel.not_started },
  { value: 'in_progress', label: goalStatusLabel.in_progress },
  { value: 'completed', label: goalStatusLabel.completed },
]

const goalFormSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().max(32000),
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
    control,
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
            description: values.description && plainTextFromHtml(values.description) ? values.description : null,
            targetDate: values.targetDate || null,
          }),
        ),
      )}
    >
      <Field label="Название" error={errors.title?.message}>
        <Input placeholder="Новая цель" {...register('title')} />
      </Field>
      <Field label="Описание" error={errors.description?.message}>
        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <RichTextEditor value={field.value ?? ''} onChange={field.onChange} placeholder="Что значит достижение этой цели" />
          )}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Целевая дата" error={errors.targetDate?.message}>
          <Controller
            control={control}
            name="targetDate"
            render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} placeholder="Выберите дату" />}
          />
        </Field>
        <Field label="Статус" error={errors.status?.message}>
          <Controller
            control={control}
            name="status"
            render={({ field }) => <Select value={field.value} onChange={field.onChange} options={goalStatusOptions} />}
          />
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
    control,
    formState: { errors, isSubmitting },
  } = useForm<GoalStepFormValues>({
    resolver: zodResolver(goalStepFormSchema),
    defaultValues: step
      ? {
          title: step.title,
          startAt: step.startAt ?? '',
          endAt: step.endAt ?? '',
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
        <Input placeholder="Новый шаг" {...register('title')} />
      </Field>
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
      <Field label="Статус" error={errors.status?.message}>
        <Controller
          control={control}
          name="status"
          render={({ field }) => <Select value={field.value} onChange={field.onChange} options={goalStatusOptions} />}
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
    <div className="flex min-h-full flex-col bg-background">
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
      <div className="grid flex-1 grid-cols-[260px_minmax(0,1fr)] gap-3 px-5 py-4">
        <SectionGroup title="Список целей">
          {goalsQuery.isLoading ? (
            <div className="p-5">
              <LoadingBlock />
            </div>
          ) : goals.length === 0 ? (
            <div className="p-3">
              <EmptyState title="Пока нет целей" description="Создайте цель и добавляйте к ней шаги как к мини-задачам." />
            </div>
          ) : (
            <div className="divide-y divide-border">
              {goals.map((goal) => (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => navigate(`/goals/${goal.id}`)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-background"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium">{goal.title}</div>
                    <div className="mt-1 text-[12px] text-muted-foreground">
                      {goal.targetDate ? `До ${formatDateLabel(goal.targetDate, 'd MMM yyyy')}` : 'Без срока'}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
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
                    label={goalStatusLabel[selectedGoal.status]}
                    tone={selectedGoal.status === 'completed' ? 'green' : selectedGoal.status === 'in_progress' ? 'blue' : 'gray'}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setGoalSheet(selectedGoal)
                      setIsGoalSheetOpen(true)
                    }}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
              }
            >
              <div className="space-y-3 px-5 py-4">
                {selectedGoal.description && plainTextFromHtml(selectedGoal.description) ? (
                  <RichTextContent html={selectedGoal.description} className="text-[13px] text-muted-foreground" />
                ) : (
                  <div className="text-[13px] text-muted-foreground">Описание не заполнено</div>
                )}
                <div className="text-[12px] text-muted-foreground">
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
                  className="text-xs font-medium text-primary"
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
                <div className="divide-y divide-border">
                  {steps.map((step) => (
                    <div key={step.id} className="grid h-12 grid-cols-[minmax(240px,1.7fr)_1fr_1fr_auto] items-center gap-4 px-5 text-[13px]">
                      <div className={step.status === 'completed' ? 'text-muted-foreground line-through' : ''}>{step.title}</div>
                      <div className="text-muted-foreground">
                        {step.startAt ? `${formatDateTimeLabel(step.startAt)} — ${formatDateTimeLabel(step.endAt)}` : 'Без срока'}
                      </div>
                      <div>
                        <StatusBadge
                          label={goalStatusLabel[step.status]}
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
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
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
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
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
      <Sheet open={isGoalSheetOpen} onOpenChange={(open) => { if (!open) setIsGoalSheetOpen(false) }}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{goalSheet ? 'Редактировать цель' : 'Новая цель'}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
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
          </div>
        </SheetContent>
      </Sheet>
      <Sheet open={isStepSheetOpen} onOpenChange={(open) => { if (!open) setIsStepSheetOpen(false) }}>
        <SheetContent className="overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{stepSheet ? 'Редактировать шаг' : 'Новый шаг'}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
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
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
