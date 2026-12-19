import { zodResolver } from '@hookform/resolvers/zod'
import { goalPayloadSchema, goalStepPayloadSchema, plainTextFromHtml, type Goal, type GoalPayload, type GoalStatus, type GoalStep, type GoalStepPayload } from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Calendar, CheckCircle2, ChevronDown, ChevronRight, Circle, CircleDot, CornerDownRight, FileText, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { DatePicker, DateTimePicker, Select } from '../components/form-controls'
import { GoalStepsSkeleton, GoalsListSkeleton } from '../components/page-skeletons'
import { PropertyRow, sheetFooterClass, sheetTitleClass } from '../components/property-row'
import { InlineStatusSelect, type StatusOption } from '../components/inline-controls'
import { InlineRichTextEditor, RichTextEditor } from '../components/rich-text-editor'
import {
  Button,
  ConfirmDeleteDialog,
  EmptyState,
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
import { cn, formatDateLabel, formatDateTimeLabel, toIsoDateTime } from '../lib/utils'

const stepRowColumns = 'grid-cols-[1rem_1.25rem_minmax(0,1.7fr)_minmax(120px,1fr)_7.5rem_6rem]'

const goalStatusTone: Record<GoalStatus, 'gray' | 'yellow' | 'green'> = {
  not_started: 'gray',
  in_progress: 'yellow',
  completed: 'green',
}

const GoalListItem = ({
  goal,
  selected,
  draggable,
  isDragOver,
  onClick,
  onPrefetch,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: {
  goal: Goal
  selected: boolean
  draggable?: boolean
  isDragOver?: boolean
  onClick: () => void
  onPrefetch?: () => void
  onDragStart?: (event: React.DragEvent<HTMLButtonElement>) => void
  onDragOver?: (event: React.DragEvent<HTMLDivElement>) => void
  onDragLeave?: () => void
  onDrop?: (event: React.DragEvent<HTMLDivElement>) => void
  onDragEnd?: () => void
}) => (
  <div
    data-goal-row
    onDragOver={onDragOver}
    onDragLeave={onDragLeave}
    onDrop={onDrop}
    className={cn(
      'flex w-full items-center gap-1.5 border-b border-border px-2.5 py-2.5 last:border-b-0 hover:bg-background',
      selected && 'bg-background',
      isDragOver && 'bg-accent',
      goal.status === 'completed' && 'text-muted-foreground',
    )}
  >
    {draggable ? (
      <button
        type="button"
        draggable
        aria-label="Перетащить цель"
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        className="shrink-0 cursor-grab p-0.5 text-muted-foreground/60 hover:text-muted-foreground active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
    ) : null}
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={onPrefetch}
      onFocus={onPrefetch}
      className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
    >
      <div className="min-w-0">
        <div className="truncate text-[14px] font-medium">{goal.title}</div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <StatusBadge label={goalStatusLabel[goal.status]} tone={goalStatusTone[goal.status]} />
          <span className="text-[12px] text-muted-foreground">
            {goal.targetDate ? `До ${formatDateLabel(goal.targetDate, 'd MMM yyyy')}` : 'Без срока'}
          </span>
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  </div>
)

const goalStatusOptions: StatusOption<GoalStatus>[] = [
  { value: 'not_started', label: goalStatusLabel.not_started, tone: 'gray' },
  { value: 'in_progress', label: goalStatusLabel.in_progress, tone: 'yellow' },
  { value: 'completed', label: goalStatusLabel.completed, tone: 'green' },
]

const goalFormSchema = z.object({
  title: z.string().trim().min(1, 'Введите название'),
  description: z.string().max(32000),
  targetDate: z.string().optional(),
  status: z.enum(['not_started', 'in_progress', 'completed']),
})

const goalStepFormSchema = z
  .object({
    parentStepId: z.string().optional(),
    title: z.string().trim().min(1, 'Введите название'),
    description: z.string().max(32000),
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
      noValidate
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
      <div>
        <input className={sheetTitleClass} placeholder="Новая цель" {...register('title')} />
        {errors.title?.message ? <p className="mt-1 text-xs text-destructive">{errors.title.message}</p> : null}
      </div>
      <div className="space-y-0.5">
        <PropertyRow icon={Calendar} label="Дата" error={errors.targetDate?.message}>
          <Controller
            control={control}
            name="targetDate"
            render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} placeholder="Выберите дату" />}
          />
        </PropertyRow>
        <PropertyRow icon={CircleDot} label="Статус" error={errors.status?.message}>
          <Controller
            control={control}
            name="status"
            render={({ field }) => <Select value={field.value} onChange={field.onChange} options={goalStatusOptions} />}
          />
        </PropertyRow>
      </div>
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <div>
            <RichTextEditor value={field.value ?? ''} onChange={field.onChange} placeholder="Что значит достижение этой цели" />
            {errors.description?.message ? <p className="mt-1 text-xs text-destructive">{errors.description.message}</p> : null}
          </div>
        )}
      />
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
          {goal ? 'Сохранить' : 'Создать цель'}
        </Button>
      </div>
    </form>
  )
}

