import { zodResolver } from '@hookform/resolvers/zod'
import { projectPayloadSchema, type Project, type ProjectPayload } from '@laiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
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
  TextareaClassName,
} from '../components/ui'
import { api } from '../lib/api'

const palette = ['#A7F3D0', '#F9A8D4', '#FDBA74', '#C4B5FD', '#93C5FD', '#FDE68A']

const projectFormSchema = z
  .object({
    name: z.string().trim().min(1),
    description: z.string().trim(),
    paymentType: z.enum(['hourly', 'fixed']),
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
          description: project.description ?? '',
          paymentType: project.paymentType,
          hourlyRate: project.hourlyRate,
          fixedAmount: project.fixedAmount,
          color: project.color,
          status: project.status,
        }
      : {
          name: '',
          description: '',
          paymentType: 'fixed',
          hourlyRate: null,
          fixedAmount: 0,
          color: palette[0],
          status: 'active',
        },
  })

  const paymentType = useWatch({ control, name: 'paymentType' })
  const selectedColor = useWatch({ control, name: 'color' })

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit(async (values) =>
        onSubmit(
          projectPayloadSchema.parse({
            ...values,
            description: values.description || null,
            hourlyRate: values.paymentType === 'hourly' ? values.hourlyRate : null,
            fixedAmount: values.paymentType === 'fixed' ? values.fixedAmount : null,
          }),
        ),
      )}
    >
      <Field label="Название" error={errors.name?.message}>
        <input className={InputClassName} placeholder="Новый проект" {...register('name')} />
      </Field>
      <Field label="Описание" error={errors.description?.message}>
        <textarea className={TextareaClassName} placeholder="Коротко о проекте" {...register('description')} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Тип оплаты" error={errors.paymentType?.message}>
          <select className={InputClassName} {...register('paymentType')}>
            <option value="fixed">Фикс</option>
            <option value="hourly">Почасовая</option>
          </select>
        </Field>
        <Field label="Статус" error={errors.status?.message}>
          <select className={InputClassName} {...register('status')}>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </select>
        </Field>
      </div>
      {paymentType === 'hourly' ? (
        <Field label="Ставка в час" error={errors.hourlyRate?.message}>
          <input
            type="number"
            min="0"
            step="0.01"
            className={InputClassName}
            {...register('hourlyRate', { setValueAs: (value) => (value === '' ? null : Number(value)) })}
          />
        </Field>
      ) : (
        <Field label="Стоимость проекта" error={errors.fixedAmount?.message}>
          <input
            type="number"
            min="0"
            step="0.01"
            className={InputClassName}
            {...register('fixedAmount', { setValueAs: (value) => (value === '' ? null : Number(value)) })}
          />
        </Field>
      )}
      <Field label="Цвет проекта" error={errors.color?.message}>
        <div className="flex flex-wrap gap-2">
          {palette.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => setValue('color', color, { shouldValidate: true })}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--line)]"
            >
              <span
                className="h-5 w-5 rounded-lg ring-2 ring-offset-2"
                style={{
                  backgroundColor: color,
                  ringColor: selectedColor === color ? color : 'transparent',
                } as CSSProperties}
              />
            </button>
          ))}
        </div>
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

  const projectsQuery = useQuery({
    queryKey: ['projects', false],
    queryFn: () => api.listProjects(false),
  })

  const createProject = useMutation({
    mutationFn: api.createProject,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['projects'] })
      setIsSheetOpen(false)
      setSheetProject(null)
    },
  })

  const updateProject = useMutation({
    mutationFn: async ({ id, values }: { id: string; values: ProjectPayload }) => {
      await api.updateProject(id, values)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['projects'] })
      setIsSheetOpen(false)
      setSheetProject(null)
    },
  })

  const deleteProject = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteProject(id)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['projects'] })
      setIsSheetOpen(false)
      setSheetProject(null)
    },
  })

  const projects = projectsQuery.data?.items ?? []

  return (
    <div className="min-h-screen bg-[var(--surface)]">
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
      <div className="px-8 py-6">
        {projectsQuery.isLoading ? (
          <LoadingBlock />
        ) : projects.length === 0 ? (
          <EmptyState title="Проектов пока нет" description="Создайте первый проект, чтобы привязывать к нему задачи и оплату." />
        ) : (
          <SectionGroup title="Список проектов">
            <div className="divide-y divide-[var(--line)]">
              {projects.map((project) => (
                <div key={project.id} className="grid h-11 grid-cols-[minmax(240px,1.5fr)_1fr_1fr_1fr_auto] items-center gap-4 px-5 text-[13px]">
                  <div className="flex items-center gap-2">
                    <ProjectDot color={project.color} />
                    <span className="truncate">{project.name}</span>
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    {project.paymentType === 'hourly'
                      ? `${project.hourlyRate?.toLocaleString('ru-RU') ?? 0} ₽/ч`
                      : `${project.fixedAmount?.toLocaleString('ru-RU') ?? 0} ₽`}
                  </div>
                  <div className="truncate text-[var(--text-secondary)]">{project.description || '—'}</div>
                  <div>
                    <StatusBadge
                      label={project.status}
                      tone={project.status === 'active' ? 'green' : project.status === 'paused' ? 'yellow' : 'gray'}
                    />
                  </div>
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSheetProject(project)
                        setIsSheetOpen(true)
                      }}
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface)]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Удалить проект?')) {
                          void deleteProject.mutateAsync(project.id)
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
          </SectionGroup>
        )}
      </div>
      <Sheet open={isSheetOpen} title={sheetProject ? 'Редактировать проект' : 'Новый проект'} onClose={() => setIsSheetOpen(false)}>
        <ProjectForm
          project={sheetProject}
          onSubmit={async (values) => {
            if (sheetProject) {
              await updateProject.mutateAsync({ id: sheetProject.id, values })
              return
            }

            await createProject.mutateAsync(values)
          }}
          onDelete={
            sheetProject
              ? async () => {
                  if (window.confirm('Удалить проект?')) {
                    await deleteProject.mutateAsync(sheetProject.id)
                  }
                }
              : null
          }
        />
      </Sheet>
    </div>
  )
}
