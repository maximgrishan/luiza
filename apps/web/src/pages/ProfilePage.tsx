import { zodResolver } from '@hookform/resolvers/zod'
import {
  plainTextFromHtml,
  profileExperiencePayloadSchema,
  profilePortfolioPayloadSchema,
  profileUpdateSchema,
  type Profile,
  type ProfileBundle,
  type ProfileEducationItem,
  type ProfileExperience,
  type ProfileExperiencePayload,
  type ProfileInfoItem,
  type ProfileLanguageItem,
  type ProfilePortfolioItem,
  type ProfilePortfolioPayload,
  type ProfileSocialLink,
  type ProfileUpdate,
} from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { differenceInYears, parseISO } from 'date-fns'
import {
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Clock3,
  Copy,
  FileText,
  Folder,
  Globe,
  GraduationCap,
  ImagePlus,
  Languages,
  Link2,
  LoaderCircle,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { DatePicker } from '../components/form-controls'
import { ProfilePageSkeleton } from '../components/page-skeletons'
import { PropertyRow, sheetFooterClass, sheetTitleClass } from '../components/property-row'
import { RichTextContent, RichTextEditor } from '../components/rich-text-editor'
import {
  Badge,
  Button,
  ConfirmDeleteDialog,
  Input,
  PageHeader,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SectionGroup,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../components/ui'
import { api } from '../lib/api'
import { cn, formatRuDate } from '../lib/utils'

type ProfileTab = 'cv' | 'portfolio'

const monthNamesShort = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']

const DEFAULT_PORTFOLIO_CATEGORIES = [
  'Сайт',
  'Интернет-магазин',
  'Лендинг',
  'Дизайн',
  'Веб-приложение',
  'Плагин / Модуль',
  'Брендинг',
  'Другое',
]

const AutoResizePropField = ({
  value,
  onChange,
  placeholder,
  maxLength,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  maxLength?: number
  className?: string
}) => {
  const ref = useRef<HTMLTextAreaElement | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(32, el.scrollHeight)}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value.replace(/\r?\n/g, ' '))}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
      className={cn(
        'min-h-8 w-full resize-none overflow-hidden rounded-md border-0 bg-transparent px-2 py-1.5 text-sm leading-5 break-words whitespace-pre-wrap outline-none transition-colors placeholder:text-muted-foreground hover:bg-muted/50 focus-visible:bg-muted/60',
        className,
      )}
    />
  )
}

const pluralizeRu = (value: number, one: string, few: string, many: string) => {
  const abs = Math.abs(value) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return many
  if (last > 1 && last < 5) return few
  if (last === 1) return one
  return many
}

const formatMonthsRu = (totalMonths: number) => {
  if (totalMonths <= 0) return '—'
  const years = Math.floor(totalMonths / 12)
  const months = totalMonths % 12
  const parts: string[] = []
  if (years > 0) parts.push(`${years} ${pluralizeRu(years, 'год', 'года', 'лет')}`)
  if (months > 0) parts.push(`${months} мес`)
  return parts.join(' ')
}

const formatYearMonth = (ym?: string | null) => {
  if (!ym) return ''
  const [year, month] = ym.split('-')
  const monthIdx = Number(month) - 1
  if (!year || Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) return ym
  return `${monthNamesShort[monthIdx]} ${year}`
}

const formatExperiencePeriod = (exp: Pick<ProfileExperience, 'startMonth' | 'endMonth' | 'isCurrent'>) => {
  const startLabel = formatYearMonth(exp.startMonth)
  if (exp.isCurrent || !exp.endMonth) return `${startLabel} – сейчас`
  return `${startLabel} – ${formatYearMonth(exp.endMonth)}`
}

const formatPortfolioPeriod = (startDate?: string | null, endDate?: string | null) => {
  if (!startDate && !endDate) return null
  const fmt = (value: string) => {
    const parsed = parseISO(value)
    return Number.isNaN(parsed.getTime()) ? value : formatRuDate(parsed, 'MMM yyyy')
  }
  if (startDate && endDate) {
    const s = fmt(startDate)
    const e = fmt(endDate)
    return s === e ? s : `${s} – ${e}`
  }
  return startDate ? fmt(startDate) : fmt(endDate!)
}

const getCurrentYearMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

const ymToIsoDate = (ym?: string | null) => {
  if (!ym) return ''
  return /^\d{4}-\d{2}$/.test(ym) ? `${ym}-01` : ym
}

const isoDateToYm = (value: string) => {
  if (!value) return ''
  return value.slice(0, 7)
}

const toMonthIndex = (ym: string) => {
  const [year, month] = ym.split('-').map(Number)
  return year * 12 + (month - 1)
}

const calcJobMonths = (exp: Pick<ProfileExperience, 'startMonth' | 'endMonth' | 'isCurrent'>) => {
  const startIdx = toMonthIndex(exp.startMonth)
  const endYm = exp.isCurrent || !exp.endMonth ? getCurrentYearMonth() : exp.endMonth
  const endIdx = toMonthIndex(endYm)
  if (Number.isNaN(startIdx) || Number.isNaN(endIdx) || endIdx < startIdx) return 0
  return endIdx - startIdx + 1
}

const calcTotalExperienceMonths = (experiences: ProfileExperience[]) => {
  const covered = new Set<number>()
  const nowYm = getCurrentYearMonth()
  for (const exp of experiences) {
    const startIdx = toMonthIndex(exp.startMonth)
    const endIdx = toMonthIndex(exp.isCurrent || !exp.endMonth ? nowYm : exp.endMonth)
    if (Number.isNaN(startIdx) || Number.isNaN(endIdx) || endIdx < startIdx) continue
    for (let idx = startIdx; idx <= endIdx; idx += 1) {
      covered.add(idx)
    }
  }
  return covered.size
}

const formatBirthAndAge = (birthDate?: string | null) => {
  if (!birthDate) return null
  const parsed = parseISO(birthDate)
  if (Number.isNaN(parsed.getTime())) return null
  const age = differenceInYears(new Date(), parsed)
  const dateLabel = formatRuDate(parsed, 'd MMM yyyy')
  if (age >= 0 && age < 120) {
    return `${age} ${pluralizeRu(age, 'год', 'года', 'лет')}, ${dateLabel}`
  }
  return dateLabel
}

const deriveInitials = (fullName?: string | null, email?: string | null) => {
  const words = (fullName ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase()
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (email ?? 'LU').slice(0, 2).toUpperCase()
}

const normalizeUrl = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed) || /^tel:/i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

const extractHostLabel = (value?: string | null) => {
  if (!value) return ''
  try {
    const u = new URL(normalizeUrl(value))
    return u.hostname.replace(/^www\./, '')
  } catch {
    return value
  }
}

const isHtmlString = (value?: string | null) => Boolean(value && /<[a-z][\s\S]*>/i.test(value))

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const toEditorHtml = (value?: string | null) => {
  if (!value?.trim()) return ''
  if (isHtmlString(value)) return value
  return value
    .split('\n')
    .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<p></p>'))
    .join('')
}

const toPlainText = (value?: string | null) => {
  if (!value?.trim()) return ''
  return isHtmlString(value) ? plainTextFromHtml(value) : value.trim()
}

const cleanEditorOutput = (html: string) => {
  if (!html.trim()) return null
  if (plainTextFromHtml(html).trim().length === 0 && !/<img\b/i.test(html)) return null
  return html
}

const prepareImageForUpload = async (file: File, maxDimension: number): Promise<Blob> => {
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return file
  }
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Не удалось прочитать изображение'))
      el.src = objectUrl
    })
    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(img, 0, 0, width, height)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/webp', 0.9),
    )
    if (blob && blob.size > 0) return blob

    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.9),
    )
    return jpegBlob && jpegBlob.size > 0 ? jpegBlob : file
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

const buildContactsText = (profile: Profile) => {
  const lines: string[] = []
  if (profile.phone) lines.push(profile.phone)
  const email = profile.contactEmail || profile.email
  if (email) lines.push(email)
  for (const link of profile.socialLinks) {
    lines.push(`${link.label}: ${link.url}`)
  }
  return lines.join('\n')
}

const buildExperienceItemText = (exp: ProfileExperience) => {
  const lines: string[] = []
  const period = formatExperiencePeriod(exp)
  const duration = formatMonthsRu(calcJobMonths(exp))
  lines.push(`${exp.company}${exp.location ? `, ${exp.location}` : ''} (${period}, ${duration})`)
  lines.push(exp.position)
  if (exp.industry) lines.push(exp.industry)
  const desc = toPlainText(exp.description)
  if (desc) lines.push(desc)
  return lines.join('\n')
}

const buildPlainTextCv = ({ profile, experiences, portfolio }: ProfileBundle) => {
  const sections: string[] = []
  const headerLines: string[] = []
  if (profile.fullName) headerLines.push(profile.fullName)
  if (profile.headline) headerLines.push(profile.headline)
  const meta: string[] = []
  const birth = formatBirthAndAge(profile.birthDate)
  if (birth) meta.push(birth)
  if (profile.location) meta.push(profile.location)
  if (profile.workFormat) meta.push(profile.workFormat)
  if (meta.length > 0) headerLines.push(meta.join(' · '))
  if (profile.specialization) headerLines.push(`Специализации: ${profile.specialization}`)
  if (profile.employmentType) headerLines.push(`Тип занятости: ${profile.employmentType}`)
  if (headerLines.length > 0) sections.push(headerLines.join('\n'))

  const contacts = buildContactsText(profile)
  if (contacts) sections.push(`Контакты\n${contacts}`)
  const aboutText = toPlainText(profile.about)
  if (aboutText) sections.push(`Обо мне\n${aboutText}`)
  if (profile.skills.length > 0) sections.push(`Навыки\n${profile.skills.join(', ')}`)

  if (experiences.length > 0) {
    const total = formatMonthsRu(calcTotalExperienceMonths(experiences))
    sections.push(`Опыт работы (${total})\n\n${experiences.map(buildExperienceItemText).join('\n\n')}`)
  }

  if (portfolio.length > 0) {
    const list = portfolio
      .map((item) => {
        const categoryPart = item.category ? ` [${item.category}]` : ''
        const parts = [`- ${item.title}${categoryPart}${item.url ? ` — ${item.url}` : ''}`]
        const desc = toPlainText(item.description)
        if (desc) parts.push(`  ${desc}`)
        return parts.join('\n')
      })
      .join('\n')
    sections.push(`Портфолио\n${list}`)
  }

  if (profile.education.length > 0) {
    const lines: string[] = ['Образование']
    for (const edu of profile.education) {
      const levelPrefix = edu.level ? `[${edu.level}] ` : ''
      lines.push(
        `${levelPrefix}${edu.institution}${edu.degree ? ` — ${edu.degree}` : ''}${edu.year ? ` (${edu.year})` : ''}`,
      )
    }
    sections.push(lines.join('\n'))
  }

  if (profile.languages.length > 0) {
    const lines = profile.languages.map((lang) => (lang.level ? `${lang.language} – ${lang.level}` : lang.language))
    sections.push(`Языки\n${lines.join('\n')}`)
  }

  if (profile.additionalInfo.length > 0) {
    sections.push(`Дополнительная информация\n${profile.additionalInfo.map((info) => `${info.label}: ${info.value}`).join('\n')}`)
  }

  return sections.join('\n\n')
}

