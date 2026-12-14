import { useMutation, useQueryClient } from '@tanstack/react-query'
import { startOfWeek } from 'date-fns'
import { useState } from 'react'
import { Button, ConfirmDeleteDialog, PageHeader, SectionGroup } from '../components/ui'
import { api } from '../lib/api'
import { formatRangeDate, formatRuDate } from '../lib/utils'

export const SettingsPage = () => {
  const queryClient = useQueryClient()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [resultMessage, setResultMessage] = useState<string | null>(null)

  const currentWeekStart = startOfWeek(new Date(), { weekStartsOn: 1 })
  const beforeDate = formatRangeDate(currentWeekStart)
  const beforeLabel = formatRuDate(currentWeekStart, 'd MMM yyyy')

  const cleanupSchedule = useMutation({
    mutationFn: () => api.cleanupScheduleBefore(beforeDate),
    onSuccess: ({ deletedCount }) => {
      setConfirmOpen(false)
      setResultMessage(deletedCount > 0 ? `Удалено старых записей: ${deletedCount}` : 'Старых записей до текущей недели не найдено')
      void queryClient.invalidateQueries({ queryKey: ['schedule'] })
      void queryClient.invalidateQueries({ queryKey: ['active-timer'] })
    },
  })

  return (
    <div className="min-h-full bg-background">
      <PageHeader title="Настройки" />
      <div className="max-w-3xl space-y-3 px-3 py-3 sm:px-5 sm:py-4">
        <SectionGroup title="Расписание">
          <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="space-y-1">
              <div className="text-sm font-medium">Очистить старые записи</div>
              <p className="text-xs text-muted-foreground">
                Удалит все записи расписания раньше текущей недели (до {beforeLabel}).
              </p>
              {resultMessage ? <p className="text-xs text-foreground">{resultMessage}</p> : null}
            </div>
            <Button
              type="button"
              variant="secondary"
              className="shrink-0"
              loading={cleanupSchedule.isPending}
              onClick={() => setConfirmOpen(true)}
            >
              Удалить старые записи
            </Button>
          </div>
        </SectionGroup>
      </div>
      <ConfirmDeleteDialog
        open={confirmOpen}
        title="Удалить старые записи расписания?"
        description={`Все записи до ${beforeLabel} будут удалены безвозвратно.`}
        onOpenChange={setConfirmOpen}
        onConfirm={() => {
          void cleanupSchedule.mutateAsync()
        }}
      />
    </div>
  )
}
