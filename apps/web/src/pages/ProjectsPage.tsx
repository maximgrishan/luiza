import { zodResolver } from '@hookform/resolvers/zod'
import { projectPayloadSchema, plainTextFromHtml, type Project, type ProjectPayload, type ProjectStatus } from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Banknote, CircleDot, Hash, Palette, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Select } from '../components/form-controls'
import { ProjectsPageSkeleton } from '../components/page-skeletons'
import { PropertyRow, sheetFooterClass, sheetTitleClass } from '../components/property-row'
import { InlineStatusSelect, type StatusOption } from '../components/inline-controls'
import { RichTextEditor } from '../components/rich-text-editor'
import {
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
} from '../components/ui'
import { api } from '../lib/api'
import { currencyOptions, formatProjectPayment, paymentTypeLabel, projectStatusLabel } from '../lib/labels'
import { cn } from '../lib/utils'

const palette = ['#F54900', '#009689', '#104E64', '#FFB900', '#FE9A00', '#AD46FF']

const paymentTypeOptions = [
  { value: 'fixed', label: paymentTypeLabel.fixed },
  { value: 'hourly', label: paymentTypeLabel.hourly },
  { value: 'none', label: paymentTypeLabel.none },
]

const projectStatusOptions: StatusOption<ProjectStatus>[] = [
  { value: 'active', label: projectStatusLabel.active, tone: 'green' },
  { value: 'paused', label: projectStatusLabel.paused, tone: 'yellow' },
  { value: 'completed', label: projectStatusLabel.completed, tone: 'gray' },
  { value: 'archived', label: projectStatusLabel.archived, tone: 'gray' },
]

const projectFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Введите название'),
    code: z
      .string()
      .trim()
      .max(12, 'Не длиннее 12 символов')
      .regex(/^[A-Za-z0-9_-]*$/, 'Только латиница, цифры, - и _'),
    description: z.string().max(32000),
    paymentType: z.enum(['hourly', 'fixed', 'none']),
    currency: z.string().min(1),
    hourlyRate: z.number().nullable(),
    fixedAmount: z.number().nullable(),
    color: z.string().regex(/^#([0-9A-Fa-f]{6})$/),
    status: z.enum(['active', 'paused', 'completed', 'archived']),
  })
  .superRefine((value, ctx) => {
    if (value.paymentType === 'hourly' && value.hourlyRate == null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['hourlyRate'], message: 'Укажите ставку в час' })
    }

    if (value.paymentType === 'fixed' && value.fixedAmount == null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['fixedAmount'], message: 'Укажите стоимость проекта' })
    }
  })

type ProjectFormValues = z.infer<typeof projectFormSchema>