const useCopyText = () => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const timeoutRef = useRef<number | null>(null)

  const copy = async (text: string, key = 'default') => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current)
      timeoutRef.current = window.setTimeout(() => setCopiedKey(null), 1500)
    } catch {
      // ignore clipboard errors
    }
  }

  return { copiedKey, copy }
}

const CopyActionButton = ({
  text,
  label,
  size = 'sm',
  variant = 'secondary',
  className,
}: {
  text: string
  label?: string
  size?: 'xs' | 'sm' | 'default' | 'icon-xs' | 'icon-sm'
  variant?: 'secondary' | 'ghost'
  className?: string
}) => {
  const { copiedKey, copy } = useCopyText()
  const copied = copiedKey === 'btn'

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      title={copied ? 'Скопировано' : label ? label : 'Скопировать'}
      onClick={(event) => {
        event.stopPropagation()
        void copy(text, 'btn')
      }}
    >
      {copied ? (
        <Check className={cn(size === 'default' ? 'size-4' : 'size-3.5', 'text-chart-2')} />
      ) : (
        <Copy className={size === 'default' ? 'size-4' : 'size-3.5'} />
      )}
      {label ? <span>{copied ? 'Скопировано' : label}</span> : null}
    </Button>
  )
}

const CopyInlineLink = ({ text, label }: { text: string; label: string }) => {
  const { copiedKey, copy } = useCopyText()
  const copied = copiedKey === 'link'

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        void copy(text, 'link')
      }}
      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      {copied ? <Check className="size-3.5 text-chart-2" /> : <Copy className="size-3.5" />}
      <span>{copied ? 'Скопировано' : label}</span>
    </button>
  )
}

const CopyInlineChip = ({
  icon: Icon,
  label,
  copyValue,
  href,
}: {
  icon: typeof Phone
  label: string
  copyValue: string
  href?: string
}) => {
  const { copiedKey, copy } = useCopyText()
  const copied = copiedKey === 'chip'

  return (
    <div className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-md bg-secondary/75 px-2.5 text-xs text-foreground">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <button
        type="button"
        onClick={() => void copy(copyValue, 'chip')}
        title={copied ? 'Скопировано' : `Скопировать ${copyValue}`}
        className="inline-flex min-w-0 items-center gap-1.5 truncate text-left transition-colors hover:text-foreground/75"
      >
        <span className="truncate">{label}</span>
        {copied ? (
          <Check className="size-3 shrink-0 text-chart-2" />
        ) : (
          <Copy className="size-3 shrink-0 text-muted-foreground/80" />
        )}
      </button>
      {href ? (
        <a
          href={normalizeUrl(href)}
          target="_blank"
          rel="noreferrer"
          title="Открыть ссылку"
          className="inline-flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowUpRight className="size-3.5" />
        </a>
      ) : null}
    </div>
  )
}

const StackMultiSelect = ({
  value,
  options,
  onChange,
  placeholder = 'Выбрать стек',
  triggerVariant = 'inline',
}: {
  value: string[]
  options: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  triggerVariant?: 'inline' | 'button'
}) => {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const allOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of [...options, ...value]) {
      const clean = item.trim()
      if (!clean) continue
      const key = clean.toLowerCase()
      if (!map.has(key)) map.set(key, clean)
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'ru'))
  }, [options, value])

  const selectedLower = useMemo(() => new Set(value.map((v) => v.toLowerCase())), [value])

  const normalizedQuery = query.trim().toLowerCase()
  const filtered = useMemo(
    () => (normalizedQuery ? allOptions.filter((item) => item.toLowerCase().includes(normalizedQuery)) : allOptions),
    [allOptions, normalizedQuery],
  )

  const canCreate =
    query.trim().length > 0 && !allOptions.some((item) => item.toLowerCase() === query.trim().toLowerCase())

  const toggleItem = (item: string) => {
    const lower = item.toLowerCase()
    if (selectedLower.has(lower)) {
      onChange(value.filter((v) => v.toLowerCase() !== lower))
    } else {
      onChange([...value, item])
    }
  }

  const addNewItem = () => {
    const clean = query.trim()
    if (!clean) return
    if (!selectedLower.has(clean.toLowerCase())) {
      onChange([...value, clean])
    }
    setQuery('')
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (!nextOpen) setQuery('')
      }}
    >
      <PopoverTrigger asChild>
        {triggerVariant === 'button' ? (
          <button
            type="button"
            className="text-xs font-medium text-primary hover:text-primary/80"
          >
            + {placeholder}
          </button>
        ) : (
          <button
            type="button"
            className="inline-flex h-8 w-auto max-w-full items-center gap-1.5 rounded-md px-1.5 text-left text-sm transition-colors hover:bg-muted/50"
          >
            <span className={cn('truncate', value.length === 0 && 'text-muted-foreground')}>
              {value.length > 0 ? `Выбрано: ${value.length}` : placeholder}
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                if (canCreate) {
                  addNewItem()
                } else if (filtered.length === 1) {
                  toggleItem(filtered[0])
                  setQuery('')
                }
              }
            }}
            placeholder="Поиск или новый навык…"
            className="h-8 pl-8 text-xs"
            autoFocus
          />
        </div>
        <div className="max-h-52 space-y-0.5 overflow-y-auto">
          {filtered.map((item) => {
            const isSelected = selectedLower.has(item.toLowerCase())
            return (
              <button
                key={item}
                type="button"
                onClick={() => toggleItem(item)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/60',
                  isSelected && 'bg-muted/50 text-foreground',
                )}
              >
                <span className="truncate">{item}</span>
                {isSelected ? <Check className="size-3.5 shrink-0 text-foreground" /> : null}
              </button>
            )
          })}
          {filtered.length === 0 && !canCreate ? (
            <div className="px-2 py-3 text-center text-xs text-muted-foreground">Ничего не найдено</div>
          ) : null}
        </div>
        {canCreate ? (
          <div className="mt-1.5 border-t border-border pt-1.5">
            <button
              type="button"
              onClick={addNewItem}
              className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted/60"
            >
              <Plus className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">Добавить «{query.trim()}»</span>
            </button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

const CategorySelect = ({
  value,
  options,
  onChange,
  onCreateCategory,
  placeholder = 'Не указано',
}: {
  value: string
  options: string[]
  onChange: (next: string) => void
  onCreateCategory?: (name: string) => void
  placeholder?: string
}) => {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const allOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of [...options, ...(value ? [value] : [])]) {
      const clean = item.trim()
      if (!clean) continue
      const key = clean.toLowerCase()
      if (!map.has(key)) map.set(key, clean)
    }
    return Array.from(map.values())
  }, [options, value])

  const normalizedQuery = query.trim().toLowerCase()
  const filtered = useMemo(
    () => (normalizedQuery ? allOptions.filter((item) => item.toLowerCase().includes(normalizedQuery)) : allOptions),
    [allOptions, normalizedQuery],
  )

  const canCreate =
    query.trim().length > 0 && !allOptions.some((item) => item.toLowerCase() === query.trim().toLowerCase())

  const selectValue = (next: string, isNew = false) => {
    if (isNew && next) onCreateCategory?.(next)
    onChange(next)
    setOpen(false)
    setQuery('')
  }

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
          className="inline-flex h-8 w-auto max-w-full items-center gap-1.5 rounded-md px-1.5 text-left text-sm transition-colors hover:bg-muted/50"
        >
          <span className={cn('truncate', !value && 'text-muted-foreground')}>{value || placeholder}</span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                if (canCreate) {
                  selectValue(query.trim(), true)
                } else if (filtered.length === 1) {
                  selectValue(filtered[0])
                }
              }
            }}
            placeholder="Поиск или свой тип…"
            className="h-8 pl-8 text-xs"
            autoFocus
          />
        </div>
        <div className="max-h-52 space-y-0.5 overflow-y-auto">
          {value ? (
            <button
              type="button"
              onClick={() => selectValue('')}
              className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              <span>Без типа</span>
            </button>
          ) : null}
          {filtered.map((item) => {
            const isSelected = value.toLowerCase() === item.toLowerCase()
            return (
              <button
                key={item}
                type="button"
                onClick={() => selectValue(item)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/60',
                  isSelected && 'bg-muted/50 text-foreground',
                )}
              >
                <span className="truncate">{item}</span>
                {isSelected ? <Check className="size-3.5 shrink-0 text-foreground" /> : null}
              </button>
            )
          })}
          {filtered.length === 0 && !canCreate ? (
            <div className="px-2 py-3 text-center text-xs text-muted-foreground">Типов пока нет</div>
          ) : null}
        </div>
        {canCreate ? (
          <div className="mt-1.5 border-t border-border pt-1.5">
            <button
              type="button"
              onClick={() => selectValue(query.trim(), true)}
              className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted/60"
            >
              <Plus className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">Добавить «{query.trim()}»</span>
            </button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

const ImageDropzone = ({
  imageUrl,
  uploading,
  error,
  variant = 'cover',
  fallbackLabel,
  onSelectFile,
  onRemove,
}: {
  imageUrl: string | null
  uploading: boolean
  error: string | null
  variant?: 'avatar' | 'cover'
  fallbackLabel?: string
  onSelectFile: (file: File) => void
  onRemove: () => void
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [dragging, setDragging] = useState(false)

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (!dragging) setDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    const file = Array.from(event.dataTransfer.files).find((f) => f.type.startsWith('image/'))
    if (file) onSelectFile(file)
  }

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      className="hidden"
      onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) onSelectFile(file)
      }}
    />
  )

  if (variant === 'avatar') {
    return (
      <div className="space-y-1.5">
        {fileInput}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              inputRef.current?.click()
            }
          }}
          className={cn(
            'flex cursor-pointer items-center gap-4 rounded-xl border border-dashed border-border bg-muted/20 p-3 transition-colors hover:bg-muted/35',
            dragging && 'border-foreground/40 bg-muted/45',
          )}
        >
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary text-xl font-semibold text-foreground">
            {imageUrl ? (
              <img src={imageUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <span>{fallbackLabel || 'LU'}</span>
            )}
            {uploading ? (
              <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
                <LoaderCircle className="size-5 animate-spin" />
              </span>
            ) : null}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Upload className="size-3.5 shrink-0 text-muted-foreground" />
                <span>{uploading ? 'Загрузка…' : 'Нажмите или перетащите фото'}</span>
              </div>
              <div className="text-xs text-muted-foreground">PNG, JPG, WebP до 10 МБ</div>
            </div>
            {imageUrl ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={(event) => {
                    event.stopPropagation()
                    inputRef.current?.click()
                  }}
                >
                  Заменить
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={(event) => {
                    event.stopPropagation()
                    onRemove()
                  }}
                >
                  <Trash2 className="size-3" />
                  Удалить
                </Button>
              </div>
            ) : null}
          </div>
        </div>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>
    )
  }

  return (
    <div className="space-y-1.5">
      {fileInput}
      {imageUrl ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            'relative overflow-hidden rounded-xl border border-border bg-muted/25',
            dragging && 'ring-2 ring-foreground/30',
          )}
        >
          <img src={imageUrl} alt="" className="aspect-[16/10] w-full object-cover" />
          <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="xs"
              loading={uploading}
              onClick={() => inputRef.current?.click()}
            >
              Заменить
            </Button>
            <Button type="button" variant="secondary" size="xs" onClick={onRemove}>
              Убрать
            </Button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              inputRef.current?.click()
            }
          }}
          className={cn(
            'flex aspect-[16/10] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-muted/20 text-xs text-muted-foreground transition-colors hover:bg-muted/35 hover:text-foreground',
            dragging && 'border-foreground/40 bg-muted/45 text-foreground',
          )}
        >
          {uploading ? <LoaderCircle className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          <span>{uploading ? 'Загрузка…' : 'Нажмите или перетащите изображение'}</span>
          <span className="text-[11px] text-muted-foreground/80">PNG, JPG, WebP</span>
        </div>
      )}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  )
}

