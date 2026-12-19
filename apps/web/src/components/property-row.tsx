import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export const PropertyRow = ({
  icon: Icon,
  label,
  error,
  plain,
  align = 'center',
  children,
}: {
  icon: LucideIcon
  label: string
  error?: string
  plain?: boolean
  align?: 'center' | 'start'
  children: ReactNode
}) => (
  <div className="py-1">
    <div className={align === 'start' ? 'flex min-h-8 items-start gap-3' : 'flex min-h-8 items-center gap-3'}>
      <Icon className={align === 'start' ? 'mt-2 size-4 shrink-0 text-muted-foreground' : 'size-4 shrink-0 text-muted-foreground'} />
      <span className={align === 'start' ? 'w-32 shrink-0 pt-1.5 text-sm text-muted-foreground' : 'w-32 shrink-0 text-sm text-muted-foreground'}>
        {label}
      </span>
      <div
        className={
          plain
            ? 'flex min-w-0 flex-1 items-center gap-1.5'
            : 'flex min-w-0 flex-1 items-center gap-1.5 [&_button]:h-8 [&_button]:w-auto [&_button]:max-w-full [&_button]:shrink-0 [&_button]:border-0 [&_button]:bg-transparent [&_button]:px-1.5 [&_button]:shadow-none'
        }
      >
        {children}
      </div>
    </div>
    {error ? <p className="mt-1 truncate pl-[9.75rem] text-xs text-destructive">{error}</p> : null}
  </div>
)

export const sheetTitleClass =
  'w-full border-0 bg-transparent px-0 text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground/70'

export const sheetFooterClass =
  'sticky bottom-0 z-10 -mx-4 flex items-center justify-between border-t border-border bg-background px-4 py-3'
