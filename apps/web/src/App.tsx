import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { LoaderCircle } from 'lucide-react'
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { api } from './lib/api'
import { supabase } from './lib/supabase'
import { AppShell } from './components/ui'
import { LoginPage } from './pages/LoginPage'
import { TasksPage } from './pages/TasksPage'
import { ProjectsPage } from './pages/ProjectsPage'
import { SchedulePage } from './pages/SchedulePage'
import { GoalsPage } from './pages/GoalsPage'
import { ArchivePage } from './pages/ArchivePage'
import { NotesPage } from './pages/NotesPage'

const ProtectedLayout = ({ session }: { session: Session }) => {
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
        void supabase.auth.signOut()
      }}
    >
      <Outlet />
    </AppShell>
  )
}

const AppRoutes = ({ session, refreshSession }: { session: Session | null; refreshSession: () => void }) => {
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
        <Route path="/archive" element={<ArchivePage />} />
      </Route>
    </Routes>
  )
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshSession = () => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setIsLoading(false)
    })
  }

  useEffect(() => {
    refreshSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setIsLoading(false)
    })

    return () => subscription.unsubscribe()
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