const RichDisplayText = ({ value, className }: { value: string; className?: string }) => {
  if (isHtmlString(value)) {
    return <RichTextContent html={value} className={cn('min-h-0!', className)} />
  }
  return <p className={cn('whitespace-pre-line', className)}>{value}</p>
}

const profileMainFormSchema = z.object({
  fullName: z.string().max(160, 'Имя слишком длинное'),
  headline: z.string().max(160, 'Заголовок слишком длинный'),
  specialization: z.string().max(240, 'Текст слишком длинный'),
  location: z.string().max(160, 'Текст слишком длинный'),
  workFormat: z.string().max(160, 'Текст слишком длинный'),
  employmentType: z.string().max(240, 'Текст слишком длинный'),
  birthDate: z.string(),
  phone: z.string().max(60, 'Номер слишком длинный'),
  contactEmail: z.string().max(160, 'Email слишком длинный'),
  about: z.string().max(30000, 'Текст слишком длинный'),
})

type ProfileMainFormValues = z.infer<typeof profileMainFormSchema>

const ProfileMainSheet = ({
  profile,
  onSave,
}: {
  profile: Profile
  onSave: (body: ProfileUpdate) => Promise<void>
}) => {
  const [avatarUrlDraft, setAvatarUrlDraft] = useState<string | null>(profile.avatarUrl)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [socialLinks, setSocialLinks] = useState<ProfileSocialLink[]>(profile.socialLinks)

  const handleUploadAvatarFile = async (file: File) => {
    setUploadError(null)
    setUploadingAvatar(true)
    try {
      const prepared = await prepareImageForUpload(file, 640)
      const res = await api.uploadImage(prepared)
      setAvatarUrlDraft(res.url)
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Не удалось загрузить фото')
    } finally {
      setUploadingAvatar(false)
    }
  }

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileMainFormValues>({
    resolver: zodResolver(profileMainFormSchema),
    defaultValues: {
      fullName: profile.fullName ?? '',
      headline: profile.headline ?? '',
      specialization: profile.specialization ?? '',
      location: profile.location ?? '',
      workFormat: profile.workFormat ?? '',
      employmentType: profile.employmentType ?? '',
      birthDate: profile.birthDate ?? '',
      phone: profile.phone ?? '',
      contactEmail: profile.contactEmail ?? '',
      about: toEditorHtml(profile.about),
    },
  })

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => {
        const cleanedLinks = socialLinks
          .map((link) => ({ id: link.id, label: link.label.trim(), url: link.url.trim() }))
          .filter((link) => link.label && link.url)

        await onSave(
          profileUpdateSchema.parse({
            fullName: values.fullName.trim() || null,
            avatarUrl: avatarUrlDraft,
            headline: values.headline.trim() || null,
            specialization: values.specialization.trim() || null,
            location: values.location.trim() || null,
            workFormat: values.workFormat.trim() || null,
            employmentType: values.employmentType.trim() || null,
            birthDate: values.birthDate.trim() || null,
            phone: values.phone.trim() || null,
            contactEmail: values.contactEmail.trim() || null,
            about: cleanEditorOutput(values.about),
            socialLinks: cleanedLinks,
          }),
        )
      })}
    >
      <ImageDropzone
        variant="avatar"
        imageUrl={avatarUrlDraft}
        uploading={uploadingAvatar}
        error={uploadError}
        fallbackLabel={deriveInitials(profile.fullName, profile.email)}
        onSelectFile={(file) => void handleUploadAvatarFile(file)}
        onRemove={() => setAvatarUrlDraft(null)}
      />

      <div>
        <input className={sheetTitleClass} placeholder="ФИО" {...register('fullName')} />
        {errors.fullName?.message ? <p className="mt-1 text-xs text-destructive">{errors.fullName.message}</p> : null}
      </div>

      <div className="space-y-0.5">
        <PropertyRow icon={Briefcase} label="Должность" error={errors.headline?.message} plain align="start">
          <Controller
            control={control}
            name="headline"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="WordPress Developer (AI)" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Calendar} label="Дата рождения" error={errors.birthDate?.message}>
          <Controller
            control={control}
            name="birthDate"
            render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} placeholder="Не указано" />}
          />
        </PropertyRow>
        <PropertyRow icon={MapPin} label="Локация" error={errors.location?.message} plain align="start">
          <Controller
            control={control}
            name="location"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="Гродно" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Globe} label="Формат работы" error={errors.workFormat?.message} plain align="start">
          <Controller
            control={control}
            name="workFormat"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="Удалённо" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Tag} label="Специализация" error={errors.specialization?.message} plain align="start">
          <Controller
            control={control}
            name="specialization"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="Программист, разработчик" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Clock3} label="Занятость" error={errors.employmentType?.message} plain align="start">
          <Controller
            control={control}
            name="employmentType"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="Полная, частичная, проектная" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Phone} label="Телефон" error={errors.phone?.message} plain align="start">
          <Controller
            control={control}
            name="phone"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="+375 33 328-33-39" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Mail} label="Email" error={errors.contactEmail?.message} plain align="start">
          <Controller
            control={control}
            name="contactEmail"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder={profile.email} />
            )}
          />
        </PropertyRow>
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Ссылки и соцсети</span>
          <button
            type="button"
            onClick={() =>
              setSocialLinks((current) => [...current, { id: crypto.randomUUID(), label: '', url: '' }])
            }
            className="text-xs font-medium text-primary hover:text-primary/80"
          >
            + Добавить
          </button>
        </div>
        {socialLinks.map((link, index) => (
          <div key={link.id} className={cn('space-y-0.5', index > 0 && 'border-t border-border/60 pt-2.5')}>
            <div className="flex items-center justify-between pb-0.5">
              <span className="text-[11px] text-muted-foreground">Ссылка {index + 1}</span>
              <button
                type="button"
                aria-label="Удалить ссылку"
                onClick={() => setSocialLinks((current) => current.filter((item) => item.id !== link.id))}
                className="text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Удалить
              </button>
            </div>
            <PropertyRow icon={Tag} label="Название" plain align="start">
              <AutoResizePropField
                value={link.label}
                placeholder="GitHub, LinkedIn…"
                onChange={(val) =>
                  setSocialLinks((current) =>
                    current.map((item) => (item.id === link.id ? { ...item, label: val } : item)),
                  )
                }
              />
            </PropertyRow>
            <PropertyRow icon={Link2} label="URL" plain align="start">
              <AutoResizePropField
                value={link.url}
                placeholder="https://…"
                onChange={(val) =>
                  setSocialLinks((current) =>
                    current.map((item) => (item.id === link.id ? { ...item, url: val } : item)),
                  )
                }
              />
            </PropertyRow>
          </div>
        ))}
      </div>

      <div className="space-y-1.5 border-t border-border pt-3">
        <div className="text-xs font-medium text-muted-foreground">Обо мне</div>
        <Controller
          control={control}
          name="about"
          render={({ field }) => (
            <RichTextEditor
              value={field.value}
              onChange={field.onChange}
              placeholder="Подробное описание опыта, специализации и подхода к работе…"
            />
          )}
        />
        {errors.about?.message ? <p className="text-xs text-destructive">{errors.about.message}</p> : null}
      </div>

      <div className={sheetFooterClass}>
        <div />
        <Button type="submit" loading={isSubmitting}>
          Сохранить
        </Button>
      </div>
    </form>
  )
}

