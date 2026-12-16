import type { ReactNode } from 'react'
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtNumber } from '@shared/format'
import { cn } from '@/lib/utils'
import type { Status } from '@shared/schemas'

// Chart conventions (dataviz method): one y-axis, thin marks, recessive grid, text in ink colours (never series colours),
// a legend whenever there are 2+ series, hover tooltips on every mark.

const SERIES = ['var(--series-1)', 'var(--series-3)', 'var(--series-4)', 'var(--series-2)']

const STATUS_COLOR: Record<Status, string> = {
  good: 'var(--status-good)', warning: 'var(--status-warning)', critical: 'var(--status-critical)', neutral: 'var(--status-none)',
}
/** Colour of a condition = the status an admin gave it in Fields & labels; "not set" is grey; unrated ones take series hues. */
export function conditionColor(status: Status | undefined, isEmpty: boolean, otherIndex = 0) {
  if (isEmpty) return 'var(--status-none)'
  return status ? STATUS_COLOR[status] : SERIES[otherIndex % SERIES.length]
}
/** Stack order: good at the bottom, critical on top, unset last, so stacks read the same every month. */
export const statusRank = (status: Status | undefined, isEmpty: boolean) =>
  isEmpty ? 9 : status === 'good' ? 0 : status === 'neutral' || !status ? 1 : status === 'warning' ? 2 : 3
export const conditionLabel = (c: string) => c || 'Not set'

export const axis = { stroke: 'var(--chart-axis)', fontSize: 12, tickLine: false, axisLine: false } as const
export const grid = { stroke: 'var(--chart-grid)', vertical: false } as const

export function fmtMonth(m: string, long = false) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', ...(long && { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))
}

export interface LegendItem { label: string; color: string; value?: number }
export function Legend({ items, className }: { items: LegendItem[]; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-sm', className)}>
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: i.color }} aria-hidden />
          <span className="text-muted-foreground">{i.label}</span>
          {i.value !== undefined && <span className="num font-medium">{fmtNumber(i.value)}</span>}
        </li>
      ))}
    </ul>
  )
}

/** Tooltip body for Recharts: swatch + label in muted ink, values right-aligned in primary ink. */
export function ChartTooltip({ active, label, payload, labelFormatter }: {
  active?: boolean; label?: string | number
  payload?: { name?: string | number; value?: number | string; color?: string; payload?: Record<string, unknown> }[]
  labelFormatter?: (l: string) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-40 rounded-lg border bg-popover px-3 py-2 text-popover-foreground text-sm shadow-lg/5">
      {label !== undefined && <p className="mb-1 font-medium">{labelFormatter ? labelFormatter(String(label)) : label}</p>}
      <ul className="space-y-0.5">
        {payload.map((p) => (
          <li key={String(p.name)} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} aria-hidden />
            <span className="flex-1 text-muted-foreground">{p.name}</span>
            <span className="num font-medium">{fmtNumber(Number(p.value))}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ChartCard({ title, description, action, children, className }: {
  title: string; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <Card className={cn('gap-0', className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <CardTitle className="text-base">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardPanel className="pt-0">{children}</CardPanel>
    </Card>
  )
}

export function ChartSkeleton({ height = 240 }: { height?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading chart">
      <div className="flex gap-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-4 w-20" />)}</div>
      <Skeleton className="w-full rounded-lg" style={{ height }} />
    </div>
  )
}
