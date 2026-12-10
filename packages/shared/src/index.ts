import { z } from 'zod'

export const plainTextFromHtml = (value: string) => value.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()

const richTextSchema = z.string().max(32000)
const requiredRichTextSchema = richTextSchema.refine((value) => plainTextFromHtml(value).length > 0, 'Введите текст')

export const paymentTypeSchema = z.enum(['hourly', 'fixed', 'none'])
export const projectStatusSchema = z.enum(['active', 'paused', 'completed', 'archived'])
export const taskStatusSchema = z.enum(['todo', 'in_progress', 'done', 'cancelled'])
export const goalStatusSchema = z.enum(['not_started', 'in_progress', 'completed'])
export const scheduleStatusSchema = z.enum(['not_started', 'in_progress', 'done'])

export const idSchema = z.uuid()
export const dateSchema = z.iso.date()
export const dateTimeSchema = z.iso.datetime({ offset: true })
export const moneySchema = z.number().finite().nonnegative()
export const optionalMoneySchema = moneySchema.nullable()

const nullableString = z.string().trim().nullable()
const optionalTrimmedString = z.string().trim().optional()

export const profileSchema = z.object({
  id: idSchema,
  email: z.email(),
  fullName: z.string().trim().nullable(),
})

export const projectSchema = z.object({
  id: idSchema,
  userId: idSchema,
  name: z.string().trim().min(1, 'Введите название').max(120, 'Название слишком длинное'),
  description: nullableString,
  paymentType: paymentTypeSchema,
  hourlyRate: optionalMoneySchema,
  fixedAmount: optionalMoneySchema,
  color: z.string().regex(/^#([0-9A-Fa-f]{6})$/),
  status: projectStatusSchema,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

const projectPayloadBaseSchema = z.object({
  name: z.string().trim().min(1, 'Введите название').max(120, 'Название слишком длинное'),
  description: richTextSchema.optional().nullable(),
  paymentType: paymentTypeSchema,
  hourlyRate: optionalMoneySchema.optional(),
  fixedAmount: optionalMoneySchema.optional(),
  color: z.string().regex(/^#([0-9A-Fa-f]{6})$/),
  status: projectStatusSchema.default('active'),
})

const refineProjectPayment = (
  value: { paymentType?: 'hourly' | 'fixed' | 'none'; hourlyRate?: number | null; fixedAmount?: number | null },
  ctx: z.RefinementCtx,
) => {
  if (value.paymentType === 'hourly' && value.hourlyRate == null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['hourlyRate'],
      message: 'Укажите ставку в час',
    })
  }

  if (value.paymentType === 'fixed' && value.fixedAmount == null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['fixedAmount'],
      message: 'Укажите стоимость проекта',
    })
  }
}

export const projectPayloadSchema = projectPayloadBaseSchema.superRefine(refineProjectPayment)

export const projectUpdateSchema = projectPayloadBaseSchema
  .extend({ status: projectStatusSchema.optional() })
  .partial()
  .superRefine(refineProjectPayment)
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const taskSchema = z.object({
  id: idSchema,
  userId: idSchema,
  projectId: idSchema,
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  description: nullableString,
  startAt: dateTimeSchema.nullable(),
  endAt: dateTimeSchema.nullable(),
  paymentAmount: moneySchema,
  plannedMinutes: z.number().int().min(0).max(1440).nullable(),
  status: taskStatusSchema,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

const taskPayloadBaseSchema = z.object({
  projectId: idSchema,
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  description: z.string().max(32000).optional().nullable(),
  startAt: dateTimeSchema.nullable(),
  endAt: dateTimeSchema.nullable(),
  paymentAmount: moneySchema,
  plannedMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  status: taskStatusSchema.default('todo'),
})

const refineTaskDates = (
  value: { startAt?: string | null; endAt?: string | null },
  ctx: z.RefinementCtx,
) => {
  if (value.startAt && value.endAt && new Date(value.endAt).getTime() < new Date(value.startAt).getTime()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endAt'],
      message: 'Дата окончания должна быть позже даты начала',
    })
  }
}

export const taskPayloadSchema = taskPayloadBaseSchema.superRefine(refineTaskDates)

export const taskUpdateSchema = taskPayloadBaseSchema
  .extend({ status: taskStatusSchema.optional() })
  .partial()
  .superRefine(refineTaskDates)
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const tasksFilterSchema = z.object({
  projectId: idSchema.optional(),
  status: taskStatusSchema.optional(),
  from: optionalTrimmedString,
  to: optionalTrimmedString,
  archived: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
})

