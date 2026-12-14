import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isThisWeek,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ru } from 'date-fns/locale'

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

export const formatRuDate = (date: Date, pattern: string) => format(date, pattern, { locale: ru }).replace(/\./g, '')

export const formatDateLabel = (value: string | null | undefined, pattern = 'd MMM') => {
  if (!value) {
    return '—'
  }

  return formatRuDate(parseISO(value), pattern)
}

export const formatDateTimeLabel = (value: string | null | undefined) => formatDateLabel(value, 'd MMMM yyyy, HH:mm')

export const formatTaskDeadline = (value: string | null | undefined) => formatDateLabel(value, 'd MMMM')

export const formatTaskDateRange = (startAt: string | null | undefined, endAt: string | null | undefined) => {
  if (!startAt && !endAt) return null
  if (startAt && endAt) {
    const start = parseISO(startAt)
    const end = parseISO(endAt)
    if (isSameDay(start, end)) {
      return formatRuDate(start, 'd MMM')
    }
    return `${formatRuDate(start, 'd MMM')} – ${formatRuDate(end, 'd MMM')}`
  }
  if (startAt) return formatRuDate(parseISO(startAt), 'd MMM')
  return `до ${formatRuDate(parseISO(endAt as string), 'd MMM')}`
}

export const formatDateTimeInput = (value: string | null | undefined) => {
  if (!value) {
    return ''
  }

  const date = parseISO(value)
  const timezoneOffset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - timezoneOffset).toISOString().slice(0, 16)
}

export const toIsoDateTime = (value: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year, month - 1, day, 12, 0, 0).toISOString()
  }

  const date = new Date(value)
  return date.toISOString()
}

export const today = () => new Date()

export const getTaskGroupLabel = (startAt: string | null) => {
  if (!startAt) {
    return 'Без срока'
  }

  const date = parseISO(startAt)
  const now = today()

  if (isBefore(date, now) && !isSameDay(date, now)) {
    return 'Просрочено'
  }

  if (isSameDay(date, now)) {
    return 'Сегодня'
  }

  if (isSameDay(date, addDays(now, 1))) {
    return 'Завтра'
  }

  if (isThisWeek(date, { weekStartsOn: 1 }) || isBefore(date, endOfWeek(now, { weekStartsOn: 1 }))) {
    return 'На этой неделе'
  }

  return 'Позже'
}

export const buildWeekRange = (anchor: Date) => ({
  from: startOfWeek(anchor, { weekStartsOn: 1 }),
  to: endOfWeek(anchor, { weekStartsOn: 1 }),
})

export const buildMonthRange = (anchor: Date) => ({
  from: startOfMonth(anchor),
  to: endOfMonth(anchor),
})

export const formatRangeDate = (date: Date) => format(date, 'yyyy-MM-dd')

export const groupBy = <T,>(items: T[], getKey: (item: T) => string) => {
  return items.reduce<Record<string, T[]>>((groups, item) => {
    const key = getKey(item)
    groups[key] ??= []
    groups[key].push(item)
    return groups
  }, {})
}

export const compareNullableDates = (left: string | null | undefined, right: string | null | undefined) => {
  if (!left && !right) {
    return 0
  }

  if (!left) {
    return 1
  }

  if (!right) {
    return -1
  }

  return isAfter(parseISO(left), parseISO(right)) ? 1 : -1
}
