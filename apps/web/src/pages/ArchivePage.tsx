import { useQuery } from '@tanstack/react-query'
import { EmptyState, LoadingBlock, PageHeader, ProjectDot, SectionGroup, StatusBadge } from '../components/ui'
import { api } from '../lib/api'
import { goalStatusLabel, projectStatusLabel, taskStatusLabel } from '../lib/labels'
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
    <div className="min-h-full bg-background">
      <PageHeader title="Архивные" />
      <div className="space-y-3 px-5 py-4">
        {archivedProjectsQuery.isLoading || cancelledTasksQuery.isLoading || completedGoalsQuery.isLoading ? (
          <LoadingBlock />
        ) : archivedProjects.length === 0 && cancelledTasks.length === 0 && completedGoals.length === 0 ? (
          <EmptyState title="Архив пуст" description="Здесь появятся архивные проекты, отменённые задачи и завершённые цели." />
        ) : (
          <>
            <SectionGroup title="Проекты">
              {archivedProjects.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-muted-foreground">Нет архивных проектов</div>
              ) : (
                <div className="divide-y divide-border">
                  {archivedProjects.map((project) => (
                    <div key={project.id} className="flex h-9 items-center justify-between px-3 text-xs">
                      <div className="flex items-center gap-2">
                        <ProjectDot color={project.color} />
                        <span>{project.name}</span>
                      </div>
                      <StatusBadge label={projectStatusLabel[project.status]} tone="gray" />
                    </div>
                  ))}
                </div>
              )}
            </SectionGroup>
            <SectionGroup title="Задачи">
              {cancelledTasks.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-muted-foreground">Нет отменённых задач</div>
              ) : (
                <div className="divide-y divide-border">
                  {cancelledTasks.map((task) => (
                    <div key={task.id} className="grid h-9 grid-cols-[minmax(200px,1.8fr)_1fr_auto] items-center gap-3 px-3 text-xs">
                      <div>{task.title}</div>
                      <div className="text-muted-foreground">{formatDateLabel(task.endAt, 'd MMM yyyy')}</div>
                      <StatusBadge label={taskStatusLabel.cancelled} tone="red" />
                    </div>
                  ))}
                </div>
              )}
            </SectionGroup>
            <SectionGroup title="Цели">
              {completedGoals.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-muted-foreground">Нет завершённых целей</div>
              ) : (
                <div className="divide-y divide-border">
                  {completedGoals.map((goal) => (
                    <div key={goal.id} className="grid h-9 grid-cols-[minmax(200px,1.8fr)_1fr_auto] items-center gap-3 px-3 text-xs">
                      <div>{goal.title}</div>
                      <div className="text-muted-foreground">{goal.targetDate ? formatDateLabel(goal.targetDate, 'd MMM yyyy') : 'Без срока'}</div>
                      <StatusBadge label={goalStatusLabel.completed} tone="green" />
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