const ProjectForm = ({
  project,
  onSubmit,
  onDelete,
}: {
  project: Project | null
  onSubmit: (values: ProjectPayload) => Promise<void>
  onDelete: (() => Promise<void>) | null
}) => {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setValue,
    control,
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: project
      ? {
          name: project.name,
          code: project.code ?? '',
          description: project.description ?? '',
          paymentType: project.paymentType,
          currency: project.currency ?? 'USD',
          hourlyRate: project.hourlyRate,
          fixedAmount: project.fixedAmount,
          color: project.color,
          status: project.status,
        }
      : {
          name: '',
          code: '',
          description: '',
          paymentType: 'fixed',
          currency: 'USD',
          hourlyRate: null,
          fixedAmount: null,
          color: palette[0],
          status: 'active',
        },
  })

  const paymentType = useWatch({ control, name: 'paymentType' })
  const selectedColor = useWatch({ control, name: 'color' })

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) =>
        onSubmit(
          projectPayloadSchema.parse({
            ...values,
            code: values.code.trim() || null,
            description: values.description && plainTextFromHtml(values.description) ? values.description : null,
            hourlyRate: values.paymentType === 'hourly' ? values.hourlyRate : null,
            fixedAmount: values.paymentType === 'fixed' ? values.fixedAmount : null,
          }),
        ),
      )}
    >
      <div>
        <input className={sheetTitleClass} placeholder="Новый проект" {...register('name')} />
        {errors.name?.message ? <p className="mt-1 text-xs text-destructive">{errors.name.message}</p> : null}
      </div>
      <div className="space-y-0.5">
        <PropertyRow icon={Hash} label="Ключ проекта" error={errors.code?.message}>
          <Input
            placeholder="gm"
            maxLength={12}
            className="h-8 w-28 font-mono text-xs"
            {...register('code')}
          />
          <span className="text-xs text-muted-foreground">напр. gm-1, vid-3</span>
        </PropertyRow>
        <PropertyRow icon={Banknote} label="Оплата" error={errors.paymentType?.message}>
          <Controller
            control={control}
            name="paymentType"
            render={({ field }) => <Select value={field.value} onChange={field.onChange} options={paymentTypeOptions} />}
          />
        </PropertyRow>
        <PropertyRow icon={CircleDot} label="Статус" error={errors.status?.message}>
          <Controller
            control={control}
            name="status"
            render={({ field }) => <Select value={field.value} onChange={field.onChange} options={projectStatusOptions} />}
          />
        </PropertyRow>
        {paymentType === 'hourly' ? (
          <PropertyRow icon={Wallet} label="Ставка в час" error={errors.hourlyRate?.message ?? errors.currency?.message}>
            <Input
              type="number"
              min="0"
              step="0.01"
              placeholder="0"
              className="h-8 w-24"
              {...register('hourlyRate', { setValueAs: (value) => (value === '' ? null : Number(value)) })}
            />
            <Controller
              control={control}
              name="currency"
              render={({ field }) => <Select value={field.value} onChange={field.onChange} options={currencyOptions} />}
            />
          </PropertyRow>
        ) : paymentType === 'fixed' ? (
          <PropertyRow icon={Wallet} label="Стоимость" error={errors.fixedAmount?.message ?? errors.currency?.message}>
            <Input
              type="number"
              min="0"
              step="0.01"
              placeholder="0"
              className="h-8 w-24"
              {...register('fixedAmount', { setValueAs: (value) => (value === '' ? null : Number(value)) })}
            />
            <Controller
              control={control}
              name="currency"
              render={({ field }) => <Select value={field.value} onChange={field.onChange} options={currencyOptions} />}
            />
          </PropertyRow>
        ) : null}
        <PropertyRow icon={Palette} label="Цвет" error={errors.color?.message} plain>
          <div className="flex flex-wrap gap-2">
            {palette.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setValue('color', color, { shouldValidate: true })}
                className={cn(
                  'flex size-7 items-center justify-center rounded-md border',
                  selectedColor === color ? 'border-ring' : 'border-border',
                )}
              >
                <span className="h-5 w-5 rounded-lg" style={{ backgroundColor: color }} />
              </button>
            ))}
          </div>
        </PropertyRow>
      </div>
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <div>
            <RichTextEditor value={field.value ?? ''} onChange={field.onChange} placeholder="Коротко о проекте" />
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
          {project ? 'Сохранить' : 'Создать проект'}
        </Button>
      </div>
    </form>
  )
}