const GoalStepForm = ({
  step,
  defaultParentStepId,
  parentStepOptions,
  canHaveParent,
  onSubmit,
  onDelete,
}: {
  step: GoalStep | null
  defaultParentStepId: string | null
  parentStepOptions: { value: string; label: string }[]
  canHaveParent: boolean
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
          parentStepId: step.parentStepId ?? 'none',
          title: step.title,
          description: step.description ?? '',
          startAt: step.startAt ?? '',
          endAt: step.endAt ?? '',
          status: step.status,
          sortOrder: step.sortOrder,
        }
      : {
          parentStepId: defaultParentStepId ?? 'none',
          title: '',
          description: '',
          startAt: '',
          endAt: '',
          status: 'not_started',
          sortOrder: 0,
        },
  })

  const isSubstep = Boolean(step?.parentStepId ?? defaultParentStepId)

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) =>
        onSubmit(
          goalStepPayloadSchema.parse({
            ...values,
            parentStepId: !values.parentStepId || values.parentStepId === 'none' ? null : values.parentStepId,
            description: values.description && plainTextFromHtml(values.description) ? values.description : null,
            startAt: values.startAt ? toIsoDateTime(values.startAt) : null,
            endAt: values.endAt ? toIsoDateTime(values.endAt) : null,
          }),
        ),
      )}
    >
      <div>
        <input className={sheetTitleClass} placeholder={isSubstep ? 'Новый подшаг' : 'Новый шаг'} {...register('title')} />
        {errors.title?.message ? <p className="mt-1 text-xs text-destructive">{errors.title.message}</p> : null}
      </div>
      <div className="space-y-0.5">
        {canHaveParent && parentStepOptions.length > 0 ? (
          <PropertyRow icon={CornerDownRight} label="Родитель" error={errors.parentStepId?.message}>
            <Controller
              control={control}
              name="parentStepId"
              render={({ field }) => (
                <Select
                  value={field.value ?? 'none'}
                  onChange={field.onChange}
                  options={[{ value: 'none', label: 'Без родителя (основной шаг)' }, ...parentStepOptions]}
                />
              )}
            />
          </PropertyRow>
        ) : null}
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
          </div>
        </PropertyRow>
        <PropertyRow icon={CircleDot} label="Статус" error={errors.status?.message}>
          <Controller
            control={control}
            name="status"
            render={({ field }) => <Select value={field.value} onChange={field.onChange} options={goalStatusOptions} />}
          />
        </PropertyRow>
      </div>
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <div>
            <RichTextEditor value={field.value ?? ''} onChange={field.onChange} placeholder="Детали, заметки, ссылки…" />
            {errors.description?.message ? <p className="mt-1 text-xs text-destructive">{errors.description.message}</p> : null}
          </div>
        )}
      />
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
          {step ? 'Сохранить' : isSubstep ? 'Добавить подшаг' : 'Добавить шаг'}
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
  const [stepParentId, setStepParentId] = useState<string | null>(null)
  const [isStepSheetOpen, setIsStepSheetOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'goal' | 'step'; id: string; hasChildren?: boolean } | null>(null)
  const [showCompleted, setShowCompleted] = useState(false)
  const [expandedStepIds, setExpandedStepIds] = useState<Record<string, boolean>>({})
  const [dragOverGoalId, setDragOverGoalId] = useState<string | null>(null)
  const [dragOverStepId, setDragOverStepId] = useState<string | null>(null)
  const dragGoalId = useRef<string | null>(null)
  const dragStepRef = useRef<{ id: string; parentStepId: string | null } | null>(null)
  const dragPreview = useRef<HTMLElement | null>(null)

  const toggleStepExpanded = (id: string) => {
    setExpandedStepIds((current) => ({ ...current, [id]: !current[id] }))
  }

  const startDragPreview = (event: React.DragEvent<HTMLElement>, selector: string) => {
    const row = event.currentTarget.closest(selector)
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
  }

  const clearDragPreview = () => {
    dragPreview.current?.remove()
    dragPreview.current = null
  }

  const goalsQuery = useQuery({
    queryKey: ['goals', false],
    queryFn: () => api.listGoals(false),
  })

  const stepsQuery = useQuery({
    queryKey: ['goal-steps', goalId],
    queryFn: () => api.listGoalSteps(goalId as string),
    enabled: Boolean(goalId),
  })

  const prefetchGoalSteps = (id: string) => {
    void queryClient.prefetchQuery({
      queryKey: ['goal-steps', id],
      queryFn: () => api.listGoalSteps(id),
    })
  }

  const createGoal = useMutation({
    mutationFn: api.createGoal,
    onSuccess: (data) => {
      queryClient.setQueryData<{ items: Goal[] }>(['goals', false], (old) =>
        old ? { items: [data.item, ...old.items] } : { items: [data.item] },
      )
      setIsGoalSheetOpen(false)
      setGoalSheet(null)
      navigate(`/goals/${data.item.id}`)
      void queryClient.invalidateQueries({ queryKey: ['goals'] })
    },
  })

  const updateGoal = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: GoalPayload }) => api.updateGoal(id, values),
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: Goal[] }>(['goals', false], (old) =>
        old ? { items: old.items.map((goal) => (goal.id === item.id ? item : goal)) } : old,
      )
      setIsGoalSheetOpen(false)
      setGoalSheet(null)
      void queryClient.invalidateQueries({ queryKey: ['goals'] })
    },
  })

  const deleteGoal = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteGoal(id)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['goals'] })
      const snapshot = queryClient.getQueryData<{ items: Goal[] }>(['goals', false])
      queryClient.setQueryData<{ items: Goal[] }>(['goals', false], (old) =>
        old ? { items: old.items.filter((goal) => goal.id !== id) } : old,
      )
      setIsGoalSheetOpen(false)
      setGoalSheet(null)
      navigate('/goals')
      return { snapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['goals', false], context.snapshot)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['goals'] })
      void queryClient.invalidateQueries({ queryKey: ['goal-steps'] })
    },
  })

  const createStep = useMutation({
    mutationFn: async (values: GoalStepPayload) => api.createGoalStep(goalId as string, values),
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: GoalStep[] }>(['goal-steps', goalId], (old) =>
        old ? { items: [...old.items, item] } : { items: [item] },
      )
      setIsStepSheetOpen(false)
      setStepSheet(null)
      setStepParentId(null)
      void queryClient.invalidateQueries({ queryKey: ['goal-steps', goalId] })
    },
  })

  const updateStep = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: GoalStepPayload }) =>
      api.updateGoalStep(goalId as string, id, values),
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: GoalStep[] }>(['goal-steps', goalId], (old) =>
        old ? { items: old.items.map((step) => (step.id === item.id ? item : step)) } : old,
      )
      setIsStepSheetOpen(false)
      setStepSheet(null)
      setStepParentId(null)
      void queryClient.invalidateQueries({ queryKey: ['goal-steps', goalId] })
    },
  })

  const toggleStepStatus = useMutation({
    mutationFn: async ({ stepId, nextStatus }: { stepId: string; nextStatus: GoalStatus }) =>
      api.updateGoalStep(goalId as string, stepId, { status: nextStatus }),
    onMutate: async ({ stepId, nextStatus }) => {
      await queryClient.cancelQueries({ queryKey: ['goal-steps', goalId] })
      const snapshot = queryClient.getQueryData<{ items: GoalStep[] }>(['goal-steps', goalId])
      queryClient.setQueryData<{ items: GoalStep[] }>(['goal-steps', goalId], (old) =>
        old ? { items: old.items.map((step) => (step.id === stepId ? { ...step, status: nextStatus } : step)) } : old,
      )
      return { snapshot }
    },
    onError: (_error, _variables, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['goal-steps', goalId], context.snapshot)
    },
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: GoalStep[] }>(['goal-steps', goalId], (old) =>
        old ? { items: old.items.map((step) => (step.id === item.id ? item : step)) } : old,
      )
    },
  })

  const deleteStep = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteGoalStep(goalId as string, id)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['goal-steps', goalId] })
      const snapshot = queryClient.getQueryData<{ items: GoalStep[] }>(['goal-steps', goalId])
      queryClient.setQueryData<{ items: GoalStep[] }>(['goal-steps', goalId], (old) =>
        old ? { items: old.items.filter((step) => step.id !== id && step.parentStepId !== id) } : old,
      )
      setIsStepSheetOpen(false)
      setStepSheet(null)
      setStepParentId(null)
      return { snapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['goal-steps', goalId], context.snapshot)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['goal-steps', goalId] })
    },
  })

  const updateGoalStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: GoalStatus }) => api.updateGoal(id, { status }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ['goals', false] })
      const snapshot = queryClient.getQueryData<{ items: Goal[] }>(['goals', false])
      queryClient.setQueryData<{ items: Goal[] }>(['goals', false], (old) =>
        old ? { items: old.items.map((goal) => (goal.id === id ? { ...goal, status } : goal)) } : old,
      )
      return { snapshot }
    },
    onError: (_error, _variables, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['goals', false], context.snapshot)
    },
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: Goal[] }>(['goals', false], (old) =>
        old ? { items: old.items.map((goal) => (goal.id === item.id ? item : goal)) } : old,
      )
    },
  })

  const updateGoalDescription = useMutation({
    mutationFn: async ({ id, description }: { id: string; description: string | null }) =>
      api.updateGoal(id, { description }),
    onMutate: async ({ id, description }) => {
      await queryClient.cancelQueries({ queryKey: ['goals', false] })
      const snapshot = queryClient.getQueryData<{ items: Goal[] }>(['goals', false])
      queryClient.setQueryData<{ items: Goal[] }>(['goals', false], (old) =>
        old ? { items: old.items.map((goal) => (goal.id === id ? { ...goal, description } : goal)) } : old,
      )
      return { snapshot }
    },
    onError: (_error, _variables, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['goals', false], context.snapshot)
    },
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: Goal[] }>(['goals', false], (old) =>
        old ? { items: old.items.map((goal) => (goal.id === item.id ? item : goal)) } : old,
      )
    },
  })

  const updateStepDescription = useMutation({
    mutationFn: async ({ stepId, description }: { stepId: string; description: string | null }) =>
      api.updateGoalStep(goalId as string, stepId, { description }),
    onMutate: async ({ stepId, description }) => {
      await queryClient.cancelQueries({ queryKey: ['goal-steps', goalId] })
      const snapshot = queryClient.getQueryData<{ items: GoalStep[] }>(['goal-steps', goalId])
      queryClient.setQueryData<{ items: GoalStep[] }>(['goal-steps', goalId], (old) =>
        old ? { items: old.items.map((step) => (step.id === stepId ? { ...step, description } : step)) } : old,
      )
      return { snapshot }
    },
    onError: (_error, _variables, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['goal-steps', goalId], context.snapshot)
    },
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: GoalStep[] }>(['goal-steps', goalId], (old) =>
        old ? { items: old.items.map((step) => (step.id === item.id ? item : step)) } : old,
      )
    },
  })

  const reorderGoals = async (fromId: string, toId: string) => {
    if (fromId === toId) return
    const list = activeGoals
    const fromIndex = list.findIndex((goal) => goal.id === fromId)
    const toIndex = list.findIndex((goal) => goal.id === toId)
    if (fromIndex < 0 || toIndex < 0) return

    const next = [...list]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)
    const order = new Map(next.map((goal, index) => [goal.id, index]))
    const snapshot = queryClient.getQueryData<{ items: Goal[] }>(['goals', false])

    queryClient.setQueryData<{ items: Goal[] }>(['goals', false], (current) => {
      if (!current) return current
      return {
        items: current.items
          .map((item) => (order.has(item.id) ? { ...item, sortOrder: order.get(item.id) ?? item.sortOrder } : item))
          .sort((left, right) => left.sortOrder - right.sortOrder),
      }
    })

    try {
      await Promise.all(
        next
          .map((goal, index) => (goal.sortOrder === index ? null : api.updateGoal(goal.id, { sortOrder: index })))
          .filter((request) => request !== null),
      )
    } catch {
      if (snapshot !== undefined) queryClient.setQueryData(['goals', false], snapshot)
    }
  }

  const reorderSteps = async (parentStepId: string | null, fromId: string, toId: string) => {
    if (fromId === toId || !goalId) return
    const siblings = parentStepId ? (substepsByParentId.get(parentStepId) ?? []) : rootSteps
    const fromIndex = siblings.findIndex((step) => step.id === fromId)
    const toIndex = siblings.findIndex((step) => step.id === toId)
    if (fromIndex < 0 || toIndex < 0) return

    const next = [...siblings]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)
    const order = new Map(next.map((step, index) => [step.id, index]))
    const snapshot = queryClient.getQueryData<{ items: GoalStep[] }>(['goal-steps', goalId])

    queryClient.setQueryData<{ items: GoalStep[] }>(['goal-steps', goalId], (current) => {
      if (!current) return current
      return {
        items: current.items
          .map((item) => (order.has(item.id) ? { ...item, sortOrder: order.get(item.id) ?? item.sortOrder } : item))
          .sort((left, right) => left.sortOrder - right.sortOrder || left.createdAt.localeCompare(right.createdAt)),
      }
    })

    try {
      await Promise.all(
        next
          .map((step, index) =>
            step.sortOrder === index ? null : api.updateGoalStep(goalId, step.id, { sortOrder: index }),
          )
          .filter((request) => request !== null),
      )
    } catch {
      if (snapshot !== undefined) queryClient.setQueryData(['goal-steps', goalId], snapshot)
    }
  }

  const goals = useMemo(
    () =>
      [...(goalsQuery.data?.items ?? [])].sort(
        (left, right) => left.sortOrder - right.sortOrder || right.createdAt.localeCompare(left.createdAt),
      ),
    [goalsQuery.data?.items],
  )
  const activeGoals = useMemo(() => goals.filter((goal) => goal.status !== 'completed'), [goals])
  const completedGoals = useMemo(() => goals.filter((goal) => goal.status === 'completed'), [goals])
  const completedVisible = showCompleted || activeGoals.length === 0
  const selectedGoal = goals.find((goal) => goal.id === goalId) ?? null
  const steps = stepsQuery.data?.items ?? []
  const { rootSteps, substepsByParentId } = useMemo(() => {
    const sorted = [...steps].sort(
      (left, right) => left.sortOrder - right.sortOrder || left.createdAt.localeCompare(right.createdAt),
    )
    const roots: GoalStep[] = []
    const byParent = new Map<string, GoalStep[]>()

    for (const step of sorted) {
      if (step.parentStepId) {
        const list = byParent.get(step.parentStepId) ?? []
        list.push(step)
        byParent.set(step.parentStepId, list)
      } else {
        roots.push(step)
      }
    }

    return { rootSteps: roots, substepsByParentId: byParent }
  }, [steps])

  const parentStepOptions = useMemo(
    () =>
      rootSteps
        .filter((step) => step.id !== stepSheet?.id)
        .map((step) => ({ value: step.id, label: step.title })),
    [rootSteps, stepSheet?.id],
  )
  const editedStepHasChildren = stepSheet ? (substepsByParentId.get(stepSheet.id)?.length ?? 0) > 0 : false

  useEffect(() => {
    if (!goalId && goals.length > 0) {
      const nextGoal = activeGoals[0] ?? completedGoals[0]
      if (nextGoal) navigate(`/goals/${nextGoal.id}`, { replace: true })
    }
  }, [activeGoals, completedGoals, goalId, goals.length, navigate])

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
      <div className="grid flex-1 grid-cols-1 content-start gap-3 p-3 sm:p-5 lg:content-stretch lg:grid-cols-[260px_minmax(0,1fr)]">
        <SectionGroup title="Список целей">
          {goalsQuery.isLoading ? (
            <GoalsListSkeleton />
          ) : goals.length === 0 ? (
            <div className="p-3">
              <EmptyState title="Пока нет целей" description="Создайте цель и добавляйте к ней шаги как к мини-задачам." />
            </div>
          ) : (
            <div>
              {activeGoals.map((goal) => (
                <GoalListItem
                  key={goal.id}
                  goal={goal}
                  selected={goal.id === goalId}
                  draggable
                  isDragOver={dragOverGoalId === goal.id}
                  onClick={() => navigate(`/goals/${goal.id}`)}
                  onPrefetch={() => prefetchGoalSteps(goal.id)}
                  onDragStart={(event) => {
                    dragGoalId.current = goal.id
                    event.dataTransfer.effectAllowed = 'move'
                    event.dataTransfer.setData('text/plain', goal.id)
                    startDragPreview(event, '[data-goal-row]')
                  }}
                  onDragOver={(event) => {
                    if (!dragGoalId.current) return
                    event.preventDefault()
                    if (dragGoalId.current !== goal.id) setDragOverGoalId(goal.id)
                  }}
                  onDragLeave={() => setDragOverGoalId((current) => (current === goal.id ? null : current))}
                  onDrop={(event) => {
                    event.preventDefault()
                    const fromId = dragGoalId.current
                    setDragOverGoalId(null)
                    dragGoalId.current = null
                    clearDragPreview()
                    if (fromId) void reorderGoals(fromId, goal.id)
                  }}
                  onDragEnd={() => {
                    clearDragPreview()
                    dragGoalId.current = null
                    setDragOverGoalId(null)
                  }}
                />
              ))}
              {completedGoals.length > 0 ? (
                <div className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setShowCompleted((value) => !value)}
                    className="flex w-full items-center justify-between px-5 py-3 text-left text-[13px] text-muted-foreground hover:bg-background"
                  >
                    <span>Завершённые · {completedGoals.length}</span>
                    <ChevronDown className={cn('h-4 w-4 transition-transform', completedVisible && 'rotate-180')} />
                  </button>
                  {completedVisible
                    ? completedGoals.map((goal) => (
                        <GoalListItem
                          key={goal.id}
                          goal={goal}
                          selected={goal.id === goalId}
                          onClick={() => navigate(`/goals/${goal.id}`)}
                          onPrefetch={() => prefetchGoalSteps(goal.id)}
                        />
                      ))
                    : null}
                </div>
              ) : null}
            </div>
          )}
        </SectionGroup>
        {!selectedGoal ? (
          <EmptyState title="Выберите цель" description="Слева появится список целей, а справа шаги и детали." />
        ) : (
          <div className="space-y-4">
            <SectionGroup
              title={
                <button
                  type="button"
                  onClick={() => {
                    setGoalSheet(selectedGoal)
                    setIsGoalSheetOpen(true)
                  }}
                  className="text-left transition-colors hover:text-foreground/75"
                >
                  {selectedGoal.title}
                </button>
              }
              action={
                <div className="flex items-center gap-2">
                  <InlineStatusSelect
                    value={selectedGoal.status}
                    options={goalStatusOptions}
                    onChange={(nextStatus) => updateGoalStatus.mutate({ id: selectedGoal.id, status: nextStatus })}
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
                <InlineRichTextEditor
                  key={selectedGoal.id}
                  value={selectedGoal.description ?? ''}
                  placeholder="Нажмите, чтобы добавить описание цели…"
                  onSave={(html) => {
                    const nextDescription = html && plainTextFromHtml(html) ? html : null
                    updateGoalDescription.mutate({ id: selectedGoal.id, description: nextDescription })
                  }}
                />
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
                    setStepParentId(null)
                    setIsStepSheetOpen(true)
                  }}
                  className="text-xs font-medium text-primary"
                >
                  + Новый шаг
                </button>
              }
            >
              {stepsQuery.isLoading ? (
                <GoalStepsSkeleton />
              ) : rootSteps.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="Шагов пока нет" description="Добавьте первый шаг, чтобы декомпозировать цель." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                <div className="min-w-[600px] divide-y divide-border">
                  {rootSteps.map((step) => {
                    const substeps = substepsByParentId.get(step.id) ?? []
                    const doneSubsteps = substeps.filter((sub) => sub.status === 'completed').length
                    const stepHasDescription = Boolean(step.description && plainTextFromHtml(step.description))
                    const stepExpanded = Boolean(expandedStepIds[step.id])

                    return (
                      <div key={step.id}>
                        <div
                          data-step-row
                          onDragOver={(event) => {
                            if (!dragStepRef.current || dragStepRef.current.parentStepId !== null) return
                            event.preventDefault()
                            if (dragStepRef.current.id !== step.id) setDragOverStepId(step.id)
                          }}
                          onDragLeave={() => setDragOverStepId((current) => (current === step.id ? null : current))}
                          onDrop={(event) => {
                            if (!dragStepRef.current || dragStepRef.current.parentStepId !== null) return
                            event.preventDefault()
                            const fromId = dragStepRef.current.id
                            setDragOverStepId(null)
                            dragStepRef.current = null
                            clearDragPreview()
                            void reorderSteps(null, fromId, step.id)
                          }}
                          className={cn(
                            'grid min-h-12 items-center gap-3 px-5 py-2 text-[13px]',
                            stepRowColumns,
                            dragOverStepId === step.id && 'bg-accent',
                          )}
                        >
                          <button
                            type="button"
                            draggable
                            aria-label="Перетащить шаг"
                            onDragStart={(event) => {
                              dragStepRef.current = { id: step.id, parentStepId: null }
                              event.dataTransfer.effectAllowed = 'move'
                              event.dataTransfer.setData('text/plain', step.id)
                              startDragPreview(event, '[data-step-row]')
                            }}
                            onDragEnd={() => {
                              clearDragPreview()
                              dragStepRef.current = null
                              setDragOverStepId(null)
                            }}
                            className="flex cursor-grab items-center justify-center text-muted-foreground/60 hover:text-muted-foreground active:cursor-grabbing"
                          >
                            <GripVertical className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              toggleStepStatus.mutate({
                                stepId: step.id,
                                nextStatus: step.status === 'completed' ? 'not_started' : 'completed',
                              })
                            }
                            className="flex h-4 w-4 items-center justify-center text-muted-foreground"
                            aria-label="Переключить статус шага"
                          >
                            {step.status === 'completed' ? (
                              <CheckCircle2 className="h-4 w-4 text-primary" />
                            ) : (
                              <Circle className="h-4 w-4" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setStepSheet(step)
                                  setStepParentId(null)
                                  setIsStepSheetOpen(true)
                                }}
                                className={cn(
                                  'truncate text-left font-medium transition-colors hover:text-foreground/75',
                                  step.status === 'completed' && 'text-muted-foreground line-through',
                                )}
                              >
                                {step.title}
                              </button>
                              {substeps.length > 0 ? (
                                <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                  {doneSubsteps}/{substeps.length}
                                </span>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => toggleStepExpanded(step.id)}
                                className={cn(
                                  'shrink-0 rounded p-0.5 transition-colors hover:text-foreground',
                                  stepHasDescription || stepExpanded ? 'text-muted-foreground' : 'text-muted-foreground/40',
                                )}
                                title={stepHasDescription ? 'Показать/скрыть описание' : 'Добавить описание'}
                              >
                                <FileText className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="truncate text-muted-foreground">
                            {step.startAt ? `${formatDateTimeLabel(step.startAt)} – ${formatDateTimeLabel(step.endAt)}` : 'Без срока'}
                          </div>
                          <div>
                            <InlineStatusSelect
                              value={step.status}
                              options={goalStatusOptions}
                              onChange={(nextStatus) => toggleStepStatus.mutate({ stepId: step.id, nextStatus })}
                            />
                          </div>
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              title="Добавить подшаг"
                              onClick={() => {
                                setStepSheet(null)
                                setStepParentId(step.id)
                                setIsStepSheetOpen(true)
                              }}
                              className="rounded-lg p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Редактировать шаг"
                              onClick={() => {
                                setStepSheet(step)
                                setStepParentId(null)
                                setIsStepSheetOpen(true)
                              }}
                              className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Удалить шаг"
                              onClick={() => setPendingDelete({ kind: 'step', id: step.id, hasChildren: substeps.length > 0 })}
                              className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        {stepExpanded ? (
                          <div className="border-t border-border/40 bg-muted/15 py-2 pr-5 pl-[3.75rem]">
                            <InlineRichTextEditor
                              key={step.id}
                              value={step.description ?? ''}
                              placeholder="Добавьте описание шага…"
                              onSave={(html) => {
                                const nextDescription = html && plainTextFromHtml(html) ? html : null
                                updateStepDescription.mutate({ stepId: step.id, description: nextDescription })
                              }}
                            />
                          </div>
                        ) : null}
                        {substeps.length > 0 ? (
                          <div className="border-t border-border/60 bg-muted/25">
                            {substeps.map((substep) => {
                              const subHasDescription = Boolean(substep.description && plainTextFromHtml(substep.description))
                              const subExpanded = Boolean(expandedStepIds[substep.id])

                              return (
                                <div key={substep.id} className="border-b border-border/50 last:border-b-0">
                                  <div
                                    data-step-row
                                    onDragOver={(event) => {
                                      if (!dragStepRef.current || dragStepRef.current.parentStepId !== step.id) return
                                      event.preventDefault()
                                      if (dragStepRef.current.id !== substep.id) setDragOverStepId(substep.id)
                                    }}
                                    onDragLeave={() => setDragOverStepId((current) => (current === substep.id ? null : current))}
                                    onDrop={(event) => {
                                      if (!dragStepRef.current || dragStepRef.current.parentStepId !== step.id) return
                                      event.preventDefault()
                                      const fromId = dragStepRef.current.id
                                      setDragOverStepId(null)
                                      dragStepRef.current = null
                                      clearDragPreview()
                                      void reorderSteps(step.id, fromId, substep.id)
                                    }}
                                    className={cn(
                                      'grid min-h-12 items-center gap-3 px-5 py-2 text-[13px]',
                                      stepRowColumns,
                                      dragOverStepId === substep.id && 'bg-accent',
                                    )}
                                  >
                                    <button
                                      type="button"
                                      draggable
                                      aria-label="Перетащить подшаг"
                                      onDragStart={(event) => {
                                        dragStepRef.current = { id: substep.id, parentStepId: step.id }
                                        event.dataTransfer.effectAllowed = 'move'
                                        event.dataTransfer.setData('text/plain', substep.id)
                                        startDragPreview(event, '[data-step-row]')
                                      }}
                                      onDragEnd={() => {
                                        clearDragPreview()
                                        dragStepRef.current = null
                                        setDragOverStepId(null)
                                      }}
                                      className="flex cursor-grab items-center justify-center text-muted-foreground/50 hover:text-muted-foreground active:cursor-grabbing"
                                    >
                                      <GripVertical className="h-4 w-4" />
                                    </button>
                                    <span />
                                    <div className="flex min-w-0 items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleStepStatus.mutate({
                                            stepId: substep.id,
                                            nextStatus: substep.status === 'completed' ? 'not_started' : 'completed',
                                          })
                                        }
                                        className="flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground"
                                        aria-label="Переключить статус подшага"
                                      >
                                        {substep.status === 'completed' ? (
                                          <CheckCircle2 className="h-4 w-4 text-primary" />
                                        ) : (
                                          <Circle className="h-4 w-4" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setStepSheet(substep)
                                          setStepParentId(substep.parentStepId)
                                          setIsStepSheetOpen(true)
                                        }}
                                        className={cn(
                                          'min-w-0 flex-1 truncate text-left transition-colors hover:text-foreground/75',
                                          substep.status === 'completed' && 'text-muted-foreground line-through',
                                        )}
                                      >
                                        {substep.title}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => toggleStepExpanded(substep.id)}
                                        className={cn(
                                          'shrink-0 rounded p-0.5 transition-colors hover:text-foreground',
                                          subHasDescription || subExpanded ? 'text-muted-foreground' : 'text-muted-foreground/40',
                                        )}
                                        title={subHasDescription ? 'Показать/скрыть описание' : 'Добавить описание'}
                                      >
                                        <FileText className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                    <div className="truncate text-muted-foreground">
                                      {substep.startAt ? `${formatDateTimeLabel(substep.startAt)} – ${formatDateTimeLabel(substep.endAt)}` : 'Без срока'}
                                    </div>
                                    <div>
                                      <InlineStatusSelect
                                        value={substep.status}
                                        options={goalStatusOptions}
                                        onChange={(nextStatus) => toggleStepStatus.mutate({ stepId: substep.id, nextStatus })}
                                      />
                                    </div>
                                    <div className="flex justify-end gap-1">
                                      <button
                                        type="button"
                                        title="Редактировать подшаг"
                                        onClick={() => {
                                          setStepSheet(substep)
                                          setStepParentId(substep.parentStepId)
                                          setIsStepSheetOpen(true)
                                        }}
                                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        title="Удалить подшаг"
                                        onClick={() => setPendingDelete({ kind: 'step', id: substep.id })}
                                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                  </div>
                                  {subExpanded ? (
                                    <div className="border-t border-border/40 bg-muted/10 py-2 pr-5 pl-[5rem]">
                                      <InlineRichTextEditor
                                        key={substep.id}
                                        value={substep.description ?? ''}
                                        placeholder="Добавьте описание подшага…"
                                        onSave={(html) => {
                                          const nextDescription = html && plainTextFromHtml(html) ? html : null
                                          updateStepDescription.mutate({ stepId: substep.id, description: nextDescription })
                                        }}
                                      />
                                    </div>
                                  ) : null}
                                </div>
                              )
                            })}
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
                </div>
              )}
            </SectionGroup>
          </div>
        )}
      </div>
      <Sheet open={isGoalSheetOpen} onOpenChange={(open) => { if (!open) setIsGoalSheetOpen(false) }}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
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
          onDelete={goalSheet ? async () => setPendingDelete({ kind: 'goal', id: goalSheet.id }) : null}
        />
          </div>
        </SheetContent>
      </Sheet>
      <Sheet
        open={isStepSheetOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsStepSheetOpen(false)
            setStepParentId(null)
          }
        }}
      >
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>
              {stepSheet
                ? stepSheet.parentStepId
                  ? 'Редактировать подшаг'
                  : 'Редактировать шаг'
                : stepParentId
                  ? 'Новый подшаг'
                  : 'Новый шаг'}
            </SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
        <GoalStepForm
          key={`${stepSheet?.id ?? 'new'}-${stepParentId ?? 'root'}`}
          step={stepSheet}
          defaultParentStepId={stepParentId}
          parentStepOptions={parentStepOptions}
          canHaveParent={!editedStepHasChildren}
          onSubmit={async (values) => {
            if (stepSheet) {
              await updateStep.mutateAsync({ id: stepSheet.id, values })
              return
            }

            await createStep.mutateAsync(values)
          }}
          onDelete={
            stepSheet
              ? async () => setPendingDelete({ kind: 'step', id: stepSheet.id, hasChildren: editedStepHasChildren })
              : null
          }
        />
          </div>
        </SheetContent>
      </Sheet>
      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        title={pendingDelete?.kind === 'goal' ? 'Удалить цель?' : 'Удалить шаг?'}
        description={
          pendingDelete?.kind === 'goal'
            ? 'Цель попадёт в архив. Её можно будет вернуть.'
            : pendingDelete?.hasChildren
              ? 'Шаг и все его подшаги исчезнут из цели. Это действие нельзя отменить.'
              : 'Шаг исчезнет из цели. Это действие нельзя отменить.'
        }
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        onConfirm={() => {
          if (!pendingDelete) return
          if (pendingDelete.kind === 'goal') void deleteGoal.mutateAsync(pendingDelete.id)
          else void deleteStep.mutateAsync(pendingDelete.id)
        }}
      />
    </div>
  )
}
