import { Skeleton } from './ui'

export const TasksPageSkeleton = () => (
  <div className="space-y-3">
    {[0, 1].map((group) => (
      <div key={group} className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3 sm:px-6 sm:py-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3.5 w-24" />
        </div>
        <div className="divide-y divide-border px-4 sm:px-6">
          {(group === 0 ? [0, 1, 2] : [0, 1]).map((row) => (
            <div key={row} className="flex items-center gap-3 py-3">
              <Skeleton className="size-4 shrink-0 rounded-full" />
              <Skeleton className="h-3.5 flex-1 max-w-xs" />
              <div className="ml-auto hidden items-center gap-5 sm:flex">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-5 w-20 rounded-md" />
                <Skeleton className="h-3.5 w-10" />
              </div>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
)

export const SchedulePageSkeleton = ({ count = 4 }: { count?: number }) => (
  <div className="space-y-3">
    {Array.from({ length: count }).map((_, dayIdx) => (
      <div key={dayIdx} className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-36" />
            {dayIdx === 0 ? <Skeleton className="h-5 w-14 rounded-md" /> : null}
          </div>
          <Skeleton className="h-3.5 w-20" />
        </div>
        <div className="divide-y divide-border px-4 sm:px-6">
          {dayIdx < 2 ? (
            [0, 1].map((row) => (
              <div key={row} className="flex items-center gap-3 py-3">
                <Skeleton className="size-4 shrink-0 rounded-full" />
                <Skeleton className="h-3.5 flex-1 max-w-sm" />
                <div className="ml-auto hidden items-center gap-3 sm:flex">
                  <Skeleton className="h-3.5 w-14" />
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-5 w-20 rounded-md" />
                </div>
              </div>
            ))
          ) : (
            <div className="py-3.5">
              <Skeleton className="h-3 w-24" />
            </div>
          )}
        </div>
      </div>
    ))}
  </div>
)

export const NotesPageSkeleton = () => (
  <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {[4, 2, 3, 2].map((lines, idx) => (
      <div key={idx} className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="size-4 rounded" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: lines }).map((_, lineIdx) => (
            <div key={lineIdx} className="flex items-center gap-2">
              <Skeleton className="size-3.5 shrink-0 rounded-full" />
              <Skeleton className={lineIdx % 2 === 0 ? 'h-3 w-4/5' : 'h-3 w-3/5'} />
            </div>
          ))}
        </div>
        <div className="flex gap-1.5 pt-1">
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
      </div>
    ))}
  </div>
)

export const GoalsListSkeleton = () => (
  <div className="divide-y divide-border">
    {[0, 1, 2].map((idx) => (
      <div key={idx} className="space-y-2 px-3 py-3">
        <Skeleton className="h-3.5 w-3/4" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-16 rounded-md" />
          <Skeleton className="h-3 w-14" />
        </div>
      </div>
    ))}
  </div>
)

export const GoalStepsSkeleton = () => (
  <div className="divide-y divide-border">
    {[0, 1, 2].map((idx) => (
      <div key={idx} className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <Skeleton className="size-4 shrink-0 rounded-full" />
        <Skeleton className="h-3.5 flex-1 max-w-xs" />
        <div className="ml-auto flex items-center gap-3">
          <Skeleton className="hidden h-3 w-16 sm:block" />
          <Skeleton className="h-5 w-20 rounded-md" />
        </div>
      </div>
    ))}
  </div>
)

export const ProjectsPageSkeleton = () => (
  <div className="overflow-hidden rounded-xl border bg-card">
    <div className="flex items-center justify-between border-b px-4 py-3 sm:px-6">
      <Skeleton className="h-3.5 w-28" />
      <div className="hidden items-center gap-10 sm:flex">
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-3.5 w-16" />
      </div>
    </div>
    <div className="divide-y divide-border px-4 sm:px-6">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex items-center gap-3 py-3.5">
          <Skeleton className="size-2.5 shrink-0 rounded-full" />
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-4 w-10 rounded" />
          <div className="ml-auto hidden items-center gap-8 sm:flex">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-5 w-20 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  </div>
)

export const ArchivePageSkeleton = () => (
  <div className="space-y-3">
    {[0, 1, 2].map((section) => (
      <div key={section} className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b px-4 py-3 sm:px-6 sm:py-4">
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="divide-y divide-border px-4 sm:px-6">
          {[0, 1].map((row) => (
            <div key={row} className="flex items-center justify-between gap-3 py-3">
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-44" />
                <Skeleton className="h-3 w-24" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-7 w-20 rounded-md" />
                <Skeleton className="h-7 w-7 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
)

export const ProfilePageSkeleton = () => (
  <div className="space-y-3">
    <div className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
          <Skeleton className="h-28 w-28 shrink-0 rounded-lg sm:h-40 sm:w-40" />
          <div className="space-y-2.5">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-64" />
            <Skeleton className="h-3 w-52" />
          </div>
        </div>
        <div className="grid w-full shrink-0 grid-cols-3 divide-x divide-border overflow-hidden rounded-xl border border-border bg-muted/20 lg:w-auto lg:min-w-[372px]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-3 px-4 py-3.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-14" />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
        <Skeleton className="h-7 w-36 rounded-md" />
        <Skeleton className="h-7 w-44 rounded-md" />
        <Skeleton className="h-7 w-24 rounded-md" />
      </div>
    </div>

    <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1.75fr)_minmax(300px,1fr)]">
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3 sm:px-6 sm:py-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3.5 w-28" />
        </div>
        <div className="divide-y divide-border">
          {[0, 1].map((idx) => (
            <div key={idx} className="flex flex-col gap-3 p-4 sm:flex-row sm:gap-5 sm:p-6">
              <div className="space-y-1.5 sm:w-40">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3 w-16" />
              </div>
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3 sm:px-6 sm:py-4">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          <div className="space-y-2 p-4 sm:p-5">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3 sm:px-6 sm:py-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3.5 w-32" />
          </div>
          <div className="flex flex-wrap gap-1.5 p-4 sm:p-5">
            {[16, 14, 20, 12, 24, 16, 20, 14].map((w, i) => (
              <Skeleton key={i} className="h-7 rounded-md" style={{ width: `${w * 4}px` }} />
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3 sm:px-6 sm:py-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          <div className="space-y-3 p-4 sm:p-5">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-56" />
            </div>
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-52" />
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3 sm:px-6 sm:py-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          <div className="space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap gap-1.5">
              <Skeleton className="h-7 w-28 rounded-md" />
              <Skeleton className="h-7 w-36 rounded-md" />
            </div>
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
)
