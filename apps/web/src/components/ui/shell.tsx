import type { ReactNode } from 'react'
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Archive,
  BookOpen,
  Briefcase,
  Calendar,
  ChevronsUpDown,
  Clock3,
  Folder,
  FolderKanban,
  Hash,
  LayoutDashboard,
  ListTodo,
  LogOut,
  MoreHorizontal,
  Plus,
  Target,
  type LucideIcon,
} from 'lucide-react'
import type { Project } from '@luiza/shared'
import { cn } from '@/lib/utils'
import { Badge } from './badge'
import { Button } from './button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from './card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './dropdown-menu'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from './empty'
import { Input } from './input'
import { ScrollArea } from './scroll-area'
import { Skeleton } from './skeleton'

const navigation: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/tasks', label: 'Задачи', icon: ListTodo },
  { to: '/projects', label: 'Все проекты', icon: FolderKanban },
  { to: '/schedule', label: 'Расписание', icon: Calendar },
  { to: '/goals', label: 'Цели', icon: Target },
  { to: '/archive', label: 'Архивные', icon: Archive },
]

const projectIcons = [Hash, Clock3, BookOpen, Folder, Briefcase]

const menuItemClass =
  'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&>svg]:size-4 [&>svg]:shrink-0'

const badgeVariant = {
  green: 'success',
  gray: 'secondary',
  yellow: 'warning',
  red: 'destructive',
  blue: 'info',
} as const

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
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const activeProjectId = searchParams.get('projectId')
  const visibleProjects = projects.slice(0, 6)

  return (
    <div className="flex h-svh w-full overflow-hidden bg-background">
      <aside className="flex h-full w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
        <div className="p-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={cn(menuItemClass, 'h-12')}>
                <span className="flex size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <LayoutDashboard className="size-4" />
                </span>
                <span className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">Luiza</span>
                  <span className="truncate text-xs text-muted-foreground">{email}</span>
                </span>
                <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="start">
              <DropdownMenuItem onClick={onSignOut}>
                <LogOut />
                Выйти
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="px-2">
          <Input
            value={projectSearch}
            onChange={(event) => onProjectSearchChange(event.target.value)}
            placeholder="Проект..."
            className="h-8 bg-background"
          />
        </div>
        <div className="px-2 pt-4">
          <div className="px-2 pb-1 text-xs font-medium text-sidebar-foreground/70">Меню</div>
          <nav className="grid gap-1">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(menuItemClass, isActive && 'bg-sidebar-accent font-medium text-sidebar-accent-foreground')
                }
              >
                <item.icon />
                <span className="truncate">{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="mt-4 flex min-h-0 flex-1 flex-col px-2">
          <div className="flex h-8 items-center justify-between px-2">
            <span className="text-xs font-medium text-sidebar-foreground/70">Проекты</span>
            <Button type="button" variant="ghost" size="icon-xs" onClick={() => navigate('/projects')}>
              <Plus />
            </Button>
          </div>
          <ScrollArea className="min-h-0 flex-1">
            <div className="grid gap-1 pb-3">
              {visibleProjects.map((project, index) => {
                const Icon = projectIcons[index % projectIcons.length]
                const isActive = project.id === activeProjectId

                return (
                  <button
                    key={project.id}
                    type="button"
                    className={cn(menuItemClass, isActive && 'bg-sidebar-accent font-medium text-sidebar-accent-foreground')}
                    onClick={() => onOpenProject(project.id)}
                  >
                    <Icon style={{ color: project.color }} />
                    <span className="truncate">{project.name}</span>
                  </button>
                )
              })}
              {projects.length > visibleProjects.length ? (
                <button type="button" className={menuItemClass} onClick={() => navigate('/projects')}>
                  <MoreHorizontal />
                  <span>Ещё</span>
                </button>
              ) : null}
            </div>
          </ScrollArea>
        </div>
      </aside>
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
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
  <div className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b bg-background px-6">
    <div className="flex min-w-0 items-center gap-3">
      <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
      {tabs}
    </div>
    {actions ? <div className="flex shrink-0 items-center">{actions}</div> : null}
  </div>
)

export const EmptyState = ({ title, description }: { title: string; description: string }) => (
  <Empty className="gap-2 border p-4 md:p-4">
    <EmptyHeader className="gap-1">
      <EmptyTitle className="text-sm">{title}</EmptyTitle>
      <EmptyDescription className="text-xs">{description}</EmptyDescription>
    </EmptyHeader>
  </Empty>
)

export const SectionGroup = ({
  title,
  action,
  children,
  className,
}: {
  title: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) => (
  <Card className={cn('gap-0 py-0', className)}>
    <CardHeader className="border-b py-4">
      <CardTitle>{title}</CardTitle>
      {action ? <CardAction>{action}</CardAction> : null}
    </CardHeader>
    <CardContent className="px-0">{children}</CardContent>
  </Card>
)

export const LoadingBlock = () => (
  <div className="space-y-2 p-4">
    <Skeleton className="h-8 w-full" />
    <Skeleton className="h-8 w-full" />
    <Skeleton className="h-8 w-2/3" />
  </div>
)

export const StatusBadge = ({
  label,
  tone,
}: {
  label: string
  tone?: 'green' | 'gray' | 'yellow' | 'red' | 'blue'
}) => <Badge variant={badgeVariant[tone ?? 'gray']}>{label}</Badge>

export const ProjectDot = ({ color }: { color: string }) => (
  <span className="inline-block size-2 rounded-full" style={{ backgroundColor: color }} />
)

export const InlineLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="text-primary underline-offset-4 hover:underline">
    {children}
  </Link>
)
