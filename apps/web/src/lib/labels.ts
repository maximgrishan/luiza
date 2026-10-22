import type { GoalStatus, PaymentType, ProjectStatus, ScheduleStatus, TaskStatus } from '@luiza/shared'

export const projectStatusLabel: Record<ProjectStatus, string> = {
  active: 'Активный',
  paused: 'На паузе',
  completed: 'Завершён',
  archived: 'В архиве',
}

export const taskStatusLabel: Record<TaskStatus, string> = {
  todo: 'К выполнению',
  in_progress: 'В работе',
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

export const formatProjectPayment = (project: {
  paymentType: PaymentType
  hourlyRate: number | null
  fixedAmount: number | null
}) => {
  if (project.paymentType === 'hourly') {
    return `${project.hourlyRate?.toLocaleString('ru-RU') ?? 0} ₽/ч`
  }

  if (project.paymentType === 'fixed') {
    return `${project.fixedAmount?.toLocaleString('ru-RU') ?? 0} ₽`
  }

  return 'Без оплаты'
}
