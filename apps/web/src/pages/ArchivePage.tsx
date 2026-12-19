import type { Goal, Note, Project, Task } from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ArchivePageSkeleton } from '../components/page-skeletons'
import { Button, ConfirmDeleteDialog, EmptyState, PageHeader, ProjectDot, SectionGroup, StatusBadge } from '../components/ui'
import { api } from '../lib/api'
import { projectStatusLabel, taskStatusLabel } from '../lib/labels'
import { formatDateLabel } from '../lib/utils'

type PendingArchiveDelete = {
  kind: 'project' | 'task' | 'goal' | 'note'
  id: string
}

export const ArchivePage = () => {
  const queryClient = useQueryClient()
  const [pendingDelete, setPendingDelete] = useState<PendingArchiveDelete | null>(null)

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

  const deletedGoalsQuery = useQuery({
    queryKey: ['goals', true],
    queryFn: () => api.listGoals(true),
  })

  const deletedNotesQuery = useQuery({
    queryKey: ['notes', true],
    queryFn: () => api.listNotes(true),
  })

  const restoreNote = useMutation({
    mutationFn: api.restoreNote,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['notes'] })
      const archivedSnapshot = queryClient.getQueryData<{ items: Note[] }>(['notes', true])
      const activeSnapshot = queryClient.getQueryData<{ items: Note[] }>(['notes', false])
      const restored = archivedSnapshot?.items.find((note) => note.id === id)
      queryClient.setQueryData<{ items: Note[] }>(['notes', true], (old) =>
        old ? { items: old.items.filter((note) => note.id !== id) } : old,
      )
      if (restored) {
        queryClient.setQueryData<{ items: Note[] }>(['notes', false], (old) =>
          old ? { items: [restored, ...old.items] } : { items: [restored] },
        )
      }
      return { archivedSnapshot, activeSnapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.archivedSnapshot !== undefined) queryClient.setQueryData(['notes', true], context.archivedSnapshot)
      if (context?.activeSnapshot !== undefined) queryClient.setQueryData(['notes', false], context.activeSnapshot)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['notes'] })
    },
  })

  const restoreGoal = useMutation({
    mutationFn: api.restoreGoal,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['goals'] })
      const archivedSnapshot = queryClient.getQueryData<{ items: Goal[] }>(['goals', true])
      const activeSnapshot = queryClient.getQueryData<{ items: Goal[] }>(['goals', false])
      const restored = archivedSnapshot?.items.find((goal) => goal.id === id)
      queryClient.setQueryData<{ items: Goal[] }>(['goals', true], (old) =>
        old ? { items: old.items.filter((goal) => goal.id !== id) } : old,
      )
      if (restored) {
        queryClient.setQueryData<{ items: Goal[] }>(['goals', false], (old) =>
          old ? { items: [restored, ...old.items] } : { items: [restored] },
        )
      }
      return { archivedSnapshot, activeSnapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.archivedSnapshot !== undefined) queryClient.setQueryData(['goals', true], context.archivedSnapshot)
      if (context?.activeSnapshot !== undefined) queryClient.setQueryData(['goals', false], context.activeSnapshot)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['goals'] })
    },
  })

  const deleteProject = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteProject(id)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['projects', true] })
      const snapshot = queryClient.getQueryData<{ items: Project[] }>(['projects', true])
      queryClient.setQueryData<{ items: Project[] }>(['projects', true], (old) =>
        old ? { items: old.items.filter((project) => project.id !== id) } : old,
      )
      return { snapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['projects', true], context.snapshot)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
  })

  const deleteTask = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteTask(id)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['tasks', 'archive'] })
      const snapshot = queryClient.getQueryData<{ items: Task[] }>(['tasks', 'archive'])
      queryClient.setQueryData<{ items: Task[] }>(['tasks', 'archive'], (old) =>
        old ? { items: old.items.filter((task) => task.id !== id) } : old,
      )
      return { snapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['tasks', 'archive'], context.snapshot)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
  })

  const deleteNote = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteNote(id, true)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['notes', true] })
      const snapshot = queryClient.getQueryData<{ items: Note[] }>(['notes', true])
      queryClient.setQueryData<{ items: Note[] }>(['notes', true], (old) =>
        old ? { items: old.items.filter((note) => note.id !== id) } : old,
      )
      return { snapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['notes', true], context.snapshot)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['notes'] })
    },
  })

  const deleteGoal = useMutation({
    mutationFn: async (id: string) => {
      await api.deleteGoal(id, true)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['goals', true] })
      const snapshot = queryClient.getQueryData<{ items: Goal[] }>(['goals', true])
      queryClient.setQueryData<{ items: Goal[] }>(['goals', true], (old) =>
        old ? { items: old.items.filter((goal) => goal.id !== id) } : old,
      )
      return { snapshot }
    },
    onError: (_error, _id, context) => {
      if (context?.snapshot !== undefined) queryClient.setQueryData(['goals', true], context.snapshot)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['goals'] })
      void queryClient.invalidateQueries({ queryKey: ['goal-steps'] })
    },
  })

  const archivedProjects = archivedProjectsQuery.data?.items ?? []
  const cancelledTasks = cancelledTasksQuery.data?.items ?? []
  const deletedGoals = deletedGoalsQuery.data?.items ?? []
  const deletedNotes = deletedNotesQuery.data?.items ?? []

  return (
    <div className="min-h-full bg-background">
      <PageHeader title="Архивные" />
      <div className="space-y-3 p-3 sm:p-5">
        {archivedProjectsQuery.isLoading || cancelledTasksQuery.isLoading || deletedGoalsQuery.isLoading || deletedNotesQuery.isLoading ? (
          <ArchivePageSkeleton />
        ) : archivedProjects.length === 0 && cancelledTasks.length === 0 && deletedGoals.length === 0 && deletedNotes.length === 0 ? (
          <EmptyState title="Архив пуст" description="Здесь появятся архивные проекты, отменённые задачи, удалённые цели и заметки." />
        ) : (
          <>
            <SectionGroup title="Проекты">
              {archivedProjects.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-muted-foreground">Нет архивных проектов</div>
              ) : (
                <div className="divide-y divide-border">
                  {archivedProjects.map((project) => (
                    <div key={project.id} className="flex h-9 items-center justify-between gap-3 px-3 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <ProjectDot color={project.color} />
                        <span className="truncate">{project.name}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge label={projectStatusLabel[project.status]} tone="gray" />
                        <button
                          type="button"
                          title="Удалить навсегда"
                          onClick={() => setPendingDelete({ kind: 'project', id: project.id })}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionGroup>
            <SectionGroup title="Задачи">
              {cancelledTasks.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-muted-foreground">Нет отменённых задач</div>
              ) : (
                <div className="overflow-x-auto">
                  <div className="min-w-[440px] divide-y divide-border">
                    {cancelledTasks.map((task) => (
                      <div key={task.id} className="grid h-9 grid-cols-[minmax(200px,1.8fr)_1fr_auto] items-center gap-3 px-3 text-xs">
                        <div className="truncate">{task.title}</div>
                        <div className="text-muted-foreground">{formatDateLabel(task.endAt, 'd MMM yyyy')}</div>
                        <div className="flex items-center gap-2">
                          <StatusBadge label={taskStatusLabel.cancelled} tone="red" />
                          <button
                            type="button"
                            title="Удалить навсегда"
                            onClick={() => setPendingDelete({ kind: 'task', id: task.id })}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SectionGroup>
            <SectionGroup title="Цели">
              {deletedGoals.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-muted-foreground">Нет удалённых целей</div>
              ) : (
                <div className="overflow-x-auto">
                  <div className="min-w-[440px] divide-y divide-border">
                    {deletedGoals.map((goal) => (
                      <div key={goal.id} className="grid h-9 grid-cols-[minmax(200px,1.8fr)_1fr_auto] items-center gap-3 px-3 text-xs">
                        <div className="truncate">{goal.title}</div>
                        <div className="text-muted-foreground">{goal.targetDate ? formatDateLabel(goal.targetDate, 'd MMM yyyy') : 'Без срока'}</div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            loading={restoreGoal.isPending}
                            onClick={() => restoreGoal.mutate(goal.id)}
                          >
                            Вернуть
                          </Button>
                          <button
                            type="button"
                            title="Удалить навсегда"
                            onClick={() => setPendingDelete({ kind: 'goal', id: goal.id })}
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SectionGroup>
            <SectionGroup title="Заметки">
              {deletedNotes.length === 0 ? (
                <div className="px-5 py-4 text-[13px] text-muted-foreground">Нет удалённых заметок</div>
              ) : (
                <div className="divide-y divide-border">
                  {deletedNotes.map((note) => (
                    <div key={note.id} className="flex h-9 items-center justify-between gap-3 px-3 text-xs">
                      <div className="truncate">{note.title}</div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          loading={restoreNote.isPending}
                          onClick={() => restoreNote.mutate(note.id)}
                        >
                          Вернуть
                        </Button>
                        <button
                          type="button"
                          title="Удалить навсегда"
                          onClick={() => setPendingDelete({ kind: 'note', id: note.id })}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionGroup>
          </>
        )}
      </div>
      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.kind === 'project'
            ? 'Удалить проект навсегда?'
            : pendingDelete?.kind === 'task'
              ? 'Удалить задачу навсегда?'
              : pendingDelete?.kind === 'note'
                ? 'Удалить заметку навсегда?'
                : 'Удалить цель навсегда?'
        }
        description="Элемент будет удалён без возможности восстановления."
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        onConfirm={() => {
          if (!pendingDelete) return
          if (pendingDelete.kind === 'project') void deleteProject.mutateAsync(pendingDelete.id)
          else if (pendingDelete.kind === 'task') void deleteTask.mutateAsync(pendingDelete.id)
          else if (pendingDelete.kind === 'note') void deleteNote.mutateAsync(pendingDelete.id)
          else void deleteGoal.mutateAsync(pendingDelete.id)
        }}
      />
    </div>
  )
}