const experienceFormSchema = z
  .object({
    company: z.string().trim().min(1, 'Введите компанию').max(160, 'Название слишком длинное'),
    location: z.string().max(120, 'Текст слишком длинный'),
    industry: z.string().max(200, 'Текст слишком длинный'),
    position: z.string().trim().min(1, 'Введите должность').max(160, 'Название слишком длинное'),
    startDate: z.string().min(7, 'Выберите дату начала'),
    endDate: z.string(),
    isCurrent: z.boolean(),
    description: z.string().max(16000, 'Описание слишком длинное'),
  })
  .superRefine((value, ctx) => {
    if (!value.isCurrent && value.endDate && isoDateToYm(value.endDate) < isoDateToYm(value.startDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'Дата окончания не может быть раньше даты начала',
      })
    }
  })

type ExperienceFormValues = z.infer<typeof experienceFormSchema>

const ExperienceSheetForm = ({
  experience,
  onSubmit,
  onDelete,
}: {
  experience: ProfileExperience | null
  onSubmit: (values: ProfileExperiencePayload) => Promise<void>
  onDelete: (() => void) | null
}) => {
  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ExperienceFormValues>({
    resolver: zodResolver(experienceFormSchema),
    defaultValues: experience
      ? {
          company: experience.company,
          location: experience.location ?? '',
          industry: experience.industry ?? '',
          position: experience.position,
          startDate: ymToIsoDate(experience.startMonth),
          endDate: ymToIsoDate(experience.endMonth),
          isCurrent: experience.isCurrent,
          description: toEditorHtml(experience.description),
        }
      : {
          company: '',
          location: '',
          industry: '',
          position: '',
          startDate: ymToIsoDate(getCurrentYearMonth()),
          endDate: '',
          isCurrent: true,
          description: '',
        },
  })

  const isCurrent = watch('isCurrent')
  const endDate = watch('endDate')

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => {
        await onSubmit(
          profileExperiencePayloadSchema.parse({
            company: values.company.trim(),
            location: values.location.trim() || null,
            industry: values.industry.trim() || null,
            position: values.position.trim(),
            startMonth: isoDateToYm(values.startDate),
            endMonth: values.isCurrent ? null : values.endDate ? isoDateToYm(values.endDate) : null,
            isCurrent: values.isCurrent,
            description: cleanEditorOutput(values.description),
            sortOrder: experience?.sortOrder,
          }),
        )
      })}
    >
      <div>
        <input className={sheetTitleClass} placeholder="Название компании" {...register('company')} />
        {errors.company?.message ? <p className="mt-1 text-xs text-destructive">{errors.company.message}</p> : null}
      </div>

      <div className="space-y-0.5">
        <PropertyRow icon={Briefcase} label="Должность" error={errors.position?.message} plain align="start">
          <Controller
            control={control}
            name="position"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="WordPress-разработчик" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={MapPin} label="Город" error={errors.location?.message} plain align="start">
          <Controller
            control={control}
            name="location"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="Тбилиси" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Building2} label="Сфера" error={errors.industry?.message} plain align="start">
          <Controller
            control={control}
            name="industry"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="ИТ, системная интеграция" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Calendar} label="Период" error={errors.startDate?.message ?? errors.endDate?.message}>
          <Controller
            control={control}
            name="startDate"
            render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} placeholder="Начало" />}
          />
          <span className="text-muted-foreground">–</span>
          {isCurrent ? (
            <span className="px-1.5 text-sm text-foreground">сейчас</span>
          ) : (
            <Controller
              control={control}
              name="endDate"
              render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} placeholder="Конец" />}
            />
          )}
        </PropertyRow>
        <PropertyRow icon={Clock3} label="Статус" plain>
          <button
            type="button"
            onClick={() => {
              const next = !isCurrent
              setValue('isCurrent', next, { shouldValidate: true })
              if (!next && !endDate) {
                setValue('endDate', ymToIsoDate(getCurrentYearMonth()), { shouldValidate: true })
              }
            }}
            className="inline-flex h-8 items-center gap-2 px-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span
              className={cn(
                'relative inline-flex h-4 w-7 items-center rounded-full transition-colors',
                isCurrent ? 'bg-primary' : 'bg-muted-foreground/30',
              )}
            >
              <span
                className={cn(
                  'inline-block size-3 rounded-full bg-background transition-transform',
                  isCurrent ? 'translate-x-3.5' : 'translate-x-0.5',
                )}
              />
            </span>
            <span>Работаю сейчас</span>
          </button>
        </PropertyRow>
      </div>

      <div className="space-y-1.5 border-t border-border pt-3">
        <div className="text-xs font-medium text-muted-foreground">Обязанности и достижения</div>
        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <RichTextEditor
              value={field.value}
              onChange={field.onChange}
              placeholder="Опишите обязанности, стек и результаты…"
            />
          )}
        />
        {errors.description?.message ? <p className="text-xs text-destructive">{errors.description.message}</p> : null}
      </div>

      <div className={sheetFooterClass}>
        <div>
          {onDelete ? (
            <Button type="button" variant="secondary" onClick={onDelete}>
              Удалить
            </Button>
          ) : null}
        </div>
        <Button type="submit" loading={isSubmitting}>
          Сохранить
        </Button>
      </div>
    </form>
  )
}

const portfolioFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Введите название').max(160, 'Название слишком длинное'),
    category: z.string().max(80, 'Название слишком длинное'),
    startDate: z.string(),
    endDate: z.string(),
    isNda: z.boolean(),
    url: z.string().max(1000, 'Ссылка слишком длинная'),
    description: z.string().max(4000, 'Описание слишком длинное'),
  })
  .superRefine((value, ctx) => {
    if (value.startDate && value.endDate && value.endDate < value.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'Дата окончания не может быть раньше даты начала',
      })
    }
  })

type PortfolioFormValues = z.infer<typeof portfolioFormSchema>

const PortfolioSheetForm = ({
  item,
  stackOptions,
  categoryOptions,
  onCreateCategory,
  onSubmit,
  onDelete,
}: {
  item: ProfilePortfolioItem | null
  stackOptions: string[]
  categoryOptions: string[]
  onCreateCategory: (name: string) => void
  onSubmit: (values: ProfilePortfolioPayload) => Promise<void>
  onDelete: (() => void) | null
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(item?.imageUrl ?? null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [tags, setTags] = useState<string[]>(item?.tags ?? [])

  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PortfolioFormValues>({
    resolver: zodResolver(portfolioFormSchema),
    defaultValues: item
      ? {
          title: item.title,
          category: item.category ?? '',
          startDate: item.startDate ?? '',
          endDate: item.endDate ?? '',
          isNda: Boolean(item.isNda),
          url: item.url ?? '',
          description: toEditorHtml(item.description),
        }
      : {
          title: '',
          category: '',
          startDate: '',
          endDate: '',
          isNda: false,
          url: '',
          description: '',
        },
  })

  const isNda = watch('isNda')

  const handleUploadFile = async (file: File) => {
    setUploadError(null)
    setUploadingImage(true)
    try {
      const prepared = await prepareImageForUpload(file, 1600)
      const res = await api.uploadImage(prepared)
      setImageUrl(res.url)
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Не удалось загрузить обложку')
    } finally {
      setUploadingImage(false)
    }
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => {
        await onSubmit(
          profilePortfolioPayloadSchema.parse({
            title: values.title.trim(),
            category: values.category.trim() || null,
            startDate: values.startDate.trim() || null,
            endDate: values.endDate.trim() || null,
            isNda: values.isNda,
            url: values.url.trim() || null,
            description: cleanEditorOutput(values.description),
            imageUrl,
            tags,
            sortOrder: item?.sortOrder,
          }),
        )
      })}
    >
      <div>
        <input className={sheetTitleClass} placeholder="Название проекта" {...register('title')} />
        {errors.title?.message ? <p className="mt-1 text-xs text-destructive">{errors.title.message}</p> : null}
      </div>

      <div className="space-y-0.5">
        <PropertyRow icon={Folder} label="Тип проекта" error={errors.category?.message} plain>
          <Controller
            control={control}
            name="category"
            render={({ field }) => (
              <CategorySelect
                value={field.value}
                options={categoryOptions}
                onChange={field.onChange}
                onCreateCategory={onCreateCategory}
                placeholder="Выбрать тип"
              />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Calendar} label="Дата" error={errors.startDate?.message ?? errors.endDate?.message}>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
            <Controller
              control={control}
              name="startDate"
              render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} placeholder="Начало" />}
            />
            <span className="text-muted-foreground">–</span>
            <Controller
              control={control}
              name="endDate"
              render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} placeholder="Конец" />}
            />
          </div>
        </PropertyRow>
        <PropertyRow icon={Lock} label="NDA" plain>
          <button
            type="button"
            onClick={() => setValue('isNda', !isNda, { shouldDirty: true })}
            className="inline-flex h-8 items-center gap-2 px-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span
              className={cn(
                'relative inline-flex h-4 w-7 items-center rounded-full transition-colors',
                isNda ? 'bg-primary' : 'bg-muted-foreground/30',
              )}
            >
              <span
                className={cn(
                  'inline-block size-3 rounded-full bg-background transition-transform',
                  isNda ? 'translate-x-3.5' : 'translate-x-0.5',
                )}
              />
            </span>
            <span>Проект под NDA</span>
          </button>
        </PropertyRow>
        <PropertyRow icon={Link2} label="Ссылка" error={errors.url?.message} plain align="start">
          <Controller
            control={control}
            name="url"
            render={({ field }) => (
              <AutoResizePropField value={field.value} onChange={field.onChange} placeholder="https://example.com" />
            )}
          />
        </PropertyRow>
        <PropertyRow icon={Tag} label="Стек" plain>
          <StackMultiSelect value={tags} options={stackOptions} onChange={setTags} placeholder="Выбрать стек" />
        </PropertyRow>
      </div>

      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex h-6 items-center gap-1 rounded-md bg-secondary px-2 text-xs text-secondary-foreground"
            >
              <span>{tag}</span>
              <button
                type="button"
                aria-label={`Удалить ${tag}`}
                onClick={() => setTags((current) => current.filter((t) => t !== tag))}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <div className="space-y-2 border-t border-border pt-3">
        <div className="text-sm font-medium text-foreground">Обложка</div>
        <ImageDropzone
          variant="cover"
          imageUrl={imageUrl}
          uploading={uploadingImage}
          error={uploadError}
          onSelectFile={(file) => void handleUploadFile(file)}
          onRemove={() => setImageUrl(null)}
        />
      </div>

      <div className="border-t border-border pt-4">
        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <RichTextEditor
              value={field.value}
              onChange={field.onChange}
              placeholder="Что было сделано на проекте…"
            />
          )}
        />
        {errors.description?.message ? <p className="mt-1 text-xs text-destructive">{errors.description.message}</p> : null}
      </div>

      <div className={sheetFooterClass}>
        <div>
          {onDelete ? (
            <Button type="button" variant="secondary" onClick={onDelete}>
              Удалить
            </Button>
          ) : null}
        </div>
        <Button type="submit" loading={isSubmitting}>
          Сохранить
        </Button>
      </div>
    </form>
  )
}

