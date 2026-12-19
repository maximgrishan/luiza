import { z } from 'zod'

export const plainTextFromHtml = (value: string) => value.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
export const hasRichContent = (value: string) => plainTextFromHtml(value).length > 0 || /<img\b/i.test(value)

const richTextSchema = z.string().max(32000, 'Текст слишком длинный')
const requiredRichTextSchema = richTextSchema.refine((value) => hasRichContent(value), 'Введите текст')

export const paymentTypeSchema = z.enum(['hourly', 'fixed', 'none'])
export const taskPaymentStatusSchema = z.enum(['unpaid', 'partial', 'paid'])
export const projectStatusSchema = z.enum(['active', 'paused', 'completed', 'archived'])
export const taskStatusToneSchema = z.enum(['gray', 'yellow', 'orange', 'red', 'pink', 'purple', 'blue', 'cyan', 'green'])
export const taskStatusConfigSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1, 'Введите название статуса').max(60, 'Название слишком длинное'),
  tone: taskStatusToneSchema,
})
export const DEFAULT_TASK_STATUSES: z.infer<typeof taskStatusConfigSchema>[] = [
  { id: 'todo', label: 'К выполнению', tone: 'gray' },
  { id: 'in_progress', label: 'В работе', tone: 'yellow' },
  { id: 'review', label: 'На проверке', tone: 'blue' },
  { id: 'done', label: 'Готово', tone: 'green' },
]
export const taskStatusSchema = z.string().trim().min(1, 'Выберите статус').max(60)
export const goalStatusSchema = z.enum(['not_started', 'in_progress', 'completed'])
export const scheduleStatusSchema = z.enum(['not_started', 'in_progress', 'done'])

export const idSchema = z.uuid()
export const currencySchema = z.string().trim().min(1).max(10)
export const projectCodeSchema = z
  .string()
  .trim()
  .max(12, 'Ключ не длиннее 12 символов')
  .regex(/^[A-Za-z0-9_-]*$/, 'Только латиница, цифры, - и _')
  .transform((value) => (value.length > 0 ? value : null))
  .nullable()
export const formatTaskCode = (task: { taskNumber: number }, project?: { code?: string | null } | null) =>
  project?.code ? `${project.code}-${task.taskNumber}` : `#${task.taskNumber}`
export const dateSchema = z.iso.date()
export const yearMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Выберите месяц и год')
export const timeOfDaySchema = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Укажите время в формате ЧЧ:ММ')
export const dateTimeSchema = z.iso.datetime({ offset: true })
export const moneySchema = z.number().finite().nonnegative()
export const optionalMoneySchema = moneySchema.nullable()

const nullableString = z.string().trim().nullable()
const optionalTrimmedString = z.string().trim().optional()

export const profileSocialLinkSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1, 'Введите название').max(60, 'Название слишком длинное'),
  url: z.string().trim().min(1, 'Введите ссылку').max(500, 'Ссылка слишком длинная'),
})

export const profileEducationItemSchema = z.object({
  id: z.string().min(1),
  level: z.string().trim().max(120, 'Слишком длинное значение').optional().default(''),
  institution: z.string().trim().min(1, 'Введите учебное заведение').max(200, 'Название слишком длинное'),
  degree: z.string().trim().max(240, 'Текст слишком длинный'),
  year: z.string().trim().max(12, 'Слишком длинное значение'),
})

export const profileLanguageItemSchema = z.object({
  id: z.string().min(1),
  language: z.string().trim().min(1, 'Введите язык').max(80, 'Слишком длинное название'),
  level: z.string().trim().max(80, 'Слишком длинное значение'),
})

export const profileInfoItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1, 'Введите поле').max(100, 'Название слишком длинное'),
  value: z.string().trim().min(1, 'Введите значение').max(240, 'Значение слишком длинное'),
})

export const profileSchema = z.object({
  id: idSchema,
  email: z.email(),
  fullName: nullableString,
  initials: nullableString,
  avatarUrl: nullableString,
  headline: nullableString,
  specialization: nullableString,
  location: nullableString,
  workFormat: nullableString,
  employmentType: nullableString,
  birthDate: dateSchema.nullable(),
  phone: nullableString,
  contactEmail: nullableString,
  telegram: nullableString,
  preferredContact: nullableString,
  shortBio: nullableString,
  about: nullableString,
  educationLevel: nullableString,
  skills: z.array(z.string().trim().min(1).max(60)),
  portfolioCategories: z.array(z.string().trim().min(1).max(80)),
  taskStatuses: z.array(taskStatusConfigSchema),
  socialLinks: z.array(profileSocialLinkSchema),
  education: z.array(profileEducationItemSchema),
  languages: z.array(profileLanguageItemSchema),
  additionalInfo: z.array(profileInfoItemSchema),
  updatedAt: dateTimeSchema,
})

