import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { api } from './lib/api'
import { type AuthSession, readSession, subscribeSession } from './lib/supabase'
import { AppShell } from './components/ui'
import { FloatingActiveTimer } from './components/floating-active-timer'
import { LoginPage } from './pages/LoginPage'
import { TasksPage } from './pages/TasksPage'
import { ProjectsPage } from './pages/ProjectsPage'
import { SchedulePage } from './pages/SchedulePage'
import { GoalsPage } from './pages/GoalsPage'
import { ArchivePage } from './pages/ArchivePage'
import { NotesPage } from './pages/NotesPage'
import { ProfilePage } from './pages/ProfilePage'
import { SettingsPage } from './pages/SettingsPage'

const ProtectedLayout = ({ session }: { session: AuthSession }) => {
  const navigate = useNavigate()
  const [projectSearch, setProjectSearch] = useState('')

  const projectsQuery = useQuery({
    queryKey: ['projects', false],
    queryFn: () => api.listProjects(false),
  })

  const filteredProjects = useMemo(() => {
    const items = projectsQuery.data?.items ?? []
    if (!projectSearch.trim()) {
      return items
    }

    return items.filter((project) => project.name.toLowerCase().includes(projectSearch.trim().toLowerCase()))
  }, [projectSearch, projectsQuery.data?.items])

  return (
    <AppShell
      email={session.user.email ?? ''}
      projects={filteredProjects}
      projectSearch={projectSearch}
      onProjectSearchChange={setProjectSearch}
      onOpenProject={(projectId) => navigate(`/tasks?projectId=${projectId}`)}
      onSignOut={() => {
        api.signOut()
      }}
    >
      <Outlet />
      <FloatingActiveTimer />
    </AppShell>
  )
}

const AppRoutes = ({ session, refreshSession }: { session: AuthSession | null; refreshSession: () => void }) => {
  const location = useLocation()

  if (!session && location.pathname !== '/login') {
    return <Navigate to="/login" replace />
  }

  return (
    <Routes>
      <Route path="/login" element={session ? <Navigate to="/tasks" replace /> : <LoginPage onSuccess={refreshSession} />} />
      <Route path="/" element={session ? <ProtectedLayout session={session} /> : <Navigate to="/login" replace />}>
        <Route index element={<Navigate to="/tasks" replace />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/tasks/all" element={<Navigate to="/tasks" replace />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/goals/:goalId" element={<GoalsPage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/archive" element={<ArchivePage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  )
}

function App() {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshSession = () => {
    setSession(readSession())
    setIsLoading(false)
  }

  useEffect(() => {
    refreshSession()
    return subscribeSession((nextSession) => {
      setSession(nextSession)
      setIsLoading(false)
    })
  }, [])

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return <AppRoutes session={session} refreshSession={refreshSession} />
}

export default App