const EducationSheet = ({
  profile,
  onSave,
}: {
  profile: Profile
  onSave: (body: ProfileUpdate) => Promise<void>
}) => {
  const [education, setEducation] = useState<ProfileEducationItem[]>(
    profile.education.map((item) => ({
      ...item,
      level: item.level || profile.educationLevel || '',
    })),
  )
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(
        profileUpdateSchema.parse({
          education: education
            .map((item) => ({
              id: item.id,
              level: (item.level ?? '').trim(),
              institution: item.institution.trim(),
              degree: item.degree.trim(),
              year: item.year.trim(),
            }))
            .filter((item) => item.institution.length > 0),
        }),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void handleSave()
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">Учебные заведения</span>
        <button
          type="button"
          onClick={() =>
            setEducation((current) => [
              ...current,
              { id: crypto.randomUUID(), level: '', institution: '', degree: '', year: '' },
            ])
          }
          className="text-xs font-medium text-primary hover:text-primary/80"
        >
          + Добавить
        </button>
      </div>

      {education.length === 0 ? (
        <p className="text-xs text-muted-foreground">Нажмите «+ Добавить», чтобы указать образование.</p>
      ) : (
        <div className="space-y-4">
          {education.map((item, index) => (
            <div key={item.id} className={cn('space-y-0.5', index > 0 && 'border-t border-border pt-3')}>
              <div className="flex items-center justify-between pb-1">
                <span className="text-xs font-medium text-foreground">Образование {index + 1}</span>
                <button
                  type="button"
                  onClick={() => setEducation((current) => current.filter((row) => row.id !== item.id))}
                  className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                >
                  Удалить
                </button>
              </div>
              <PropertyRow icon={Award} label="Уровень" plain align="start">
                <AutoResizePropField
                  value={item.level ?? ''}
                  placeholder="Высшее, магистратура, курсы…"
                  onChange={(val) =>
                    setEducation((current) =>
                      current.map((row) => (row.id === item.id ? { ...row, level: val } : row)),
                    )
                  }
                />
              </PropertyRow>
              <PropertyRow icon={GraduationCap} label="Учреждение" plain align="start">
                <AutoResizePropField
                  value={item.institution}
                  placeholder="Учебное заведение"
                  onChange={(val) =>
                    setEducation((current) =>
                      current.map((row) => (row.id === item.id ? { ...row, institution: val } : row)),
                    )
                  }
                />
              </PropertyRow>
              <PropertyRow icon={BookOpen} label="Специальность" plain align="start">
                <AutoResizePropField
                  value={item.degree}
                  placeholder="Факультет, специальность"
                  onChange={(val) =>
                    setEducation((current) =>
                      current.map((row) => (row.id === item.id ? { ...row, degree: val } : row)),
                    )
                  }
                />
              </PropertyRow>
              <PropertyRow icon={Calendar} label="Год" plain align="start">
                <AutoResizePropField
                  value={item.year}
                  placeholder="2019"
                  maxLength={12}
                  onChange={(val) =>
                    setEducation((current) =>
                      current.map((row) => (row.id === item.id ? { ...row, year: val } : row)),
                    )
                  }
                />
              </PropertyRow>
            </div>
          ))}
        </div>
      )}

      <div className={sheetFooterClass}>
        <div />
        <Button type="submit" loading={saving}>
          Сохранить
        </Button>
      </div>
    </form>
  )
}

const LanguagesExtraSheet = ({
  profile,
  onSave,
}: {
  profile: Profile
  onSave: (body: ProfileUpdate) => Promise<void>
}) => {
  const [languages, setLanguages] = useState<ProfileLanguageItem[]>(profile.languages)
  const [additionalInfo, setAdditionalInfo] = useState<ProfileInfoItem[]>(profile.additionalInfo)
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(
        profileUpdateSchema.parse({
          languages: languages
            .map((item) => ({
              id: item.id,
              language: item.language.trim(),
              level: item.level.trim(),
            }))
            .filter((item) => item.language.length > 0),
          additionalInfo: additionalInfo
            .map((item) => ({
              id: item.id,
              label: item.label.trim(),
              value: item.value.trim(),
            }))
            .filter((item) => item.label.length > 0 && item.value.length > 0),
        }),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        void handleSave()
      }}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">Языки</span>
          <button
            type="button"
            onClick={() => setLanguages((current) => [...current, { id: crypto.randomUUID(), language: '', level: '' }])}
            className="text-xs font-medium text-primary hover:text-primary/80"
          >
            + Добавить
          </button>
        </div>
        {languages.map((item, index) => (
          <div key={item.id} className={cn('space-y-0.5', index > 0 && 'border-t border-border/60 pt-2.5')}>
            <div className="flex items-center justify-between pb-0.5">
              <span className="text-[11px] text-muted-foreground">Язык {index + 1}</span>
              <button
                type="button"
                onClick={() => setLanguages((current) => current.filter((row) => row.id !== item.id))}
                className="text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Удалить
              </button>
            </div>
            <PropertyRow icon={Languages} label="Язык" plain align="start">
              <AutoResizePropField
                value={item.language}
                placeholder="Английский"
                onChange={(val) =>
                  setLanguages((current) =>
                    current.map((row) => (row.id === item.id ? { ...row, language: val } : row)),
                  )
                }
              />
            </PropertyRow>
            <PropertyRow icon={Award} label="Уровень" plain align="start">
              <AutoResizePropField
                value={item.level}
                placeholder="B1 – Средний"
                onChange={(val) =>
                  setLanguages((current) =>
                    current.map((row) => (row.id === item.id ? { ...row, level: val } : row)),
                  )
                }
              />
            </PropertyRow>
          </div>
        ))}
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">Дополнительная информация</span>
          <button
            type="button"
            onClick={() =>
              setAdditionalInfo((current) => [...current, { id: crypto.randomUUID(), label: '', value: '' }])
            }
            className="text-xs font-medium text-primary hover:text-primary/80"
          >
            + Добавить
          </button>
        </div>
        {additionalInfo.map((item, index) => (
          <div key={item.id} className={cn('space-y-0.5', index > 0 && 'border-t border-border/60 pt-2.5')}>
            <div className="flex items-center justify-between pb-0.5">
              <span className="text-[11px] text-muted-foreground">Пункт {index + 1}</span>
              <button
                type="button"
                onClick={() => setAdditionalInfo((current) => current.filter((row) => row.id !== item.id))}
                className="text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Удалить
              </button>
            </div>
            <PropertyRow icon={Tag} label="Поле" plain align="start">
              <AutoResizePropField
                value={item.label}
                placeholder="Гражданство"
                onChange={(val) =>
                  setAdditionalInfo((current) =>
                    current.map((row) => (row.id === item.id ? { ...row, label: val } : row)),
                  )
                }
              />
            </PropertyRow>
            <PropertyRow icon={FileText} label="Значение" plain align="start">
              <AutoResizePropField
                value={item.value}
                placeholder="Беларусь"
                onChange={(val) =>
                  setAdditionalInfo((current) =>
                    current.map((row) => (row.id === item.id ? { ...row, value: val } : row)),
                  )
                }
              />
            </PropertyRow>
          </div>
        ))}
      </div>

      <div className={sheetFooterClass}>
        <div />
        <Button type="submit" loading={saving}>
          Сохранить
        </Button>
      </div>
    </form>
  )
}

