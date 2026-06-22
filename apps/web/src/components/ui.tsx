import type { ReactNode } from 'react'
import { LoaderCircle, Plus, X } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import type { Project } from '@laiza/shared'
import { cn } from '../lib/utils'

const navigation = [
  { to: '/tasks', label: 'Мои задачи' },
  { to: '/tasks/all', label: 'Все задачи' },
  { to: '/projects', label: 'Все проекты' },
  { to: '/schedule', label: 'Расписание' },
  { to: '/goals', label: 'Цели' },
  { to: '/archive', label: 'Архивные' },
]

export const AppShell = ({
  children,
  projects,
  projectSearch,
  onProjectSearchChange,
  onOpenProject,
  onSignOut,
  email,
}: {
  children: ReactNode
  projects: Project[]
  projectSearch: string
  onProjectSearchChange: (value: string) => void
  onOpenProject: (projectId: string) => void
  onSignOut: () => void
  email: string
}) => {
  const location = useLocation()

  return (
    <div className="flex min-h-screen w-full bg-[var(--surface)] text-[var(--text-primary)]">
      <aside className="flex w-[220px] shrink-0 flex-col border-r border-[var(--line)] bg-white px-3 py-3">
          <div className="mb-3 flex items-center gap-2 px-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--text-primary)] text-xs font-semibold text-white">
              LA
            </div>
            <div className="text-sm font-semibold">Laiza</div>
          </div>
          <input
            value={projectSearch}
            onChange={(event) => onProjectSearchChange(event.target.value)}
            placeholder="Проект..."
            className="mb-3 h-8 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-[13px] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--line-strong)]"
          />
          <nav className="space-y-1">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex h-8 items-center rounded-lg px-3 text-[13px] text-[var(--text-secondary)] transition',
                    isActive && 'bg-[var(--surface)] font-medium text-[var(--text-primary)]',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between px-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              <span>Проекты</span>
              <button
                type="button"
                onClick={() => {
                  if (!location.pathname.startsWith('/projects')) {
                    window.location.assign('/projects')
                  }
                }}
                className="flex h-5 w-5 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface)]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-0.5">
              {projects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onOpenProject(project.id)}
                  className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] text-[var(--text-secondary)] hover:bg-[var(--surface)]"
                >
                  <span className="h-2.5 w-2.5 rounded-[4px]" style={{ backgroundColor: project.color }} />
                  <span className="truncate">{project.name}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-auto rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
            <div className="truncate text-[12px] font-medium">{email}</div>
            <button
              type="button"
              onClick={onSignOut}
              className="mt-2 h-8 w-full rounded-lg border border-[var(--line)] bg-white text-[13px] text-[var(--text-primary)] transition hover:bg-[var(--surface)]"
            >
              Выйти
            </button>
          </div>
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  )
}

export const PageHeader = ({
  title,
  actions,
  tabs,
}: {
  title: string
  actions?: ReactNode
  tabs?: ReactNode
}) => (
  <div className="border-b border-[var(--line)] bg-white px-8 py-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-2">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em]">{title}</h1>
        {tabs}
      </div>
      {actions}
    </div>
  </div>
)

export const Tabs = ({
  items,
  active,
  onChange,
}: {
  items: { value: string; label: string }[]
  active: string
  onChange: (value: string) => void
}) => (
  <div className="inline-flex rounded-full border border-[var(--line)] bg-[var(--surface)] p-1">
    {items.map((item) => (
      <button
        key={item.value}
        type="button"
        onClick={() => onChange(item.value)}
        className={cn(
          'rounded-full px-3 py-1.5 text-[12px] font-medium transition',
          active === item.value ? 'bg-white text-[var(--accent)] shadow-[var(--shadow-soft)]' : 'text-[var(--text-secondary)]',
        )}
      >
        {item.label}
      </button>
    ))}
  </div>
)

export const Button = ({
  children,
  variant = 'primary',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
}) => (
  <button
    className={cn(
      'inline-flex h-9 items-center justify-center rounded-lg px-3 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
      variant === 'primary' && 'bg-[var(--accent)] text-white hover:bg-[var(--accent-strong)]',
      variant === 'secondary' && 'border border-[var(--line)] bg-white text-[var(--text-primary)] hover:bg-[var(--surface)]',
      variant === 'ghost' && 'text-[var(--text-secondary)] hover:bg-[var(--surface)]',
      variant === 'danger' && 'bg-[#ef4444] text-white hover:bg-[#dc2626]',
      className,
    )}
    {...props}
  >
    {children}
  </button>
)

export const Panel = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('rounded-2xl border border-[var(--line)] bg-white', className)}>{children}</div>
)

export const SectionTitle = ({ children }: { children: ReactNode }) => (
  <div className="border-b border-[var(--line)] px-5 py-3 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
    {children}
  </div>
)

export const TableHeader = ({ children }: { children: ReactNode }) => (
  <div className="grid h-10 items-center border-b border-[var(--line)] px-5 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
    {children}
  </div>
)

export const EmptyState = ({ title, description }: { title: string; description: string }) => (
  <div className="rounded-2xl border border-dashed border-[var(--line-strong)] bg-white px-6 py-12 text-center">
    <div className="text-[15px] font-semibold">{title}</div>
    <div className="mt-2 text-[13px] text-[var(--text-secondary)]">{description}</div>
  </div>
)

export const Sheet = ({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}) => {
  if (!open) {
    return null
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/12">
      <button type="button" onClick={onClose} className="flex-1" aria-label="Close sheet" />
      <div className="flex h-full w-full max-w-[460px] flex-col border-l border-[var(--line)] bg-white shadow-[var(--shadow-lg)]">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <div className="text-[16px] font-semibold">{title}</div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--surface)]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>
  )
}

export const Field = ({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: ReactNode
}) => (
  <label className="block space-y-1.5">
    <span className="text-[12px] font-medium text-[var(--text-secondary)]">{label}</span>
    {children}
    {error ? <span className="text-[12px] text-[#ef4444]">{error}</span> : null}
  </label>
)

export const InputClassName =
  'h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-[13px] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--line-strong)]'

export const TextareaClassName =
  'min-h-[112px] w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-[13px] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--line-strong)]'

export const SectionGroup = ({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) => (
  <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
    <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3">
      <div className="text-[13px] font-medium text-[var(--text-secondary)]">{title}</div>
      {action}
    </div>
    <div>{children}</div>
  </div>
)

export const LoadingBlock = () => (
  <div className="flex h-[220px] items-center justify-center rounded-2xl border border-[var(--line)] bg-white">
    <LoaderCircle className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
  </div>
)

export const StatusBadge = ({ label, tone }: { label: string; tone?: 'green' | 'gray' | 'yellow' | 'red' | 'blue' }) => (
  <span
    className={cn(
      'inline-flex rounded-full px-2 py-1 text-[11px] font-medium',
      tone === 'green' && 'bg-[#ecfdf5] text-[#059669]',
      tone === 'yellow' && 'bg-[#fffbeb] text-[#d97706]',
      tone === 'red' && 'bg-[#fef2f2] text-[#dc2626]',
      tone === 'blue' && 'bg-[#eff6ff] text-[#2563eb]',
      (!tone || tone === 'gray') && 'bg-[var(--surface)] text-[var(--text-secondary)]',
    )}
  >
    {label}
  </span>
)

export const ProjectDot = ({ color }: { color: string }) => (
  <span className="inline-block h-2.5 w-2.5 rounded-[4px]" style={{ backgroundColor: color }} />
)

export const InlineLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="text-[var(--accent)] hover:text-[var(--accent-strong)]">
    {children}
  </Link>
)
