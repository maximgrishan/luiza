import type { TaskStatusTone } from '@luiza/shared'
import { useState } from 'react'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Input, Popover, PopoverContent, PopoverTrigger, StatusBadge } from './ui'
import { cn } from '../lib/utils'

export type StatusOption<T extends string> = {
  value: T
  label: string
  tone: TaskStatusTone
}

export function InlineStatusSelect<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: StatusOption<T>[]
  onChange: (nextValue: T) => void
}) {
  const current = options.find((option) => option.value === value) ?? options[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center rounded-full outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => event.stopPropagation()}
        >
          <StatusBadge label={current.label} tone={current.tone} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[140px]">
        {options.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onClick={(event) => {
              event.stopPropagation()
              if (option.value !== value) onChange(option.value)
            }}
            className={cn(option.value === value && 'bg-accent')}
          >
            <StatusBadge label={option.label} tone={option.tone} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export const formatMinutesShort = (minutes: number) => {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours > 0 && rest > 0) return `${hours} ч ${rest} мин`
  if (hours > 0) return `${hours} ч`
  return `${rest} мин`
}

export function InlineEstimatePopover({
  minutes,
  onSave,
  placeholder = '—',
  className,
}: {
  minutes: number | null
  onSave: (nextMinutes: number | null) => void
  placeholder?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [hours, setHours] = useState(0)
  const [mins, setMins] = useState(0)

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setHours(minutes ? Math.floor(minutes / 60) : 0)
      setMins(minutes ? minutes % 60 : 0)
    }
    setOpen(nextOpen)
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const safeHours = Math.max(0, Number.isFinite(hours) ? Math.floor(hours) : 0)
    const safeMins = Math.max(0, Math.min(59, Number.isFinite(mins) ? Math.floor(mins) : 0))
    const total = safeHours * 60 + safeMins
    onSave(total > 0 ? total : null)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(event) => event.stopPropagation()}
          className={cn(
            'inline-flex h-6 items-center rounded-md px-1.5 text-left text-[13px] leading-none text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
            className,
          )}
          title="Изменить оценку времени"
        >
          {minutes ? formatMinutesShort(minutes) : placeholder}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-3.5" onClick={(event) => event.stopPropagation()}>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="text-sm font-semibold">Оценка времени</div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="block text-xs text-muted-foreground">Часы</span>
              <Input
                type="number"
                min={0}
                placeholder="0"
                value={hours === 0 ? '' : hours}
                onChange={(event) => setHours(event.target.value === '' ? 0 : Number(event.target.value))}
                className="h-8"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-muted-foreground">Минуты</span>
              <Input
                type="number"
                min={0}
                max={59}
                placeholder="0"
                value={mins === 0 ? '' : mins}
                onChange={(event) => setMins(event.target.value === '' ? 0 : Number(event.target.value))}
                className="h-8"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            {minutes ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onSave(null)
                  setOpen(false)
                }}
              >
                Сбросить
              </Button>
            ) : null}
            <Button type="submit" size="sm">
              Оценить
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