export const ProfilePage = () => {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<ProfileTab>('cv')
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [editingCategory, setEditingCategory] = useState<string | null>(null)
  const [editingCategoryName, setEditingCategoryName] = useState('')
  const dragSkillRef = useRef<string | null>(null)
  const [dragOverSkill, setDragOverSkill] = useState<string | null>(null)
  const [editingSkill, setEditingSkill] = useState<string | null>(null)
  const [editingSkillName, setEditingSkillName] = useState('')
  const [mainSheetOpen, setMainSheetOpen] = useState(false)
  const [educationSheetOpen, setEducationSheetOpen] = useState(false)
  const [languagesSheetOpen, setLanguagesSheetOpen] = useState(false)
  const [experienceSheet, setExperienceSheet] = useState<ProfileExperience | null>(null)
  const [experienceSheetOpen, setExperienceSheetOpen] = useState(false)
  const [portfolioSheet, setPortfolioSheet] = useState<ProfilePortfolioItem | null>(null)
  const [portfolioSheetOpen, setPortfolioSheetOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'experience' | 'portfolio'; id: string } | null>(null)

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: api.getProfile,
  })

  const bundle = profileQuery.data
  const profile = bundle?.profile ?? null
  const experiences = bundle?.experiences ?? []
  const portfolio = bundle?.portfolio ?? []

  const totalExperienceMonths = useMemo(() => calcTotalExperienceMonths(experiences), [experiences])
  const fullCvText = useMemo(() => (bundle ? buildPlainTextCv(bundle) : ''), [bundle])

  const allKnownStack = useMemo(() => {
    const map = new Map<string, string>()
    const add = (value: string) => {
      const clean = value.trim()
      if (!clean) return
      const key = clean.toLowerCase()
      if (!map.has(key)) map.set(key, clean)
    }
    for (const s of profile?.skills ?? []) add(s)
    for (const p of portfolio) {
      for (const t of p.tags) add(t)
    }
    return Array.from(map.values())
  }, [profile?.skills, portfolio])

  const allKnownCategories = useMemo(() => {
    const base =
      profile && Array.isArray(profile.portfolioCategories) && profile.portfolioCategories.length > 0
        ? profile.portfolioCategories
        : profile && Array.isArray(profile.portfolioCategories)
          ? profile.portfolioCategories
          : DEFAULT_PORTFOLIO_CATEGORIES
    const map = new Map<string, string>()
    for (const c of base) {
      const clean = c.trim()
      if (!clean) continue
      const key = clean.toLowerCase()
      if (!map.has(key)) map.set(key, clean)
    }
    return Array.from(map.values())
  }, [profile])

  const filteredPortfolio = useMemo(() => {
    if (!categoryFilter) return portfolio
    const target = categoryFilter.toLowerCase()
    return portfolio.filter((item) => (item.category ?? '').trim().toLowerCase() === target)
  }, [portfolio, categoryFilter])

  const updateProfile = useMutation({
    mutationFn: api.updateProfile,
    onMutate: async (values) => {
      await queryClient.cancelQueries({ queryKey: ['profile'] })
      const snapshot = queryClient.getQueryData<ProfileBundle>(['profile'])
      queryClient.setQueryData<ProfileBundle>(['profile'], (old) =>
        old ? { ...old, profile: { ...old.profile, ...values } } : old,
      )
      return { snapshot }
    },
    onError: (_err, _vars, context) => {
      if (context?.snapshot) queryClient.setQueryData(['profile'], context.snapshot)
    },
    onSuccess: ({ profile: updated }) => {
      queryClient.setQueryData<ProfileBundle>(['profile'], (old) => (old ? { ...old, profile: updated } : old))
    },
  })

  const createExperience = useMutation({
    mutationFn: api.createProfileExperience,
    onSuccess: () => {
      setExperienceSheetOpen(false)
      setExperienceSheet(null)
      void queryClient.invalidateQueries({ queryKey: ['profile'] })
    },
  })

  const updateExperience = useMutation({
    mutationFn: ({ id, values }: { id: string; values: ProfileExperiencePayload }) =>
      api.updateProfileExperience(id, values),
    onSuccess: () => {
      setExperienceSheetOpen(false)
      setExperienceSheet(null)
      void queryClient.invalidateQueries({ queryKey: ['profile'] })
    },
  })

  const deleteExperience = useMutation({
    mutationFn: api.deleteProfileExperience,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['profile'] })
      const snapshot = queryClient.getQueryData<ProfileBundle>(['profile'])
      queryClient.setQueryData<ProfileBundle>(['profile'], (old) =>
        old ? { ...old, experiences: old.experiences.filter((item) => item.id !== id) } : old,
      )
      setExperienceSheetOpen(false)
      setExperienceSheet(null)
      return { snapshot }
    },
    onError: (_err, _id, context) => {
      if (context?.snapshot) queryClient.setQueryData(['profile'], context.snapshot)
    },
  })

  const createPortfolio = useMutation({
    mutationFn: api.createProfilePortfolioItem,
    onSuccess: () => {
      setPortfolioSheetOpen(false)
      setPortfolioSheet(null)
      void queryClient.invalidateQueries({ queryKey: ['profile'] })
    },
  })

  const updatePortfolio = useMutation({
    mutationFn: ({ id, values }: { id: string; values: ProfilePortfolioPayload }) =>
      api.updateProfilePortfolioItem(id, values),
    onSuccess: () => {
      setPortfolioSheetOpen(false)
      setPortfolioSheet(null)
      void queryClient.invalidateQueries({ queryKey: ['profile'] })
    },
  })

  const deletePortfolio = useMutation({
    mutationFn: api.deleteProfilePortfolioItem,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['profile'] })
      const snapshot = queryClient.getQueryData<ProfileBundle>(['profile'])
      queryClient.setQueryData<ProfileBundle>(['profile'], (old) =>
        old ? { ...old, portfolio: old.portfolio.filter((item) => item.id !== id) } : old,
      )
      setPortfolioSheetOpen(false)
      setPortfolioSheet(null)
      return { snapshot }
    },
    onError: (_err, _id, context) => {
      if (context?.snapshot) queryClient.setQueryData(['profile'], context.snapshot)
    },
  })

  const handleRemoveSkill = (skill: string) => {
    if (!profile) return
    updateProfile.mutate({ skills: profile.skills.filter((s) => s !== skill) })
  }

  const handleReorderSkills = (fromSkill: string, toSkill: string) => {
    if (!profile || fromSkill === toSkill) return
    const fromIdx = profile.skills.indexOf(fromSkill)
    const toIdx = profile.skills.indexOf(toSkill)
    if (fromIdx === -1 || toIdx === -1) return
    const next = [...profile.skills]
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    updateProfile.mutate({ skills: next })
  }

  const handleRenameSkill = (oldSkill: string, rawNext: string) => {
    setEditingSkill(null)
    if (!profile) return
    const nextSkill = rawNext.trim()
    if (!nextSkill || nextSkill === oldSkill) return
    const duplicate = profile.skills.some(
      (s) => s.toLowerCase() === nextSkill.toLowerCase() && s.toLowerCase() !== oldSkill.toLowerCase(),
    )
    if (duplicate) return
    updateProfile.mutate({
      skills: profile.skills.map((s) => (s === oldSkill ? nextSkill : s)),
    })
  }

  const handleAddCategory = (rawName: string) => {
    if (!profile) return
    const clean = rawName.trim()
    if (!clean) return
    if (allKnownCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) return
    updateProfile.mutate({ portfolioCategories: [...allKnownCategories, clean] })
  }

  const handleDeleteCategory = (name: string) => {
    if (!profile) return
    const next = allKnownCategories.filter((c) => c.toLowerCase() !== name.toLowerCase())
    if (categoryFilter && categoryFilter.toLowerCase() === name.toLowerCase()) {
      setCategoryFilter(null)
    }
    updateProfile.mutate({ portfolioCategories: next })
  }

  const handleRenameCategory = async (oldName: string, rawNextName: string) => {
    setEditingCategory(null)
    if (!profile) return
    const nextName = rawNextName.trim()
    if (!nextName || nextName === oldName) return
    const duplicate = allKnownCategories.some(
      (c) => c.toLowerCase() === nextName.toLowerCase() && c.toLowerCase() !== oldName.toLowerCase(),
    )
    if (duplicate) return

    const nextList = allKnownCategories.map((c) => (c.toLowerCase() === oldName.toLowerCase() ? nextName : c))
    if (categoryFilter && categoryFilter.toLowerCase() === oldName.toLowerCase()) {
      setCategoryFilter(nextName)
    }
    updateProfile.mutate({ portfolioCategories: nextList })

    const affected = portfolio.filter((item) => (item.category ?? '').trim().toLowerCase() === oldName.toLowerCase())
    if (affected.length > 0) {
      await Promise.all(
        affected.map((item) => api.updateProfilePortfolioItem(item.id, { category: nextName })),
      )
      void queryClient.invalidateQueries({ queryKey: ['profile'] })
    }
  }

  const initials = deriveInitials(profile?.fullName, profile?.email)
  const birthLabel = formatBirthAndAge(profile?.birthDate)
  const contactEmail = profile?.contactEmail || profile?.email || ''
  const primaryMeta = [birthLabel, profile?.location, profile?.workFormat].filter(Boolean) as string[]

  return (
    <div className="min-h-full bg-background">
      <PageHeader
        title="Профиль"
        tabs={
          <Tabs value={tab} onValueChange={(value) => setTab(value as ProfileTab)}>
            <TabsList>
              <TabsTrigger value="cv">Резюме</TabsTrigger>
              <TabsTrigger value="portfolio">
                Портфолио{portfolio.length > 0 ? ` · ${portfolio.length}` : ''}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        }
        actions={
          profile ? (
            <div className="flex items-center gap-2">
              <CopyActionButton text={fullCvText} label="Копировать резюме" variant="secondary" size="default" />
              <Button onClick={() => setMainSheetOpen(true)}>
                <Pencil className="size-4" />
                Редактировать
              </Button>
            </div>
          ) : null
        }
      />

      <div className="space-y-3 p-3 sm:p-5">
        {profileQuery.isLoading || !profile ? (
          <ProfilePageSkeleton />
        ) : (
          <>
            {/* Hero Profile Card */}
            <div className="rounded-xl border bg-card p-5 sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
                  <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary text-2xl font-semibold text-foreground sm:h-40 sm:w-40">
                    {profile.avatarUrl ? (
                      <img src={profile.avatarUrl} alt={profile.fullName ?? 'Фото профиля'} className="h-full w-full object-cover" />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                      {profile.fullName || 'Заполните имя'}
                    </h2>
                    {profile.headline ? (
                      <div className="text-sm font-medium text-foreground/85">{profile.headline}</div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setMainSheetOpen(true)}
                        className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                      >
                        + Добавить должность и описание
                      </button>
                    )}
                    {primaryMeta.length > 0 ? (
                      <div className="text-xs leading-5 text-muted-foreground">{primaryMeta.join(' · ')}</div>
                    ) : null}
                    {profile.employmentType ? (
                      <div className="text-xs leading-5 text-muted-foreground">{profile.employmentType}</div>
                    ) : null}
                  </div>
                </div>

                {/* Metrics */}
                <div className="grid w-full shrink-0 grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-muted/20 lg:w-auto lg:min-w-[372px]">
                  <button
                    type="button"
                    onClick={() => setTab('cv')}
                    className="group flex flex-col justify-between gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-muted/60"
                  >
                    <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Briefcase className="size-3.5 shrink-0" />
                        <span>Опыт</span>
                      </span>
                      <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-70" />
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl leading-none font-semibold tracking-tight tabular-nums text-foreground">
                        {totalExperienceMonths >= 12 ? Math.floor(totalExperienceMonths / 12) : totalExperienceMonths}
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">
                        {totalExperienceMonths >= 12
                          ? formatMonthsRu(totalExperienceMonths).replace(/^\d+\s*/, '')
                          : 'мес'}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('portfolio')}
                    className="group flex flex-col justify-between gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-muted/60"
                  >
                    <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Folder className="size-3.5 shrink-0" />
                        <span>Портфолио</span>
                      </span>
                      <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-70" />
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl leading-none font-semibold tracking-tight tabular-nums text-foreground">
                        {portfolio.length}
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">
                        {portfolio.length === 1
                          ? 'проект'
                          : portfolio.length >= 2 && portfolio.length <= 4
                            ? 'проекта'
                            : 'проектов'}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('cv')}
                    className="group flex flex-col justify-between gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-muted/60"
                  >
                    <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Tag className="size-3.5 shrink-0" />
                        <span>Навыки</span>
                      </span>
                      <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-70" />
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl leading-none font-semibold tracking-tight tabular-nums text-foreground">
                        {profile.skills.length}
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">в стеке</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Contacts & links */}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                {profile.phone ? (
                  <CopyInlineChip icon={Phone} label={profile.phone} copyValue={profile.phone} />
                ) : null}
                {contactEmail ? (
                  <CopyInlineChip icon={Mail} label={contactEmail} copyValue={contactEmail} />
                ) : null}
                {profile.socialLinks.map((link) => (
                  <CopyInlineChip
                    key={link.id}
                    icon={Link2}
                    label={link.label}
                    copyValue={link.url}
                    href={link.url}
                  />
                ))}
                {profile.phone || contactEmail || profile.socialLinks.length > 0 ? (
                  <div className="ml-auto flex h-7 items-center">
                    <CopyInlineLink text={buildContactsText(profile)} label="Копировать контакты" />
                  </div>
                ) : null}
              </div>
            </div>

            {tab === 'cv' ? (
              <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1.75fr)_minmax(300px,1fr)]">
                <SectionGroup
                  title={
                    <span className="inline-flex items-center gap-2">
                      <span>Опыт работы</span>
                      {totalExperienceMonths > 0 ? (
                        <Badge variant="secondary">{formatMonthsRu(totalExperienceMonths)}</Badge>
                      ) : null}
                    </span>
                  }
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setExperienceSheet(null)
                        setExperienceSheetOpen(true)
                      }}
                      className="text-xs font-medium text-primary hover:text-primary/80"
                    >
                      + Добавить место
                    </button>
                  }
                >
                  {experiences.length === 0 ? (
                    <div className="p-4 text-[13px] text-muted-foreground sm:p-6">
                      Опыт работы пока не заполнен. Добавьте компании и периоды — общий стаж посчитается автоматически.
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {experiences.map((exp) => (
                        <div key={exp.id} className="group flex flex-col gap-3 p-4 sm:flex-row sm:gap-5 sm:p-6">
                          <div className="shrink-0 space-y-1 sm:w-40">
                            <div className="text-xs font-medium tabular-nums text-foreground">
                              {formatExperiencePeriod(exp)}
                            </div>
                            <div className="text-xs tabular-nums text-muted-foreground">
                              {formatMonthsRu(calcJobMonths(exp))}
                            </div>
                          </div>
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Building2 className="size-4 shrink-0 text-muted-foreground" />
                                  <span className="text-base font-semibold leading-snug">{exp.company}</span>
                                  {exp.location ? (
                                    <span className="text-xs text-muted-foreground">· {exp.location}</span>
                                  ) : null}
                                </div>
                                {exp.industry ? (
                                  <div className="text-xs leading-5 text-muted-foreground">{exp.industry}</div>
                                ) : null}
                              </div>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  title="Редактировать"
                                  onClick={() => {
                                    setExperienceSheet(exp)
                                    setExperienceSheetOpen(true)
                                  }}
                                  className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                >
                                  <Pencil className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Удалить"
                                  onClick={() => setPendingDelete({ kind: 'experience', id: exp.id })}
                                  className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 text-sm font-medium text-foreground/90">
                              <Briefcase className="size-3.5 shrink-0 text-muted-foreground" />
                              <span>{exp.position}</span>
                            </div>

                            {exp.description ? (
                              <RichDisplayText
                                value={exp.description}
                                className="text-sm leading-6 text-muted-foreground"
                              />
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionGroup>

                <div className="space-y-3 lg:sticky lg:top-[76px]">
                  <SectionGroup
                    title="Обо мне"
                    action={
                      <button
                        type="button"
                        onClick={() => setMainSheetOpen(true)}
                        className="text-xs font-medium text-primary hover:text-primary/80"
                      >
                        Редактировать
                      </button>
                    }
                  >
                    <div className="p-4 sm:p-5">
                      {profile.about ? (
                        <RichDisplayText value={profile.about} className="text-sm leading-6 text-foreground/90" />
                      ) : (
                        <p className="text-[13px] text-muted-foreground">
                          Расскажите о себе, специализации и подходе к работе.
                        </p>
                      )}
                    </div>
                  </SectionGroup>

                  <SectionGroup
                    title="Навыки и стек"
                    action={
                      <StackMultiSelect
                        value={profile.skills}
                        options={allKnownStack}
                        onChange={(nextSkills) => updateProfile.mutate({ skills: nextSkills })}
                        placeholder="Выбрать или добавить"
                        triggerVariant="button"
                      />
                    }
                  >
                    <div className="p-4 sm:p-5">
                      {profile.skills.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {profile.skills.map((skill) =>
                            editingSkill === skill ? (
                              <input
                                key={skill}
                                autoFocus
                                value={editingSkillName}
                                className="h-7 w-32 rounded-md border border-input bg-background px-2.5 text-xs outline-none"
                                onChange={(event) => setEditingSkillName(event.target.value)}
                                onBlur={() => handleRenameSkill(skill, editingSkillName)}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault()
                                    handleRenameSkill(skill, editingSkillName)
                                  }
                                  if (event.key === 'Escape') {
                                    setEditingSkill(null)
                                  }
                                }}
                              />
                            ) : (
                              <span
                                key={skill}
                                draggable
                                onDragStart={(event) => {
                                  dragSkillRef.current = skill
                                  event.dataTransfer.effectAllowed = 'move'
                                  event.dataTransfer.setData('text/plain', skill)
                                }}
                                onDragOver={(event) => {
                                  if (!dragSkillRef.current || dragSkillRef.current === skill) return
                                  event.preventDefault()
                                  if (dragOverSkill !== skill) setDragOverSkill(skill)
                                }}
                                onDragLeave={() => {
                                  setDragOverSkill((current) => (current === skill ? null : current))
                                }}
                                onDrop={(event) => {
                                  event.preventDefault()
                                  const fromSkill = dragSkillRef.current
                                  dragSkillRef.current = null
                                  setDragOverSkill(null)
                                  if (fromSkill && fromSkill !== skill) {
                                    handleReorderSkills(fromSkill, skill)
                                  }
                                }}
                                onDragEnd={() => {
                                  dragSkillRef.current = null
                                  setDragOverSkill(null)
                                }}
                                className={cn(
                                  'inline-flex h-7 cursor-grab items-center gap-1.5 rounded-md bg-secondary px-2.5 text-xs text-secondary-foreground select-none active:cursor-grabbing',
                                  dragOverSkill === skill && 'ring-2 ring-foreground/25',
                                )}
                              >
                                <span>{skill}</span>
                                <span className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    title={`Переименовать ${skill}`}
                                    onClick={() => {
                                      setEditingSkill(skill)
                                      setEditingSkillName(skill)
                                    }}
                                    className="text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    <Pencil className="size-3" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Удалить ${skill}`}
                                    onClick={() => handleRemoveSkill(skill)}
                                    className="text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    <X className="size-3" />
                                  </button>
                                </span>
                              </span>
                            ),
                          )}
                        </div>
                      ) : (
                        <p className="text-[13px] text-muted-foreground">
                          Навыки пока не добавлены. Нажмите «Выбрать или добавить», чтобы сформировать стек.
                        </p>
                      )}
                    </div>
                  </SectionGroup>

                  <SectionGroup
                    title="Образование"
                    action={
                      <button
                        type="button"
                        onClick={() => setEducationSheetOpen(true)}
                        className="text-xs font-medium text-primary hover:text-primary/80"
                      >
                        Редактировать
                      </button>
                    }
                  >
                    <div className="p-4 sm:p-5">
                      {profile.education.length === 0 ? (
                        <p className="text-[13px] text-muted-foreground">Образование пока не указано.</p>
                      ) : (
                        <div className="divide-y divide-border">
                          {profile.education.map((edu) => {
                            const levelLabel = edu.level || profile.educationLevel || ''
                            return (
                              <div key={edu.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-medium">{edu.institution}</span>
                                  {levelLabel ? <Badge variant="secondary">{levelLabel}</Badge> : null}
                                </div>
                                <div className="text-xs leading-5 text-muted-foreground">
                                  {edu.degree}
                                  {edu.year ? `${edu.degree ? ' · ' : ''}${edu.year}` : ''}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  </SectionGroup>

                  <SectionGroup
                    title="Языки и доп. информация"
                    action={
                      <button
                        type="button"
                        onClick={() => setLanguagesSheetOpen(true)}
                        className="text-xs font-medium text-primary hover:text-primary/80"
                      >
                        Редактировать
                      </button>
                    }
                  >
                    <div className="space-y-4 p-4 sm:p-5">
                      {profile.languages.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {profile.languages.map((lang) => (
                            <span
                              key={lang.id}
                              className="inline-flex h-7 items-center rounded-md bg-secondary px-2.5 text-xs text-secondary-foreground"
                            >
                              {lang.language}
                              {lang.level ? ` – ${lang.level}` : ''}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {profile.additionalInfo.length > 0 ? (
                        <div className="space-y-2">
                          {profile.additionalInfo.map((info) => (
                            <div key={info.id} className="flex items-baseline justify-between gap-4 text-xs">
                              <span className="text-muted-foreground">{info.label}</span>
                              <span className="text-right font-medium text-foreground">{info.value}</span>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {profile.languages.length === 0 && profile.additionalInfo.length === 0 ? (
                        <p className="text-[13px] text-muted-foreground">
                          Добавьте языки, гражданство, разрешение на работу и другие детали.
                        </p>
                      ) : null}
                    </div>
                  </SectionGroup>
                </div>
              </div>
            ) : (
              <SectionGroup
                title="Портфолио"
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setPortfolioSheet(null)
                      setPortfolioSheetOpen(true)
                    }}
                    className="text-xs font-medium text-primary hover:text-primary/80"
                  >
                    + Добавить работу
                  </button>
                }
              >
                <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-4 py-3 sm:px-6">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter(null)}
                    className={cn(
                      'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs leading-none transition-colors',
                      categoryFilter === null
                        ? 'bg-foreground text-background'
                        : 'bg-muted text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span>Все</span>
                    <span className="opacity-70">{portfolio.length}</span>
                  </button>
                  {allKnownCategories.map((cat) => {
                    const active = categoryFilter?.toLowerCase() === cat.toLowerCase()
                    const count = portfolio.filter(
                      (p) => (p.category ?? '').trim().toLowerCase() === cat.toLowerCase(),
                    ).length

                    if (editingCategory === cat) {
                      return (
                        <input
                          key={cat}
                          autoFocus
                          value={editingCategoryName}
                          className="h-6 w-32 rounded-full border border-input bg-background px-2.5 text-xs leading-none outline-none"
                          onChange={(event) => setEditingCategoryName(event.target.value)}
                          onBlur={() => void handleRenameCategory(cat, editingCategoryName)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              void handleRenameCategory(cat, editingCategoryName)
                            }
                            if (event.key === 'Escape') {
                              setEditingCategory(null)
                            }
                          }}
                        />
                      )
                    }

                    return (
                      <span
                        key={cat}
                        className={cn(
                          'inline-flex h-6 items-center rounded-full px-2.5 text-xs leading-none transition-colors',
                          active
                            ? 'bg-foreground text-background'
                            : 'bg-muted text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setCategoryFilter(active ? null : cat)}
                          className="inline-flex items-center gap-1.5"
                        >
                          <span>{cat}</span>
                          {count > 0 ? <span className="opacity-70">{count}</span> : null}
                        </button>
                        <span className="ml-2 flex items-center gap-0.5">
                          <button
                            type="button"
                            title="Переименовать"
                            onClick={() => {
                              setEditingCategory(cat)
                              setEditingCategoryName(cat)
                            }}
                            className={cn(
                              'flex size-3.5 items-center justify-center rounded',
                              active ? 'hover:bg-background/20' : 'hover:bg-background/60 hover:text-foreground',
                            )}
                          >
                            <Pencil className="size-3" />
                          </button>
                          <button
                            type="button"
                            title={`Удалить тип «${cat}»`}
                            onClick={() => handleDeleteCategory(cat)}
                            className={cn(
                              'flex size-3.5 items-center justify-center rounded',
                              active ? 'hover:bg-background/20' : 'hover:bg-background/60 hover:text-foreground',
                            )}
                          >
                            <X className="size-3" />
                          </button>
                        </span>
                      </span>
                    )
                  })}
                  <input
                    value={newCategoryName}
                    placeholder="Новый тип…"
                    className="h-6 min-w-24 bg-transparent px-1 text-xs leading-none outline-none placeholder:text-muted-foreground/70"
                    onChange={(event) => setNewCategoryName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && newCategoryName.trim()) {
                        event.preventDefault()
                        handleAddCategory(newCategoryName)
                        setNewCategoryName('')
                      }
                    }}
                  />
                </div>

                {portfolio.length === 0 ? (
                  <div className="px-4 py-4 text-[13px] text-muted-foreground sm:px-6">
                    Работ в портфолио пока нет. Добавьте кейсы со ссылками, обложками и стеком.
                  </div>
                ) : filteredPortfolio.length === 0 ? (
                  <div className="px-4 py-4 text-[13px] text-muted-foreground sm:px-6">
                    В категории «{categoryFilter}» пока нет работ.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
                    {filteredPortfolio.map((item) => (
                      <div
                        key={item.id}
                        className="group flex flex-col gap-2.5 rounded-xl border border-border bg-background/50 p-3 transition-colors hover:bg-muted/20"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPortfolioSheet(item)
                            setPortfolioSheetOpen(true)
                          }}
                          className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-muted text-left"
                        >
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4 text-center text-muted-foreground">
                              <Globe className="size-5 opacity-60" />
                              <span className="truncate text-xs font-medium">
                                {extractHostLabel(item.url) || item.title}
                              </span>
                            </div>
                          )}
                          {item.isNda ? (
                            <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-background/90 px-2 py-0.5 text-[11px] font-medium text-foreground backdrop-blur-xs">
                              <Lock className="size-3" />
                              NDA
                            </span>
                          ) : null}
                        </button>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPortfolioSheet(item)
                                setPortfolioSheetOpen(true)
                              }}
                              className="min-w-0 truncate text-left text-sm font-medium transition-colors hover:text-foreground/75"
                            >
                              {item.title}
                            </button>
                            {item.category ? (
                              <Badge variant="secondary" className="shrink-0">
                                {item.category}
                              </Badge>
                            ) : null}
                            {item.isNda ? (
                              <Badge variant="secondary" className="shrink-0 gap-1">
                                <Lock className="size-2.5" />
                                NDA
                              </Badge>
                            ) : null}
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            {item.url ? (
                              <a
                                href={normalizeUrl(item.url)}
                                target="_blank"
                                rel="noreferrer"
                                title="Открыть сайт"
                                className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                              >
                                <ArrowUpRight className="size-3.5" />
                              </a>
                            ) : null}
                            <button
                              type="button"
                              title="Редактировать"
                              onClick={() => {
                                setPortfolioSheet(item)
                                setPortfolioSheetOpen(true)
                              }}
                              className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                          </div>
                        </div>

                        {formatPortfolioPeriod(item.startDate, item.endDate) ? (
                          <div className="text-[11px] tabular-nums text-muted-foreground">
                            {formatPortfolioPeriod(item.startDate, item.endDate)}
                          </div>
                        ) : null}

                        {item.description ? (
                          <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">
                            {toPlainText(item.description)}
                          </p>
                        ) : null}

                        {item.tags.length > 0 ? (
                          <div className="mt-auto flex flex-wrap gap-1 pt-0.5">
                            {item.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-secondary-foreground"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </SectionGroup>
            )}
          </>
        )}
      </div>

      {/* Main profile edit sheet */}
      <Sheet open={mainSheetOpen} onOpenChange={setMainSheetOpen}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Редактировать профиль</SheetTitle>
          </SheetHeader>
          <div className="px-4">
            {profile ? (
              <ProfileMainSheet
                key={mainSheetOpen ? profile.updatedAt : 'closed'}
                profile={profile}
                onSave={async (body) => {
                  await updateProfile.mutateAsync(body)
                  setMainSheetOpen(false)
                }}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {/* Experience sheet */}
      <Sheet
        open={experienceSheetOpen}
        onOpenChange={(open) => {
          if (!open) {
            setExperienceSheetOpen(false)
            setExperienceSheet(null)
          }
        }}
      >
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{experienceSheet ? 'Редактировать опыт' : 'Новое место работы'}</SheetTitle>
          </SheetHeader>
          <div className="px-4">
            <ExperienceSheetForm
              key={experienceSheet?.id ?? 'new-experience'}
              experience={experienceSheet}
              onSubmit={async (values) => {
                if (experienceSheet) {
                  await updateExperience.mutateAsync({ id: experienceSheet.id, values })
                } else {
                  await createExperience.mutateAsync(values)
                }
              }}
              onDelete={
                experienceSheet ? () => setPendingDelete({ kind: 'experience', id: experienceSheet.id }) : null
              }
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* Portfolio sheet */}
      <Sheet
        open={portfolioSheetOpen}
        onOpenChange={(open) => {
          if (!open) {
            setPortfolioSheetOpen(false)
            setPortfolioSheet(null)
          }
        }}
      >
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{portfolioSheet ? 'Редактировать работу' : 'Новая работа'}</SheetTitle>
          </SheetHeader>
          <div className="px-4">
            <PortfolioSheetForm
              key={portfolioSheet?.id ?? 'new-portfolio'}
              item={portfolioSheet}
              stackOptions={allKnownStack}
              categoryOptions={allKnownCategories}
              onCreateCategory={handleAddCategory}
              onSubmit={async (values) => {
                if (portfolioSheet) {
                  await updatePortfolio.mutateAsync({ id: portfolioSheet.id, values })
                } else {
                  await createPortfolio.mutateAsync(values)
                }
              }}
              onDelete={
                portfolioSheet ? () => setPendingDelete({ kind: 'portfolio', id: portfolioSheet.id }) : null
              }
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* Education sheet */}
      <Sheet open={educationSheetOpen} onOpenChange={setEducationSheetOpen}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Образование</SheetTitle>
          </SheetHeader>
          <div className="px-4">
            {profile ? (
              <EducationSheet
                key={educationSheetOpen ? profile.updatedAt : 'closed'}
                profile={profile}
                onSave={async (body) => {
                  await updateProfile.mutateAsync(body)
                  setEducationSheetOpen(false)
                }}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {/* Languages & extra info sheet */}
      <Sheet open={languagesSheetOpen} onOpenChange={setLanguagesSheetOpen}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Языки и доп. информация</SheetTitle>
          </SheetHeader>
          <div className="px-4">
            {profile ? (
              <LanguagesExtraSheet
                key={languagesSheetOpen ? profile.updatedAt : 'closed'}
                profile={profile}
                onSave={async (body) => {
                  await updateProfile.mutateAsync(body)
                  setLanguagesSheetOpen(false)
                }}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        title={pendingDelete?.kind === 'portfolio' ? 'Удалить работу?' : 'Удалить место работы?'}
        description="Это действие нельзя отменить."
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        onConfirm={() => {
          if (!pendingDelete) return
          if (pendingDelete.kind === 'portfolio') {
            void deletePortfolio.mutateAsync(pendingDelete.id)
          } else {
            void deleteExperience.mutateAsync(pendingDelete.id)
          }
        }}
      />
    </div>
  )
}