export const scheduleEntrySchema = z.object({
  id: idSchema,
  userId: idSchema,
  entryDate: dateSchema,
  content: requiredRichTextSchema,
  taskId: idSchema.nullable(),
  status: scheduleStatusSchema,
  plannedMinutes: z.number().int().min(0).max(1440).nullable(),
  sortOrder: z.number().int(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

export const scheduleEntryPayloadSchema = z.object({
  entryDate: dateSchema,
  content: requiredRichTextSchema,
  taskId: idSchema.nullable().optional(),
  status: scheduleStatusSchema.default('not_started'),
  plannedMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  sortOrder: z.number().int().optional(),
})

export const scheduleEntryUpdateSchema = scheduleEntryPayloadSchema
  .extend({ status: scheduleStatusSchema.optional() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const scheduleFilterSchema = z.object({
  from: dateSchema,
  to: dateSchema,
})

export const goalSchema = z.object({
  id: idSchema,
  userId: idSchema,
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  description: nullableString,
  targetDate: dateSchema.nullable(),
  status: goalStatusSchema,
  sortOrder: z.number().int(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

export const goalPayloadSchema = z.object({
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  description: richTextSchema.optional().nullable(),
  targetDate: dateSchema.optional().nullable(),
  status: goalStatusSchema.default('not_started'),
  sortOrder: z.number().int().optional(),
})

export const goalUpdateSchema = goalPayloadSchema
  .extend({ status: goalStatusSchema.optional() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const goalStepSchema = z.object({
  id: idSchema,
  goalId: idSchema,
  parentStepId: idSchema.nullable(),
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  description: nullableString,
  startAt: dateTimeSchema.nullable(),
  endAt: dateTimeSchema.nullable(),
  status: goalStatusSchema,
  sortOrder: z.number().int(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

const goalStepPayloadBaseSchema = z.object({
  parentStepId: idSchema.optional().nullable(),
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  description: richTextSchema.optional().nullable(),
  startAt: dateTimeSchema.optional().nullable(),
  endAt: dateTimeSchema.optional().nullable(),
  status: goalStatusSchema.default('not_started'),
  sortOrder: z.number().int().optional(),
})

const refineGoalStepDates = (
  value: { startAt?: string | null; endAt?: string | null },
  ctx: z.RefinementCtx,
) => {
  if (value.startAt && value.endAt && new Date(value.endAt).getTime() < new Date(value.startAt).getTime()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endAt'],
      message: 'Дата окончания должна быть позже даты начала',
    })
  }
}

export const goalStepPayloadSchema = goalStepPayloadBaseSchema.superRefine(refineGoalStepDates)

export const goalStepUpdateSchema = goalStepPayloadBaseSchema
  .extend({ status: goalStatusSchema.optional() })
  .partial()
  .superRefine(refineGoalStepDates)
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const authCredentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(6).max(128),
})

export type Profile = z.infer<typeof profileSchema>
export type Project = z.infer<typeof projectSchema>
export type PaymentType = z.infer<typeof paymentTypeSchema>
export type ProjectStatus = z.infer<typeof projectStatusSchema>
export type ProjectPayload = z.infer<typeof projectPayloadSchema>
export type ProjectUpdate = z.infer<typeof projectUpdateSchema>
export type Task = z.infer<typeof taskSchema>
export type TaskStatus = z.infer<typeof taskStatusSchema>
export type TaskPayload = z.infer<typeof taskPayloadSchema>
export type TaskUpdate = z.infer<typeof taskUpdateSchema>
export type TasksFilter = z.infer<typeof tasksFilterSchema>
export type ScheduleEntry = z.infer<typeof scheduleEntrySchema>
export type ScheduleEntryPayload = z.infer<typeof scheduleEntryPayloadSchema>
export type ScheduleEntryUpdate = z.infer<typeof scheduleEntryUpdateSchema>
export type ScheduleFilter = z.infer<typeof scheduleFilterSchema>
export type Goal = z.infer<typeof goalSchema>
export type GoalStatus = z.infer<typeof goalStatusSchema>
export type ScheduleStatus = z.infer<typeof scheduleStatusSchema>
export type GoalPayload = z.infer<typeof goalPayloadSchema>
export type GoalUpdate = z.infer<typeof goalUpdateSchema>
export type GoalStep = z.infer<typeof goalStepSchema>
export type GoalStepPayload = z.infer<typeof goalStepPayloadSchema>
export type GoalStepUpdate = z.infer<typeof goalStepUpdateSchema>
export type AuthCredentials = z.infer<typeof authCredentialsSchema>
