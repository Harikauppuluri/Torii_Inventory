import { queryOptions, useQuery } from '@tanstack/react-query'
import { DatabaseIcon, HardDriveIcon, ImageIcon, RefreshCwIcon, VideoIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from '@/components/ui/card'
import { Progress, ProgressIndicator, ProgressTrack } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { InlineError } from '@/components/boundary'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { fmtBytes, fmtDateTime, fmtNumber, type StorageReport } from '@shared/format'

export const storageUsageQuery = queryOptions({
  queryKey: ['storage', 'usage'],
  queryFn: () => api<StorageReport>('/uploads/storage'),
  staleTime: 30_000,
})

function usageMetrics(used: number, total: number) {
  const pct = total > 0 ? Math.min(100, Math.max(0, (used / total) * 100)) : 0
  const pctLabel = used > 0 && pct < 0.1 ? '< 0.1%' : `${pct < 10 && pct > 0 ? pct.toFixed(1) : Math.round(pct)}%`
  const barClass = pct >= 90 ? 'bg-destructive' : pct >= 75 ? 'bg-warning' : 'bg-primary'
  const badge: { variant: 'success' | 'warning' | 'error'; label: string } =
    pct >= 90 ? { variant: 'error', label: 'Near limit' }
      : pct >= 75 ? { variant: 'warning', label: 'Getting full' }
        : { variant: 'success', label: 'Healthy' }
  return { pct, pctLabel, barClass, badge }
}

function MeterBar({ used, total }: { used: number; total: number }) {
  const { pct, pctLabel, barClass } = usageMetrics(used, total)
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium tabular-nums">
          {fmtBytes(used)} used <span className="font-normal text-muted-foreground">of {fmtBytes(total)}</span>
        </span>
        <span className="font-medium tabular-nums text-muted-foreground">
          {fmtBytes(Math.max(0, total - used))} free ({pctLabel})
        </span>
      </div>
      <Progress value={pct}>
        <ProgressTrack className="h-2">
          <ProgressIndicator className={barClass} />
        </ProgressTrack>
      </Progress>
    </div>
  )
}

export function MediaStoragePill({ className }: { className?: string }) {
  const { data } = useQuery(storageUsageQuery)
  if (!data) return null
  const { blob } = data
  if (!blob.configured) {
    return (
      <Badge variant="secondary" className={cn('gap-1.5 font-normal', className)}>
        <HardDriveIcon className="size-3" />
        Media storage not configured (1 GB Blob quota)
      </Badge>
    )
  }
  const { pctLabel } = usageMetrics(blob.usedBytes, blob.totalBytes)
  return (
    <Badge variant="outline" className={cn('gap-1.5 font-normal tabular-nums', className)}>
      <HardDriveIcon className="size-3 text-muted-foreground" />
      <span>
        Media storage: <strong className="font-medium">{fmtBytes(blob.usedBytes)}</strong> / {fmtBytes(blob.totalBytes)} ({fmtBytes(blob.freeBytes)} free · {pctLabel})
      </span>
    </Badge>
  )
}

export function StorageOverview({ compact = false }: { compact?: boolean }) {
  const q = useQuery(storageUsageQuery)

  if (q.isPending) {
    return (
      <div className="grid gap-3 md:grid-cols-2">
        <Card className="p-4"><Skeleton className="h-28 w-full" /></Card>
        <Card className="p-4"><Skeleton className="h-28 w-full" /></Card>
      </div>
    )
  }

  if (q.isError) {
    return <InlineError error={q.error} onRetry={() => q.refetch()} />
  }

  const { blob, database, checkedAt } = q.data
  const blobMeta = usageMetrics(blob.usedBytes, blob.totalBytes)
  const dbMeta = usageMetrics(database.usedBytes, database.totalBytes)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-medium text-muted-foreground text-sm">Storage capacity</h2>
          {!compact && (
            <p className="text-muted-foreground text-xs">
              Live database &amp; media usage · checked {fmtDateTime(checkedAt)}
            </p>
          )}
        </div>
        <Button size="sm" variant="ghost" onClick={() => q.refetch()} loading={q.isFetching}>
          <RefreshCwIcon /> Refresh
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <DatabaseIcon className="size-4 text-primary" />
                Database storage
              </CardTitle>
              <CardDescription>MongoDB Atlas · inventory, logs &amp; accounts</CardDescription>
            </div>
            {database.available
              ? <Badge variant={dbMeta.badge.variant}>{dbMeta.badge.label}</Badge>
              : <Badge variant="secondary">Unavailable</Badge>}
          </CardHeader>
          <CardPanel className="space-y-3">
            {database.available ? (
              <>
                <MeterBar used={database.usedBytes} total={database.totalBytes} />
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs tabular-nums">
                  <span>Data: <strong className="font-medium text-foreground">{fmtBytes(database.dataBytes)}</strong></span>
                  <span>Indexes: <strong className="font-medium text-foreground">{fmtBytes(database.indexBytes)}</strong></span>
                  <span>Collections: <strong className="font-medium text-foreground">{fmtNumber(database.collections)}</strong></span>
                  <span>Records: <strong className="font-medium text-foreground">{fmtNumber(database.documents)}</strong></span>
                </div>
              </>
            ) : (
              <p className="text-destructive-foreground text-xs">{database.error || 'Could not read database size.'}</p>
            )}
          </CardPanel>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <HardDriveIcon className="size-4 text-primary" />
                Media storage
              </CardTitle>
              <CardDescription>Vercel Blob · item photos, staff photos &amp; videos</CardDescription>
            </div>
            {!blob.configured
              ? <Badge variant="secondary">Not configured</Badge>
              : blob.error
                ? <Badge variant="error">Check failed</Badge>
                : <Badge variant={blobMeta.badge.variant}>{blobMeta.badge.label}</Badge>}
          </CardHeader>
          <CardPanel className="space-y-3">
            {!blob.configured ? (
              <>
                <MeterBar used={0} total={blob.totalBytes} />
                <p className="text-muted-foreground text-xs">
                  Add <code className="rounded bg-muted px-1 py-0.5 text-[11px]">BLOB_READ_WRITE_TOKEN</code> to store uploaded photos &amp; videos.
                </p>
              </>
            ) : blob.error ? (
              <p className="text-destructive-foreground text-xs">{blob.error}</p>
            ) : (
              <>
                <MeterBar used={blob.usedBytes} total={blob.totalBytes} />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground text-xs tabular-nums">
                  <span>Files: <strong className="font-medium text-foreground">{fmtNumber(blob.fileCount)}{blob.truncated ? '+' : ''}</strong></span>
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon className="size-3" />
                    <strong className="font-medium text-foreground">{fmtNumber(blob.breakdown.images.count)}</strong> images ({fmtBytes(blob.breakdown.images.bytes)})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <VideoIcon className="size-3" />
                    <strong className="font-medium text-foreground">{fmtNumber(blob.breakdown.videos.count)}</strong> videos ({fmtBytes(blob.breakdown.videos.bytes)})
                  </span>
                </div>
              </>
            )}
          </CardPanel>
        </Card>
      </div>
    </div>
  )
}
