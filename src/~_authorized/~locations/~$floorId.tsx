import { useState } from 'react'
import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHeader } from '@/components/page-header'
import { Boundary, InlineError } from '@/components/boundary'
import { DataTable, DataTableSkeleton, Pager } from '@/components/data-table'
import { ExportButton } from '@/components/export-button'
import { Truncated } from '@/components/truncated'
import { configQuery, useConfig } from '@/lib/config'
import { guard } from '@/lib/guard'
import { useCan } from '@/stores/auth.store'
import { cn } from '@/lib/utils'
import { fmtNumber } from '@shared/format'
import { stockListQuery, stockSummaryQuery } from '../~stock/stock.api'
import { buildStockColumns, stockColumnWidths } from '../~stock/stock-columns'
import { StockRowActions } from '../~stock/stock-row-actions'
import { StockDialog } from '../~stock/stock-dialog'

const search = z.object({
  areaId: z.string().optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
  pageSize: z.number().int().min(1).max(100).optional().catch(undefined),
})

export const Route = createFileRoute('/_authorized/locations/$floorId')({
  validateSearch: search,
  beforeLoad: guard('stock.view'),
  loaderDeps: ({ search }) => search,
  loader: async ({ context, params, deps }) => {
    const config = await context.queryClient.ensureQueryData(configQuery)
    if (!config.locations.some((b) => b.floors.some((f) => f.id === params.floorId))) throw notFound()
    void context.queryClient.prefetchQuery(stockSummaryQuery({ floorId: params.floorId }))
    await context.queryClient.ensureQueryData(stockListQuery({ floorId: params.floorId, areaId: deps.areaId, page: deps.page ?? 1, pageSize: deps.pageSize ?? 10, sort: 'item', dir: 'asc' }))
  },
  component: FloorPage,
})

/** Area tiles: equal size, click to filter the table below. */
function AreaTiles({ floorId, selected, onSelect }: { floorId: string; selected?: string; onSelect: (id?: string) => void }) {
  const c = useConfig()
  const s = useSuspenseQuery(stockSummaryQuery({ floorId })).data
  const floor = c.floorById.get(floorId)!
  const qty = (id: string) => s.areas.find((a) => a.key === id)?.quantity ?? 0
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {floor.areas.filter((a) => a.active).map((a) => (
        <button
          key={a.id}
          type="button"
          aria-pressed={selected === a.id}
          onClick={() => onSelect(selected === a.id ? undefined : a.id)}
          className={cn('flex h-[76px] flex-col justify-between rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring',
            selected === a.id && 'border-primary ring-1 ring-primary')}
        >
          <span className="flex min-w-0 items-center gap-1.5 text-sm">
            <Truncated className="font-medium">{a.name}</Truncated>
            {a.kind !== 'ROOM' && <Badge size="sm" variant="outline" className="shrink-0">{c.kindLabel(a.kind)}</Badge>}
          </span>
          <span className="num font-semibold text-lg">{fmtNumber(qty(a.id))}</span>
        </button>
      ))}
    </div>
  )
}

function FloorPage() {
  const c = useConfig()
  const { floorId } = Route.useParams()
  const s = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const floor = c.floorById.get(floorId)!
  const q = { floorId, areaId: s.areaId, page: s.page ?? 1, pageSize: s.pageSize ?? 10, sort: 'item' as const, dir: 'asc' as const }
  const list = useQuery(stockListQuery(q))
  const canEdit = useCan('stock.edit')
  const [adding, setAdding] = useState(false)
  const fields = c.fields.filter((f) => f.key !== 'block' && f.key !== 'floor') // implied by the page
  const columns = buildStockColumns(c, { fields, actions: (r) => <StockRowActions row={r} /> })

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${floor.block.name} · ${floor.name}`}
        description={`${floor.areas.length} ${c.label('area').toLowerCase()}s${list.data ? ` · ${fmtNumber(list.data.totalQuantity)} units${s.areaId ? ' in selection' : ''}` : ''}`}
        actions={<>
          {useCan('stock.export') && <ExportButton config={c} filters={{ floorId, areaId: s.areaId }} hasFilters />}
          {canEdit && <Button onClick={() => setAdding(true)}><PlusIcon /> Add stock</Button>}
        </>}
      />
      <Boundary className="min-h-20" fallback={<div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <Card key={i} className="h-[76px] p-3"><Skeleton className="h-4 w-20" /></Card>)}</div>}>
        <AreaTiles floorId={floorId} selected={s.areaId} onSelect={(areaId) => navigate({ search: { areaId }, replace: true })} />
      </Boundary>
      {list.isError ? <InlineError error={list.error} onRetry={() => list.refetch()} className="min-h-64" />
        : !list.data ? <DataTableSkeleton widths={stockColumnWidths(fields, true)} />
        : (
          <div className={cn('transition-opacity', list.isPlaceholderData && 'opacity-60')}>
            <DataTable columns={columns} rows={list.data.rows} getRowId={(r) => r.id} empty={`Nothing recorded on this ${c.label('floor').toLowerCase()} yet.`} />
          </div>
        )}
      {list.data && <Pager page={q.page} pageSize={q.pageSize} total={list.data.total} onChange={(p) => navigate({ search: (prev) => ({ ...prev, ...p }), replace: true })} />}
      {adding && <StockDialog open onOpenChange={(o) => !o && setAdding(false)} defaults={{ blockId: floor.block.id, floorId, areaId: s.areaId }} />}
    </div>
  )
}
