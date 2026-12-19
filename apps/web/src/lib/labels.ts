import type { GoalStatus, PaymentType, ProjectStatus, ScheduleStatus, TaskPaymentStatus } from '@luiza/shared'

export const projectStatusLabel: Record<ProjectStatus, string> = {
  active: 'Активный',
  paused: 'На паузе',
  completed: 'Завершён',
  archived: 'В архиве',
}

export const taskStatusLabel: Record<string, string> = {
  todo: 'К выполнению',
  in_progress: 'В работе',
  review: 'На проверке',
  done: 'Готово',
  cancelled: 'Отменена',
}

export const goalStatusLabel: Record<GoalStatus, string> = {
  not_started: 'Не начата',
  in_progress: 'В работе',
  completed: 'Завершена',
}

export const scheduleStatusLabel: Record<ScheduleStatus, string> = {
  not_started: 'Не начато',
  in_progress: 'В процессе',
  done: 'Готово',
}

export const paymentTypeLabel: Record<PaymentType, string> = {
  hourly: 'Почасовая',
  fixed: 'Фикс',
  none: 'Без оплаты',
}

export const taskPaymentStatusLabel: Record<TaskPaymentStatus, string> = {
  unpaid: 'Не оплачено',
  partial: 'Частично',
  paid: 'Оплачено',
}

export const currencySymbolMap: Record<string, string> = {
  USD: '$',
  BYN: 'BYN',
  EUR: '€',
  RUB: '₽',
  USDT: 'USDT',
  PLN: 'zł',
}

export const currencyOptions = [
  { value: 'USD', label: '$ (USD)' },
  { value: 'BYN', label: 'BYN' },
  { value: 'EUR', label: '€ (EUR)' },
  { value: 'RUB', label: '₽ (RUB)' },
  { value: 'USDT', label: 'USDT' },
  { value: 'PLN', label: 'zł (PLN)' },
]

export const getCurrencySymbol = (currency?: string | null) => {
  const code = (currency ?? 'USD').toUpperCase()
  return currencySymbolMap[code] ?? code
}

export const formatMoney = (amount: number, currency?: string | null) => {
  const rounded = Math.round(amount * 100) / 100
  const formatted = rounded.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
  const symbol = getCurrencySymbol(currency)
  return `${formatted} ${symbol}`
}

export const formatProjectPayment = (project: {
  paymentType: PaymentType
  currency?: string | null
  hourlyRate: number | null
  fixedAmount: number | null
}) => {
  const symbol = getCurrencySymbol(project.currency)
  if (project.paymentType === 'hourly') {
    return `${project.hourlyRate?.toLocaleString('ru-RU') ?? 0} ${symbol}/ч`
  }

  if (project.paymentType === 'fixed') {
    return `${project.fixedAmount?.toLocaleString('ru-RU') ?? 0} ${symbol}`
  }

  return 'Без оплаты'
}
