import { createContext, useContext, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Archive,
  BookOpen,
  Briefcase,
  Calendar,
  ChevronsUpDown,
  Clock3,
  FileText,
  Folder,
  FolderKanban,
  Hash,
  ListTodo,
  LogOut,
  Menu,
  MoreHorizontal,
  Plus,
  Settings,
  Target,
  User,
  X,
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
import { Sheet, SheetContent, SheetTitle } from './sheet'
import { Skeleton } from './skeleton'

const MobileNavContext = createContext<(() => void) | null>(null)

const navigation: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/tasks', label: 'Задачи', icon: ListTodo },
  { to: '/schedule', label: 'Расписание', icon: Calendar },
  { to: '/goals', label: 'Цели', icon: Target },
  { to: '/notes', label: 'Заметки', icon: FileText },
  { to: '/projects', label: 'Все проекты', icon: FolderKanban },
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
  orange: 'orange',
  purple: 'purple',
  pink: 'pink',
  cyan: 'cyan',
} as const

export const LuizaLogo = ({ className = 'size-8' }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <rect width="64" height="64" rx="16" className="fill-sidebar-primary" />
    <rect x="14" y="14" width="15" height="21" rx="4" className="fill-sidebar-primary-foreground" />
    <rect x="35" y="14" width="15" height="11" rx="4" className="fill-sidebar-primary-foreground" fillOpacity="0.72" />
    <rect x="35" y="31" width="15" height="19" rx="4" className="fill-sidebar-primary-foreground" />
    <rect x="14" y="41" width="15" height="9" rx="4" className="fill-sidebar-primary-foreground" fillOpacity="0.72" />
  </svg>
)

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
  const [mobileOpen, setMobileOpen] = useState(false)
  const activeProjectId = searchParams.get('projectId')
  const visibleProjects = projects.slice(0, 6)

  const renderSidebarBody = (onNavigate?: () => void, isMobileDrawer = false) => (
    <>
      <div className="flex items-center gap-1 p-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className={cn(menuItemClass, 'h-12 min-w-0 flex-1')}>
              <span className="flex size-8 shrink-0 items-center justify-center">
                <LuizaLogo className="size-8" />
              </span>
              <span className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">Luiza</span>
                <span className="truncate text-xs text-muted-foreground">{email}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56" align="start">
            <DropdownMenuItem
              onClick={() => {
                onNavigate?.()
                navigate('/profile')
              }}
            >
              <User />
              Профиль
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                onNavigate?.()
                navigate('/settings')
              }}
            >
              <Settings />
              Настройки
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onSignOut}>
              <LogOut />
              Выйти
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {isMobileDrawer ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-muted-foreground hover:text-foreground"
            onClick={onNavigate}
            aria-label="Закрыть меню"
          >
            <X className="size-4" />
          </Button>
        ) : null}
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
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(menuItemClass, isActive && 'bg-sidebar-accent text-sidebar-accent-foreground')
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
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => {
              onNavigate?.()
              navigate('/projects')
            }}
          >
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
                  className={cn(menuItemClass, isActive && 'bg-sidebar-accent text-sidebar-accent-foreground')}
                  onClick={() => {
                    onNavigate?.()
                    onOpenProject(project.id)
                  }}
                >
                  <Icon style={{ color: project.color }} />
                  <span className="truncate">{project.name}</span>
                </button>
              )
            })}
            {projects.length > visibleProjects.length ? (
              <button
                type="button"
                className={menuItemClass}
                onClick={() => {
                  onNavigate?.()
                  navigate('/projects')
                }}
              >
                <MoreHorizontal />
                <span>Ещё</span>
              </button>
            ) : null}
          </div>
        </ScrollArea>
      </div>
    </>
  )

  return (
    <MobileNavContext.Provider value={() => setMobileOpen(true)}>
      <div className="flex h-svh w-full overflow-hidden bg-background">
        <aside className="hidden h-full w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
          {renderSidebarBody()}
        </aside>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent
            side="left"
            showCloseButton={false}
            className="w-72 max-w-[85vw] gap-0 bg-sidebar p-0 text-sidebar-foreground sm:w-72 sm:max-w-[85vw]"
          >
            <SheetTitle className="sr-only">Навигация</SheetTitle>
            <div className="flex h-full flex-col">{renderSidebarBody(() => setMobileOpen(false), true)}</div>
          </SheetContent>
        </Sheet>
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </MobileNavContext.Provider>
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
}) => {
  const openMobileNav = useContext(MobileNavContext)

  return (
    <div className="sticky top-0 z-20 flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-background px-4 py-2.5 md:h-16 md:flex-nowrap md:gap-3 md:px-6 md:py-0">
      <div className="flex min-w-0 flex-wrap items-center gap-2.5 md:gap-3">
        {openMobileNav ? (
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            className="md:hidden"
            onClick={openMobileNav}
            aria-label="Открыть меню"
          >
            <Menu className="size-4" />
          </Button>
        ) : null}
        <h1 className="text-base font-semibold tracking-tight md:text-lg">{title}</h1>
        {tabs}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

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
    <CardHeader className="flex min-h-12 flex-row items-center justify-between gap-3 border-b px-4 py-2.5 sm:min-h-[54px] sm:px-6 sm:py-3">
      <CardTitle className="flex items-center gap-2">{title}</CardTitle>
      {action ? <CardAction className="self-center">{action}</CardAction> : null}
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
  tone?: keyof typeof badgeVariant
}) => <Badge variant={badgeVariant[tone ?? 'gray']}>{label}</Badge>

export const ProjectDot = ({ color }: { color: string }) => (
  <span className="inline-block size-2 rounded-full" style={{ backgroundColor: color }} />
)

export const InlineLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="text-primary underline-offset-4 hover:underline">
    {children}
  </Link>
)
