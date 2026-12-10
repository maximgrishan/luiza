import { format, parseISO, setHours, setMinutes } from 'date-fns'
import { ru } from 'date-fns/locale'
import { X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { formatRangeDate } from '../lib/utils'
import { Button } from './ui/button'
import { Calendar } from './ui/calendar'
import { Input } from './ui/input'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Select as SelectRoot, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'

export type SelectOption = {
  value: string
  label: string
  icon?: ReactNode
}

const parseDateValue = (value?: string | null) => {
  if (!value) {
    return undefined
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year, month - 1, day)
  }

  return parseISO(value)
}

const formatPickerDate = (value?: string | null) => {
  const date = parseDateValue(value)
  if (!date) {
    return ''
  }

  return format(date, 'd MMMM', { locale: ru })
}

const formatPickerDateTime = (value?: string | null) => {
  const date = parseDateValue(value)
  if (!date) {
    return ''
  }

  return `${format(date, 'd MMM', { locale: ru })}, ${format(date, 'HH:mm')}`
}

const toDateOnlyValue = (date: Date) => formatRangeDate(date)

const toDateTimeValue = (date: Date) => date.toISOString()

const applyTime = (date: Date, time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return setMinutes(setHours(date, hours), minutes)
}

export const Select = ({
  value,
  onChange,
  options,
  placeholder = 'Выберите',
}: {
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
}) => (
  <SelectRoot value={value || undefined} onValueChange={onChange}>
    <SelectTrigger className="w-full">
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent>
      {options
        .filter((option) => option.value !== '')
        .map((option) => (
          <SelectItem key={option.value} value={option.value}>
            <span className="flex items-center gap-2">
              {option.icon}
              {option.label}
            </span>
          </SelectItem>
        ))}
    </SelectContent>
  </SelectRoot>
)

export const DatePicker = ({
  value,
  onChange,
  placeholder = 'Выберите дату',
}: {
  value?: string
  onChange: (value: string) => void
  placeholder?: string
}) => {
  const [open, setOpen] = useState(false)
  const selected = parseDateValue(value)
  const label = formatPickerDate(value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-start gap-1.5 font-normal">
          <span className="truncate">{label || <span className="text-muted-foreground">{placeholder}</span>}</span>
          {value ? (
            <span
              role="button"
              aria-label="Очистить дату"
              className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
              onPointerDown={(event) => {
                event.preventDefault()
                event.stopPropagation()
                onChange('')
              }}
            >
              <X className="size-3" />
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={ru}
          weekStartsOn={1}
          selected={selected}
          onSelect={(date) => {
            if (!date) {
              return
            }
            onChange(toDateOnlyValue(date))
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

export const DateTimePicker = ({
  value,
  onChange,
  placeholder = 'Выберите дату',
}: {
  value?: string
  onChange: (value: string) => void
  placeholder?: string
}) => {
  const [open, setOpen] = useState(false)
  const selected = parseDateValue(value)
  const timeValue = selected ? format(selected, 'HH:mm') : '09:00'
  const label = formatPickerDateTime(value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-start gap-1.5 font-normal">
          <span className="truncate">{label || <span className="text-muted-foreground">{placeholder}</span>}</span>
          {value ? (
            <span
              role="button"
              aria-label="Очистить дату"
              className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
              onPointerDown={(event) => {
                event.preventDefault()
                event.stopPropagation()
                onChange('')
              }}
            >
              <X className="size-3" />
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={ru}
          weekStartsOn={1}
          selected={selected}
          onSelect={(date) => {
            if (!date) {
              return
            }
            onChange(toDateTimeValue(applyTime(date, timeValue)))
          }}
        />
        <div className="border-t p-3">
          <Input
            type="time"
            value={timeValue}
            onChange={(event) => {
              const base = selected ?? new Date()
              onChange(toDateTimeValue(applyTime(base, event.target.value)))
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