const optionalNullableText = (max: number, message = 'Текст слишком длинный') =>
  z.string().trim().max(max, message).nullable().optional()

export const profileUpdateSchema = z
  .object({
    fullName: optionalNullableText(160, 'Имя слишком длинное'),
    initials: optionalNullableText(12, 'Инициалы слишком длинные'),
    avatarUrl: optionalNullableText(2000, 'Ссылка слишком длинная'),
    headline: optionalNullableText(160, 'Заголовок слишком длинный'),
    specialization: optionalNullableText(240, 'Текст слишком длинный'),
    location: optionalNullableText(160, 'Текст слишком длинный'),
    workFormat: optionalNullableText(160, 'Текст слишком длинный'),
    employmentType: optionalNullableText(240, 'Текст слишком длинный'),
    birthDate: dateSchema.nullable().optional(),
    phone: optionalNullableText(60, 'Номер слишком длинный'),
    contactEmail: optionalNullableText(160, 'Email слишком длинный'),
    telegram: optionalNullableText(200, 'Ссылка слишком длинная'),
    preferredContact: optionalNullableText(120, 'Текст слишком длинный'),
    shortBio: optionalNullableText(4000, 'Текст слишком длинный'),
    about: optionalNullableText(30000, 'Текст слишком длинный'),
    educationLevel: optionalNullableText(120, 'Текст слишком длинный'),
    skills: z.array(z.string().trim().min(1).max(60, 'Навык слишком длинный')).optional(),
    portfolioCategories: z.array(z.string().trim().min(1).max(80, 'Название слишком длинное')).optional(),
    taskStatuses: z.array(taskStatusConfigSchema).min(1, 'Должен остаться хотя бы один статус').optional(),
    socialLinks: z.array(profileSocialLinkSchema).optional(),
    education: z.array(profileEducationItemSchema).optional(),
    languages: z.array(profileLanguageItemSchema).optional(),
    additionalInfo: z.array(profileInfoItemSchema).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const profileExperienceSchema = z.object({
  id: idSchema,
  userId: idSchema,
  company: z.string().trim().min(1, 'Введите компанию').max(160, 'Название слишком длинное'),
  location: nullableString,
  industry: nullableString,
  position: z.string().trim().min(1, 'Введите должность').max(160, 'Название слишком длинное'),
  startMonth: yearMonthSchema,
  endMonth: yearMonthSchema.nullable(),
  isCurrent: z.boolean(),
  description: nullableString,
  sortOrder: z.number().int(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

const profileExperiencePayloadBaseSchema = z.object({
  company: z.string().trim().min(1, 'Введите компанию').max(160, 'Название слишком длинное'),
  location: optionalNullableText(120, 'Текст слишком длинный'),
  industry: optionalNullableText(200, 'Текст слишком длинный'),
  position: z.string().trim().min(1, 'Введите должность').max(160, 'Название слишком длинное'),
  startMonth: yearMonthSchema,
  endMonth: yearMonthSchema.nullable().optional(),
  isCurrent: z.boolean().default(false),
  description: z.string().max(16000, 'Описание слишком длинное').nullable().optional(),
  sortOrder: z.number().int().optional(),
})

const refineProfileExperienceDates = (
  value: { isCurrent?: boolean; startMonth?: string; endMonth?: string | null },
  ctx: z.RefinementCtx,
) => {
  if (!value.isCurrent && value.startMonth && value.endMonth && value.endMonth < value.startMonth) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endMonth'],
      message: 'Дата окончания не может быть раньше даты начала',
    })
  }
}

export const profileExperiencePayloadSchema =
  profileExperiencePayloadBaseSchema.superRefine(refineProfileExperienceDates)

export const profileExperienceUpdateSchema = profileExperiencePayloadBaseSchema
  .extend({ isCurrent: z.boolean().optional() })
  .partial()
  .superRefine(refineProfileExperienceDates)
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const profilePortfolioItemSchema = z.object({
  id: idSchema,
  userId: idSchema,
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  category: nullableString,
  startDate: dateSchema.nullable(),
  endDate: dateSchema.nullable(),
  isNda: z.boolean(),
  description: nullableString,
  imageUrl: nullableString,
  url: nullableString,
  tags: z.array(z.string().trim().min(1).max(60)),
  sortOrder: z.number().int(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

const profilePortfolioPayloadBaseSchema = z.object({
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  category: optionalNullableText(80, 'Название слишком длинное'),
  startDate: dateSchema.nullable().optional(),
  endDate: dateSchema.nullable().optional(),
  isNda: z.boolean().optional(),
  description: z.string().max(4000, 'Описание слишком длинное').nullable().optional(),
  imageUrl: optionalNullableText(2000, 'Ссылка слишком длинная'),
  url: optionalNullableText(1000, 'Ссылка слишком длинная'),
  tags: z.array(z.string().trim().min(1).max(60)).optional(),
  sortOrder: z.number().int().optional(),
})

export const profilePortfolioPayloadSchema = profilePortfolioPayloadBaseSchema

export const profilePortfolioUpdateSchema = profilePortfolioPayloadBaseSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const projectSchema = z.object({
  id: idSchema,
  userId: idSchema,
  name: z.string().trim().min(1, 'Введите название').max(120, 'Название слишком длинное'),
  code: z.string().trim().nullable(),
  description: nullableString,
  paymentType: paymentTypeSchema,
  currency: currencySchema,
  hourlyRate: optionalMoneySchema,
  fixedAmount: optionalMoneySchema,
  color: z.string().regex(/^#([0-9A-Fa-f]{6})$/),
  status: projectStatusSchema,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

const projectPayloadBaseSchema = z.object({
  name: z.string().trim().min(1, 'Введите название').max(120, 'Название слишком длинное'),
  code: projectCodeSchema.optional(),
  description: richTextSchema.optional().nullable(),
  paymentType: paymentTypeSchema,
  currency: currencySchema.default('USD'),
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
  .extend({ status: projectStatusSchema.optional(), currency: currencySchema.optional() })
  .partial()
  .superRefine(refineProjectPayment)
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const taskSchema = z.object({
  id: idSchema,
  userId: idSchema,
  projectId: idSchema,
  parentTaskId: idSchema.nullable(),
  taskNumber: z.number().int().positive(),
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  description: nullableString,
  startAt: dateTimeSchema.nullable(),
  endAt: dateTimeSchema.nullable(),
  paymentType: paymentTypeSchema,
  paymentStatus: taskPaymentStatusSchema,
  currency: currencySchema,
  paymentAmount: moneySchema,
  paidAmount: moneySchema,
  hourlyRate: optionalMoneySchema,
  plannedMinutes: z.number().int().min(0).nullable(),
  trackedSeconds: z.number().int().nonnegative(),
  timerStartedAt: dateTimeSchema.nullable(),
  status: taskStatusSchema,
  sortOrder: z.number().int(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

const taskPayloadBaseSchema = z.object({
  projectId: idSchema,
  parentTaskId: idSchema.optional().nullable(),
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  description: z.string().max(32000).optional().nullable(),
  startAt: dateTimeSchema.nullable(),
  endAt: dateTimeSchema.nullable(),
  paymentType: paymentTypeSchema.default('none'),
  paymentStatus: taskPaymentStatusSchema.default('unpaid'),
  currency: currencySchema.default('USD'),
  paymentAmount: moneySchema.default(0),
  paidAmount: moneySchema.default(0),
  hourlyRate: optionalMoneySchema.optional(),
  plannedMinutes: z.number().int().min(0).nullable().optional(),
  status: taskStatusSchema.default('todo'),
  sortOrder: z.number().int().optional(),
})

const refineTaskPayload = (
  value: {
    startAt?: string | null
    endAt?: string | null
    paymentType?: 'hourly' | 'fixed' | 'none'
    hourlyRate?: number | null
  },
  ctx: z.RefinementCtx,
) => {
  if (value.startAt && value.endAt && new Date(value.endAt).getTime() < new Date(value.startAt).getTime()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endAt'],
      message: 'Дата окончания должна быть позже даты начала',
    })
  }
  if (value.paymentType === 'hourly' && value.hourlyRate == null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['hourlyRate'],
      message: 'Укажите ставку в час',
    })
  }
}

export const taskPayloadSchema = taskPayloadBaseSchema.superRefine(refineTaskPayload)

export const taskUpdateSchema = taskPayloadBaseSchema
  .extend({
    status: taskStatusSchema.optional(),
    paymentType: paymentTypeSchema.optional(),
    paymentStatus: taskPaymentStatusSchema.optional(),
    currency: currencySchema.optional(),
    paymentAmount: moneySchema.optional(),
    paidAmount: moneySchema.optional(),
  })
  .partial()
  .superRefine(refineTaskPayload)
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const taskTimeEntrySchema = z.object({
  id: idSchema,
  taskId: idSchema,
  userId: idSchema,
  startedAt: dateTimeSchema,
  endedAt: dateTimeSchema.nullable(),
  durationSeconds: z.number().int().nonnegative(),
  note: nullableString,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

export const taskTimeEntryPayloadSchema = z.object({
  startedAt: dateTimeSchema,
  durationSeconds: z.number().int().positive('Укажите длительность больше 0'),
  note: z.string().trim().max(500, 'Комментарий слишком длинный').optional().nullable(),
})

export const taskTimeEntryUpdateSchema = z
  .object({
    startedAt: dateTimeSchema.optional(),
    durationSeconds: z.number().int().positive('Укажите длительность больше 0').optional(),
    note: z.string().trim().max(500, 'Комментарий слишком длинный').optional().nullable(),
  })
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
  endDate: dateSchema.nullable(),
  startTime: timeOfDaySchema.nullable(),
  endTime: timeOfDaySchema.nullable(),
  content: requiredRichTextSchema,
  notes: nullableString,
  taskId: idSchema.nullable(),
  status: scheduleStatusSchema,
  plannedMinutes: z.number().int().min(0).nullable(),
  trackedSeconds: z.number().int().nonnegative(),
  timerStartedAt: dateTimeSchema.nullable(),
  sortOrder: z.number().int(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

const scheduleEntryPayloadBaseSchema = z.object({
  entryDate: dateSchema,
  endDate: dateSchema.nullable().optional(),
  startTime: timeOfDaySchema.nullable().optional(),
  endTime: timeOfDaySchema.nullable().optional(),
  content: requiredRichTextSchema,
  notes: richTextSchema.optional().nullable(),
  taskId: idSchema.nullable().optional(),
  status: scheduleStatusSchema.default('not_started'),
  plannedMinutes: z.number().int().min(0).nullable().optional(),
  sortOrder: z.number().int().optional(),
})

const refineScheduleDates = (
  value: { entryDate?: string; endDate?: string | null },
  ctx: z.RefinementCtx,
) => {
  if (value.entryDate && value.endDate && value.endDate < value.entryDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endDate'],
      message: 'Дата окончания должна быть не раньше даты начала',
    })
  }
}

export const scheduleEntryPayloadSchema = scheduleEntryPayloadBaseSchema.superRefine(refineScheduleDates)

export const scheduleEntryUpdateSchema = scheduleEntryPayloadBaseSchema
  .extend({ status: scheduleStatusSchema.optional() })
  .partial()
  .superRefine(refineScheduleDates)
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const scheduleTimeEntrySchema = z.object({
  id: idSchema,
  scheduleEntryId: idSchema,
  userId: idSchema,
  startedAt: dateTimeSchema,
  endedAt: dateTimeSchema.nullable(),
  durationSeconds: z.number().int().nonnegative(),
  note: nullableString,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

export const scheduleTimeEntryPayloadSchema = taskTimeEntryPayloadSchema
export const scheduleTimeEntryUpdateSchema = taskTimeEntryUpdateSchema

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
  email: z.string().trim().min(1, 'Введите email').pipe(z.email('Введите корректный email')),
  password: z
    .string()
    .min(1, 'Введите пароль')
    .min(6, 'Пароль должен содержать минимум 6 символов')
    .max(128, 'Пароль слишком длинный'),
})

export const noteTagSchema = z.object({
  id: idSchema,
  userId: idSchema,
  name: z.string().trim().min(1, 'Введите название').max(40, 'Название слишком длинное'),
  color: z.string().regex(/^#([0-9A-Fa-f]{6})$/),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

export const noteTagPayloadSchema = z.object({
  name: z.string().trim().min(1, 'Введите название').max(40, 'Название слишком длинное'),
  color: z.string().regex(/^#([0-9A-Fa-f]{6})$/).optional(),
})

export const noteTagUpdateSchema = noteTagPayloadSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const noteItemSchema = z.object({
  id: idSchema,
  noteId: idSchema,
  title: z.string().trim().min(1, 'Введите пункт').max(240, 'Пункт слишком длинный'),
  done: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

export const noteItemPayloadSchema = z.object({
  title: z.string().trim().min(1, 'Введите пункт').max(240, 'Пункт слишком длинный'),
  done: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
})

export const noteItemUpdateSchema = noteItemPayloadSchema
  .extend({ done: z.boolean().optional() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const noteSchema = z.object({
  id: idSchema,
  userId: idSchema,
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  body: nullableString,
  pinned: z.boolean(),
  sortOrder: z.number().int(),
  items: z.array(noteItemSchema),
  tags: z.array(noteTagSchema),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
})

export const notePayloadSchema = z.object({
  title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
  body: richTextSchema.optional().nullable(),
  pinned: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  tagIds: z.array(idSchema).optional(),
})

export const noteUpdateSchema = notePayloadSchema
  .extend({ pinned: z.boolean().optional() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Нужно изменить хотя бы одно поле')

export const noteTagIdsSchema = z.object({
  tagIds: z.array(idSchema),
})

export type Profile = z.infer<typeof profileSchema>
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>
export type ProfileSocialLink = z.infer<typeof profileSocialLinkSchema>
export type ProfileEducationItem = z.infer<typeof profileEducationItemSchema>
export type ProfileLanguageItem = z.infer<typeof profileLanguageItemSchema>
export type ProfileInfoItem = z.infer<typeof profileInfoItemSchema>
export type ProfileExperience = z.infer<typeof profileExperienceSchema>
export type ProfileExperiencePayload = z.infer<typeof profileExperiencePayloadSchema>
export type ProfileExperienceUpdate = z.infer<typeof profileExperienceUpdateSchema>
export type ProfilePortfolioItem = z.infer<typeof profilePortfolioItemSchema>
export type ProfilePortfolioPayload = z.infer<typeof profilePortfolioPayloadSchema>
export type ProfilePortfolioUpdate = z.infer<typeof profilePortfolioUpdateSchema>
export type ProfileBundle = {
  profile: Profile
  experiences: ProfileExperience[]
  portfolio: ProfilePortfolioItem[]
}
export type Project = z.infer<typeof projectSchema>
export type PaymentType = z.infer<typeof paymentTypeSchema>
export type TaskPaymentStatus = z.infer<typeof taskPaymentStatusSchema>
export type ProjectStatus = z.infer<typeof projectStatusSchema>
export type ProjectPayload = z.infer<typeof projectPayloadSchema>
export type ProjectUpdate = z.infer<typeof projectUpdateSchema>
export type Task = z.infer<typeof taskSchema>
export type TaskStatus = z.infer<typeof taskStatusSchema>
export type TaskStatusTone = z.infer<typeof taskStatusToneSchema>
export type TaskStatusConfig = z.infer<typeof taskStatusConfigSchema>
export type TaskPayload = z.infer<typeof taskPayloadSchema>
export type TaskUpdate = z.infer<typeof taskUpdateSchema>
export type TaskTimeEntry = z.infer<typeof taskTimeEntrySchema>
export type TaskTimeEntryPayload = z.infer<typeof taskTimeEntryPayloadSchema>
export type TaskTimeEntryUpdate = z.infer<typeof taskTimeEntryUpdateSchema>
export type TasksFilter = z.infer<typeof tasksFilterSchema>
export type ScheduleEntry = z.infer<typeof scheduleEntrySchema>
export type ScheduleEntryPayload = z.infer<typeof scheduleEntryPayloadSchema>
export type ScheduleEntryUpdate = z.infer<typeof scheduleEntryUpdateSchema>
export type ScheduleTimeEntry = z.infer<typeof scheduleTimeEntrySchema>
export type ScheduleTimeEntryPayload = z.infer<typeof scheduleTimeEntryPayloadSchema>
export type ScheduleTimeEntryUpdate = z.infer<typeof scheduleTimeEntryUpdateSchema>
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
export type NoteTag = z.infer<typeof noteTagSchema>
export type NoteTagPayload = z.infer<typeof noteTagPayloadSchema>
export type NoteTagUpdate = z.infer<typeof noteTagUpdateSchema>
export type NoteItem = z.infer<typeof noteItemSchema>
export type NoteItemPayload = z.infer<typeof noteItemPayloadSchema>
export type NoteItemUpdate = z.infer<typeof noteItemUpdateSchema>
export type Note = z.infer<typeof noteSchema>
export type NotePayload = z.infer<typeof notePayloadSchema>
export type NoteUpdate = z.infer<typeof noteUpdateSchema>

export type ActiveTimerInfo =
  | {
      kind: 'task'
      id: string
      title: string
      code: string
      timerStartedAt: string
      trackedSeconds: number
    }
  | {
      kind: 'schedule'
      id: string
      title: string
      entryDate: string
      timerStartedAt: string
      trackedSeconds: number
    }
