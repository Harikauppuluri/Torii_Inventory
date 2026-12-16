import { Skeleton } from '@/components/ui/skeleton'

/** Placeholder rows for list-shaped cards while their data loads. */
export function BreakdownSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3 px-2 py-1.5">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="space-y-1.5">
          <div className="flex justify-between"><Skeleton className="h-4 w-32" /><Skeleton className="h-4 w-10" /></div>
          <Skeleton className="h-1.5 w-full rounded-full" />
        </div>
      ))}
    </div>
  )
}
