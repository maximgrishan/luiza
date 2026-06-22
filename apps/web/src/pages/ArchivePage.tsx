import { useQuery } from '@tanstack/react-query'
import { EmptyState, LoadingBlock, PageHeader, ProjectDot, SectionGroup, StatusBadge } from '../components/ui'
import { api } from '../lib/api'
import { formatDateLabel } from '../lib/utils'

export const ArchivePage = () => {
  const archivedProjectsQuery = useQuery({
    queryKey: ['projects', true],
    queryFn: () => api.listProjects(true),
  })

  const cancelledTasksQuery = useQuery({
    queryKey: ['tasks', 'archive'],
    queryFn: () => {
      const query = new URLSearchParams()
      query.set('status', 'cancelled')
      query.set('archived', 'true')
      return api.listTasks(query)
    },
  })

  const completedGoalsQuery = useQuery({
    queryKey: ['goals', true],
    queryFn: () => api.listGoals(true),
  })

  const archivedProjects = archivedProjectsQuery.data?.items ?? []
  const cancelledTasks = cancelledTasksQuery.data?.items ?? []
  const completedGoals = completedGoalsQuery.data?.items ?? []

  return (
    <div className="min-h-screen bg-[var(--surface)]">
      <PageHeader title="Архивные" />
      <div className="space-y-4 px-8 py-6">
        {archivedProjectsQuery.isLoading || cancelledTasksQuery.isLoading || completedGoalsQuery.isLoading ? (
          <LoadingBlock />
        ) : archivedProjects.length === 0 && cancelledTasks.length === 0 && completedGoals.length === 0 ? (
          <EmptyState title="Архив пуст" description="Здесь появятся архивные проекты, отменённые задачи и завершённые цели." />
        ) : (
          <>
            <SectionGroup title="Проекты">
              {archivedProjects.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-[var(--text-muted)]">Нет архивных проектов</div>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {archivedProjects.map((project) => (
                    <div key={project.id} className="flex h-11 items-center justify-between px-5 text-[13px]">
                      <div className="flex items-center gap-2">
                        <ProjectDot color={project.color} />
                        <span>{project.name}</span>
                      </div>
                      <StatusBadge label={project.status} tone="gray" />
                    </div>
                  ))}
                </div>
              )}
            </SectionGroup>
            <SectionGroup title="Задачи">
              {cancelledTasks.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-[var(--text-muted)]">Нет отменённых задач</div>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {cancelledTasks.map((task) => (
                    <div key={task.id} className="grid h-11 grid-cols-[minmax(240px,1.8fr)_1fr_auto] items-center gap-4 px-5 text-[13px]">
                      <div>{task.title}</div>
                      <div className="text-[var(--text-secondary)]">{formatDateLabel(task.endAt, 'd MMM yyyy')}</div>
                      <StatusBadge label="Cancelled" tone="red" />
                    </div>
                  ))}
                </div>
              )}
            </SectionGroup>
            <SectionGroup title="Цели">
              {completedGoals.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-[var(--text-muted)]">Нет завершённых целей</div>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {completedGoals.map((goal) => (
                    <div key={goal.id} className="grid h-11 grid-cols-[minmax(240px,1.8fr)_1fr_auto] items-center gap-4 px-5 text-[13px]">
                      <div>{goal.title}</div>
                      <div className="text-[var(--text-secondary)]">{goal.targetDate ? formatDateLabel(goal.targetDate, 'd MMM yyyy') : 'Без срока'}</div>
                      <StatusBadge label="Completed" tone="green" />
                    </div>
                  ))}
                </div>
              )}
            </SectionGroup>
          </>
        )}
      </div>
    </div>
  )
}