export const ProjectsPage = () => {
  const queryClient = useQueryClient()
  const [sheetProject, setSheetProject] = useState<Project | null>(null)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [deleteProjectId, setDeleteProjectId] = useState<string | null>(null)

  const projectsQuery = useQuery({
    queryKey: ['projects', false],
    queryFn: () => api.listProjects(false),
  })

  const createProject = useMutation({
    mutationFn: api.createProject,
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: Project[] }>(['projects', item.status === 'archived'], (old) =>
        old ? { items: [item, ...old.items] } : { items: [item] },
      )
      setIsSheetOpen(false)
      setSheetProject(null)
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
  })

  const updateProject = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: ProjectPayload }) => api.updateProject(id, values),
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{ items: Project[] }>(['projects', false], (old) => {
        if (!old) return old
        if (item.status === 'archived') {
          return { items: old.items.filter((project) => project.id !== item.id) }
        }
        return { items: old.items.map((project) => (project.id === item.id ? item : project)) }
      })
      setIsSheetOpen(false)
      setSheetProject(null)
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
  })

  const patchProjectStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ProjectStatus }) => api.updateProject(id, { status }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ['projects'] })
      const snapshot = queryClient.getQueryData<{ items: Project[] }>(['projects', false])
      queryClient.setQueryData<{ items: Project[] }>(['projects', false], (old) => {
        if (!old) return old
        if (status === 'archived') {
          return { items: old.items.filter((project) => project.id !== id) }
        }
        return { items: old.items.map((project) => (project.id === id ? { ...project, status } : project)) }
      })
      return { snapshot }
    },
    onError: (_error, _variables, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['projects', false], context.snapshot)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
  })

  const deleteProject = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteProject(id)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['projects'] })
      const snapshots = queryClient.getQueriesData<{ items: Project[] }>({ queryKey: ['projects'] })
      queryClient.setQueriesData<{ items: Project[] }>({ queryKey: ['projects'] }, (old) =>
        old ? { items: old.items.filter((project) => project.id !== id) } : old,
      )
      setIsSheetOpen(false)
      setSheetProject(null)
      return { snapshots }
    },
    onError: (_error, _id, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
  })

  const projects = projectsQuery.data?.items ?? []

  return (
    <div className="min-h-full bg-background">
      <PageHeader
        title="Все проекты"
        actions={
          <Button
            onClick={() => {
              setSheetProject(null)
              setIsSheetOpen(true)
            }}
          >
            <Plus className="mr-2 h-4 w-4" />
            Новый проект
          </Button>
        }
      />
      <div className="p-3 sm:p-5">
        {projectsQuery.isLoading ? (
          <ProjectsPageSkeleton />
        ) : projectsQuery.isError ? (
          <div className="space-y-3">
            <EmptyState
              title="Не удалось загрузить проекты"
              description={projectsQuery.error instanceof Error ? projectsQuery.error.message : 'Проверьте подключение к API и попробуйте ещё раз.'}
            />
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => void projectsQuery.refetch()}>
                Повторить
              </Button>
            </div>
          </div>
        ) : projects.length === 0 ? (
          <EmptyState title="Проектов пока нет" description="Создайте первый проект, чтобы привязывать к нему задачи и оплату." />
        ) : (
          <SectionGroup title="Список проектов">
            <div className="overflow-x-auto">
              <div className="min-w-[580px] divide-y divide-border">
              {projects.map((project) => (
                <div key={project.id} className="grid h-9 grid-cols-[minmax(200px,1.5fr)_1fr_1fr_1fr_auto] items-center gap-3 px-3 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setSheetProject(project)
                      setIsSheetOpen(true)
                    }}
                    className="flex min-w-0 items-center gap-2 text-left transition-colors hover:text-foreground/75"
                  >
                    <ProjectDot color={project.color} />
                    <span className="truncate">{project.name}</span>
                    {project.code ? (
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {project.code}
                      </span>
                    ) : null}
                  </button>
                  <div className="text-muted-foreground">{formatProjectPayment(project)}</div>
                  <div className="truncate text-muted-foreground">{project.description ? plainTextFromHtml(project.description) : '—'}</div>
                  <div>
                    <InlineStatusSelect
                      value={project.status}
                      options={projectStatusOptions}
                      onChange={(nextStatus) => patchProjectStatus.mutate({ id: project.id, status: nextStatus })}
                    />
                  </div>
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSheetProject(project)
                        setIsSheetOpen(true)
                      }}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteProjectId(project.id)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-background"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              </div>
            </div>
          </SectionGroup>
        )}
      </div>
      <Sheet open={isSheetOpen} onOpenChange={(open) => { if (!open) setIsSheetOpen(false) }}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{sheetProject ? 'Редактировать проект' : 'Новый проект'}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">
        <ProjectForm
          project={sheetProject}
          onSubmit={async (values) => {
            if (sheetProject) {
              await updateProject.mutateAsync({ id: sheetProject.id, values })
              return
            }

            await createProject.mutateAsync(values)
          }}
          onDelete={sheetProject ? async () => setDeleteProjectId(sheetProject.id) : null}
        />
          </div>
        </SheetContent>
      </Sheet>
      <ConfirmDeleteDialog
        open={deleteProjectId !== null}
        title="Удалить проект?"
        description="Проект исчезнет из списка. Это действие нельзя отменить."
        onOpenChange={(open) => {
          if (!open) setDeleteProjectId(null)
        }}
        onConfirm={() => {
          if (deleteProjectId) void deleteProject.mutateAsync(deleteProjectId)
        }}
      />
    </div>
  )
}
