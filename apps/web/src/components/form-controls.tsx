import { format, parseISO, setHours, setMinutes } from 'date-fns'
import { ru } from 'date-fns/locale'
import { ChevronDown, Search, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { cn, formatRangeDate } from '../lib/utils'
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

  const time = format(date, 'HH:mm')
  const datePart = format(date, 'd MMM', { locale: ru })
  if (time === '09:00' || time === '00:00') {
    return datePart
  }
  return `${datePart}, ${time}`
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
    <SelectTrigger className="h-8 w-auto max-w-full">
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent position="popper" className="min-w-[12rem]">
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

export type SearchableSelectOption = {
  value: string
  label: string
  meta?: string
  searchText?: string
  icon?: ReactNode
}

export const SearchableSelect = ({
  value,
  onChange,
  options,
  placeholder = 'Выберите',
  searchPlaceholder = 'Поиск…',
  emptyText = 'Ничего не найдено',
}: {
  value: string
  onChange: (value: string) => void
  options: SearchableSelectOption[]
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
}) => {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const selected = options.find((option) => option.value === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((option) => {
      const haystack = `${option.label} ${option.meta ?? ''} ${option.searchText ?? ''}`.toLowerCase()
      return haystack.includes(q)
    })
  }, [options, query])

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (!nextOpen) setQuery('')
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 max-w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span className="flex min-w-0 items-center gap-2">
            {selected ? (
              <>
                {selected.icon}
                <span className="max-w-[14rem] truncate">{selected.label}</span>
              </>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            autoFocus
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Очистить поиск"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <div className="max-h-60 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="px-2 py-4 text-center text-xs text-muted-foreground">{emptyText}</div>
          ) : (
            filtered.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value)
                  setOpen(false)
                  setQuery('')
                }}
                className={cn(
                  'flex w-full min-w-0 items-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground',
                  option.value === value && 'bg-accent text-accent-foreground',
                )}
              >
                {option.icon ? <span className="mt-0.5 shrink-0">{option.icon}</span> : null}
                <span className="min-w-0 flex-1">
                  <span className="block break-words whitespace-normal">{option.label}</span>
                  {option.meta ? <span className="mt-0.5 block text-xs text-muted-foreground">{option.meta}</span> : null}
                </span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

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
