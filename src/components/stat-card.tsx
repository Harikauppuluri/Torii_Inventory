import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Truncated } from './truncated'

/** Fixed height so a row of stats always lines up, whatever the label length. */
export function StatCard({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <Card className="h-[104px] justify-between gap-0 p-4">
      <div className="flex items-center justify-between gap-2 text-muted-foreground text-sm">
        <Truncated>{label}</Truncated>
        <span className="shrink-0 text-primary [&_svg]:size-4">{icon}</span>
      </div>
      <div>
        <div className="num truncate font-semibold text-2xl tracking-tight">{value}</div>
        {hint && <Truncated className="text-muted-foreground text-xs">{hint}</Truncated>}
      </div>
    </Card>
  )
}

export function StatCardSkeleton() {
  return (
    <Card className="h-[104px] justify-between gap-0 p-4">
      <Skeleton className="h-4 w-24" />
      <div className="space-y-1.5"><Skeleton className="h-7 w-20" /><Skeleton className="h-3 w-28" /></div>
    </Card>
  )
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
}
