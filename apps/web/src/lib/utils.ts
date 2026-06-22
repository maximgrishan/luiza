import { clsx, type ClassValue } from 'clsx'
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

export const cn = (...inputs: ClassValue[]) => clsx(inputs)

export const formatDateLabel = (value: string | null | undefined, pattern = 'd MMM') => {
  if (!value) {
    return '—'
  }

  return format(parseISO(value), pattern)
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
  const date = new Date(value)
  return date.toISOString()
}

export const today = () => new Date()

export const getTaskGroupLabel = (startAt: string) => {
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
