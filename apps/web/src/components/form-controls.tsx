import { format, parseISO, setHours, setMinutes } from 'date-fns'
import { ru } from 'date-fns/locale'
import { ChevronDown, Search, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { cn, formatRangeDate, formatRuDate } from '../lib/utils'
import { Button } from './ui/button'
import { Calendar } from './ui/calendar'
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

  return formatRuDate(date, date.getFullYear() === new Date().getFullYear() ? 'd MMM' : 'd MMM yyyy')
}

const formatPickerDateTime = (value?: string | null) => {
  const date = parseDateValue(value)
  if (!date) {
    return ''
  }

  const time = format(date, 'HH:mm')
  const datePart = formatRuDate(date, 'd MMM')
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
    <SelectTrigger size="sm" className="w-auto max-w-full">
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
                {option.icon ? <span className="flex h-5 shrink-0 items-center">{option.icon}</span> : null}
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
  const rawTime = selected ? format(selected, 'HH:mm') : '09:00'
  const hasExplicitTime = Boolean(selected && rawTime !== '09:00' && rawTime !== '00:00')
  const [timeEnabled, setTimeEnabled] = useState(hasExplicitTime)
  const label = formatPickerDateTime(value)

  const handleToggleTime = () => {
    const nextEnabled = !timeEnabled
    setTimeEnabled(nextEnabled)
    const base = selected ?? new Date()
    if (nextEnabled) {
      const initialTime = hasExplicitTime ? rawTime : '10:00'
      onChange(toDateTimeValue(applyTime(base, initialTime)))
    } else if (selected) {
      onChange(toDateTimeValue(applyTime(selected, '09:00')))
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (nextOpen) {
          setTimeEnabled(hasExplicitTime)
        }
      }}
    >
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
                setTimeEnabled(false)
                onChange('')
              }}
            >
              <X className="size-3" />
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        {timeEnabled ? (
          <div className="border-b p-3">
            <TimeSlotSelect
              value={hasExplicitTime ? rawTime : '10:00'}
              placeholder="Выберите время"
              onChange={(nextTime) => {
                const base = selected ?? new Date()
                if (!nextTime) {
                  setTimeEnabled(false)
                  onChange(toDateTimeValue(applyTime(base, '09:00')))
                  return
                }
                onChange(toDateTimeValue(applyTime(base, nextTime)))
              }}
            />
          </div>
        ) : null}
        <Calendar
          mode="single"
          locale={ru}
          weekStartsOn={1}
          selected={selected}
          onSelect={(date) => {
            if (!date) {
              return
            }
            const nextTime = timeEnabled ? (hasExplicitTime ? rawTime : '10:00') : '09:00'
            onChange(toDateTimeValue(applyTime(date, nextTime)))
            if (!timeEnabled) setOpen(false)
          }}
        />
        <div className="flex items-center justify-between border-t px-3 py-2.5 text-xs">
          <button
            type="button"
            onClick={handleToggleTime}
            className="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>Время</span>
            <span
              className={cn(
                'relative inline-flex h-4 w-7 items-center rounded-full transition-colors',
                timeEnabled ? 'bg-primary' : 'bg-muted-foreground/30',
              )}
            >
              <span
                className={cn(
                  'inline-block size-3 rounded-full bg-background transition-transform',
                  timeEnabled ? 'translate-x-3.5' : 'translate-x-0.5',
                )}
              />
            </span>
          </button>
          {value ? (
            <button
              type="button"
              onClick={() => {
                setTimeEnabled(false)
                onChange('')
              }}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Очистить
            </button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}

const timeSlots = Array.from({ length: 48 }, (_, index) => {
  const hours = String(Math.floor(index / 2)).padStart(2, '0')
  const minutes = index % 2 === 0 ? '00' : '30'
  return `${hours}:${minutes}`
})

const TimeSlotSelect = ({
  value,
  placeholder,
  onChange,
}: {
  value: string | null
  placeholder: string
  onChange: (value: string | null) => void
}) => {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex h-8 w-full items-center justify-between rounded-md bg-muted/60 px-2.5 text-xs transition-colors hover:bg-muted',
            value ? 'font-medium tabular-nums text-foreground' : 'text-muted-foreground',
          )}
        >
          <span>{value ?? placeholder}</span>
          {value ? (
            <span
              role="button"
              aria-label="Очистить время"
              className="inline-flex size-4 items-center justify-center rounded text-muted-foreground hover:text-foreground"
              onPointerDown={(event) => {
                event.preventDefault()
                event.stopPropagation()
                onChange(null)
              }}
            >
              <X className="size-3" />
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-28 p-1" align="start">
        <div className="max-h-52 overflow-y-auto">
          {timeSlots.map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => {
                onChange(slot)
                setOpen(false)
              }}
              className={cn(
                'flex w-full items-center rounded-sm px-2.5 py-1.5 text-xs tabular-nums transition-colors hover:bg-accent',
                slot === value && 'bg-accent font-medium text-foreground',
              )}
            >
              {slot}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export const formatScheduleDateSummary = ({
  entryDate,
  startTime,
  endTime,
}: {
  entryDate?: string
  startTime?: string | null
  endTime?: string | null
}) => {
  const start = parseDateValue(entryDate)
  if (!start) return ''
  const datePart = formatRuDate(start, 'd MMMM')
  const timePart = startTime ? (endTime ? `${startTime}–${endTime}` : startTime) : ''
  return timePart ? `${datePart}, ${timePart}` : datePart
}

export const ScheduleDateTimePicker = ({
  entryDate,
  startTime,
  endTime,
  onChange,
}: {
  entryDate: string
  startTime: string | null
  endTime: string | null
  onChange: (next: {
    entryDate: string
    startTime: string | null
    endTime: string | null
  }) => void
}) => {
  const [open, setOpen] = useState(false)
  const [timeEnabled, setTimeEnabled] = useState(Boolean(startTime || endTime))

  const startParsed = parseDateValue(entryDate)
  const summary = formatScheduleDateSummary({ entryDate, startTime, endTime })

  const handleToggleTime = () => {
    const nextEnabled = !timeEnabled
    setTimeEnabled(nextEnabled)
    if (nextEnabled) {
      onChange({
        entryDate,
        startTime: startTime ?? '09:00',
        endTime: endTime ?? null,
      })
    } else {
      onChange({
        entryDate,
        startTime: null,
        endTime: null,
      })
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (nextOpen) {
          setTimeEnabled(Boolean(startTime || endTime))
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="w-full justify-start gap-1.5 font-normal">
          <span className="truncate">{summary || <span className="text-muted-foreground">Выберите день…</span>}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        {timeEnabled ? (
          <div className="grid grid-cols-2 gap-2 border-b p-3">
            <TimeSlotSelect
              value={startTime}
              placeholder="Время начала"
              onChange={(nextStart) => onChange({ entryDate, startTime: nextStart, endTime })}
            />
            <TimeSlotSelect
              value={endTime}
              placeholder="Время конца"
              onChange={(nextEnd) => onChange({ entryDate, startTime, endTime: nextEnd })}
            />
          </div>
        ) : null}
        <Calendar
          mode="single"
          locale={ru}
          weekStartsOn={1}
          selected={startParsed}
          onSelect={(date) => {
            if (!date) return
            onChange({ entryDate: toDateOnlyValue(date), startTime, endTime })
            if (!timeEnabled) setOpen(false)
          }}
        />
        <div className="flex items-center justify-between border-t px-3 py-2.5 text-xs">
          <button
            type="button"
            onClick={handleToggleTime}
            className="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>Время</span>
            <span
              className={cn(
                'relative inline-flex h-4 w-7 items-center rounded-full transition-colors',
                timeEnabled ? 'bg-primary' : 'bg-muted-foreground/30',
              )}
            >
              <span
                className={cn(
                  'inline-block size-3 rounded-full bg-background transition-transform',
                  timeEnabled ? 'translate-x-3.5' : 'translate-x-0.5',
                )}
              />
            </span>
          </button>
          {startTime || endTime ? (
            <button
              type="button"
              onClick={() => {
                setTimeEnabled(false)
                onChange({ entryDate, startTime: null, endTime: null })
              }}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Очистить время
            </button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}
