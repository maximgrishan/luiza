import type { ActiveTimerInfo, ScheduleEntry, ScheduleTimeEntry, Task, TaskTimeEntry } from '@luiza/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Pause, Play, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import {
  clearAllLocalTimerStarts,
  clearLocalTimerStart,
  formatTimerClock,
  getElapsedSecondsSnapshot,
  registerLocalTimerStart,
  useLiveElapsedSeconds,
} from './task-sheet-sections'

export const FloatingActiveTimer = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [pausedTimer, setPausedTimer] = useState<ActiveTimerInfo | null>(null)

  const activeQuery = useQuery({
    queryKey: ['active-timer'],
    queryFn: api.getActiveTimer,
    staleTime: 30_000,
  })

  const active = activeQuery.data?.active ?? null
  const displayTimer = active ?? pausedTimer
  const isRunning = Boolean(active)

  const elapsed = useLiveElapsedSeconds(active?.id ?? '', active?.timerStartedAt ?? null)

  useEffect(() => {
    if (active) {
      setPausedTimer(null)
    }
  }, [active])

  useEffect(() => {
    if (active) {
      document.title = `${formatTimerClock(elapsed)} · ${active.title} — Luiza`
      return () => {
        document.title = 'Luiza'
      }
    }
    document.title = 'Luiza'
  }, [active, elapsed])

  const pauseMutation = useMutation({
    mutationFn: async (timer: ActiveTimerInfo) => {
      if (timer.kind === 'task') {
        const res = await api.stopTaskTimer(timer.id)
        return { kind: 'task' as const, id: timer.id, item: res.item }
      }
      const res = await api.stopScheduleTimer(timer.id)
      return { kind: 'schedule' as const, id: timer.id, item: res.item }
    },
    onMutate: async (timer) => {
      const nowMs = Date.now()
      const optimisticElapsed = Math.max(1, getElapsedSecondsSnapshot(timer.id, timer.timerStartedAt, nowMs))
      clearLocalTimerStart(timer.id)
      setPausedTimer({ ...timer, trackedSeconds: timer.trackedSeconds + optimisticElapsed })
      queryClient.setQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'], { active: null })

      if (timer.kind === 'task') {
        queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) =>
          old
            ? {
                items: old.items.map((item) =>
                  item.id === timer.id
                    ? { ...item, timerStartedAt: null, trackedSeconds: item.trackedSeconds + optimisticElapsed }
                    : item,
                ),
              }
            : old,
        )
      } else {
        queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) =>
          old
            ? {
                items: old.items.map((item) =>
                  item.id === timer.id
                    ? { ...item, timerStartedAt: null, trackedSeconds: item.trackedSeconds + optimisticElapsed }
                    : item,
                ),
              }
            : old,
        )
      }
    },
    onSuccess: (result) => {
      if (result.kind === 'task') {
        const item = result.item as TaskTimeEntry
        queryClient.setQueryData<{ items: TaskTimeEntry[] }>(['task-time-entries', item.taskId], (old) => {
          if (!old) return old
          return { items: [item, ...old.items.filter((e) => e.id !== item.id && e.endedAt !== null)] }
        })
        void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      } else {
        const item = result.item as ScheduleTimeEntry
        queryClient.setQueryData<{ items: ScheduleTimeEntry[] }>(['schedule-time-entries', item.scheduleEntryId], (old) => {
          if (!old) return old
          return { items: [item, ...old.items.filter((e) => e.id !== item.id && e.endedAt !== null)] }
        })
        void queryClient.invalidateQueries({ queryKey: ['schedule'] })
        void queryClient.invalidateQueries({ queryKey: ['tasks'] })
        void queryClient.invalidateQueries({ queryKey: ['task-time-entries'] })
      }
      void queryClient.invalidateQueries({ queryKey: ['active-timer'] })
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ['active-timer'] })
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['schedule'] })
    },
  })

  const resumeMutation = useMutation({
    mutationFn: async (timer: ActiveTimerInfo) => {
      if (timer.kind === 'task') {
        await api.startTaskTimer(timer.id)
      } else {
        await api.startScheduleTimer(timer.id)
      }
      return timer
    },
    onMutate: async (timer) => {
      const nowMs = Date.now()
      const nowIso = new Date(nowMs).toISOString()
      clearAllLocalTimerStarts()
      registerLocalTimerStart(timer.id, nowMs)
      queryClient.setQueryData<{ active: ActiveTimerInfo | null }>(['active-timer'], {
        active: { ...timer, timerStartedAt: nowIso },
      })
      if (timer.kind === 'task') {
        queryClient.setQueriesData<{ items: Task[] }>({ queryKey: ['tasks'] }, (old) =>
          old ? { items: old.items.map((item) => (item.id === timer.id ? { ...item, timerStartedAt: nowIso } : item)) } : old,
        )
      } else {
        queryClient.setQueriesData<{ items: ScheduleEntry[] }>({ queryKey: ['schedule'] }, (old) =>
          old ? { items: old.items.map((item) => (item.id === timer.id ? { ...item, timerStartedAt: nowIso } : item)) } : old,
        )
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['active-timer'] })
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['schedule'] })
    },
  })

  if (!displayTimer) return null

  const openTarget = () => {
    if (displayTimer.kind === 'task') {
      navigate(`/tasks?taskId=${displayTimer.id}`)
    } else {
      navigate(`/schedule?entryId=${displayTimer.id}&date=${displayTimer.entryDate}`)
    }
  }

  return (
    <div className="fixed right-4 bottom-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-xl border border-foreground/15 bg-card px-2.5 py-2 text-card-foreground">
      <button
        type="button"
        onClick={() => {
          if (isRunning && active) {
            pauseMutation.mutate(active)
          } else if (pausedTimer) {
            resumeMutation.mutate(pausedTimer)
          }
        }}
        title={isRunning ? 'Поставить на паузу' : 'Продолжить трекер'}
        className={
          isRunning
            ? 'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-foreground px-2.5 font-mono text-xs font-medium tabular-nums text-background transition-colors hover:bg-foreground/90'
            : 'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-secondary px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/80'
        }
      >
        {isRunning ? (
          <>
            <Pause className="size-2.5 shrink-0 fill-current" />
            <span>{formatTimerClock(elapsed)}</span>
          </>
        ) : (
          <>
            <Play className="size-3 shrink-0 fill-current" />
            <span>Продолжить</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={openTarget}
        title="Перейти к карточке"
        className="flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-muted/60"
      >
        {displayTimer.kind === 'task' ? (
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{displayTimer.code}</span>
        ) : (
          <span className="shrink-0 text-[11px] text-muted-foreground">Расписание</span>
        )}
        <span className="max-w-[180px] truncate text-xs font-medium sm:max-w-[240px]">{displayTimer.title}</span>
        <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
      </button>

      {!isRunning ? (
        <button
          type="button"
          onClick={() => setPausedTimer(null)}
          title="Скрыть"
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}
