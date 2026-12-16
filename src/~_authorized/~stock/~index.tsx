import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/page-header'
import { DataTable, DataTableSkeleton, Pager } from '@/components/data-table'
import { ExportButton } from '@/components/export-button'
import { InlineError } from '@/components/boundary'
import { Skeleton } from '@/components/ui/skeleton'
import { useConfig } from '@/lib/config'
import { guard } from '@/lib/guard'
import { useCan } from '@/stores/auth.store'
import { fmtNumber } from '@shared/format'
import { stockListQuery } from './stock.api'
import { stockSearchSchema, withDefaults, type StockSearch } from './stock.search'
import { buildStockColumns, stockColumnWidths } from './stock-columns'
import { StockFilters } from './stock-filters'
import { StockRowActions } from './stock-row-actions'
import { StockDialog } from './stock-dialog'

export const Route = createFileRoute('/_authorized/stock/')({
  validateSearch: stockSearchSchema,
  beforeLoad: guard('stock.view'),
  loaderDeps: ({ search }) => withDefaults(search),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(stockListQuery(deps)),
  pendingComponent: StockPageSkeleton,
  component: StockPage,
})

function StockPageSkeleton() {
  return (
    <div className="space-y-4">
      <div className="space-y-2"><Skeleton className="h-6 w-32" /><Skeleton className="h-4 w-56" /></div>
      <div className="flex gap-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-8 w-40" />)}</div>
      <DataTableSkeleton widths={[220, 150, 160, 130, 110, 96, 120, 56]} rows={10} />
    </div>
  )
}

function StockPage() {
  const config = useConfig()
  const search = Route.useSearch()
  const q = withDefaults(search)
  const navigate = useNavigate({ from: Route.fullPath })
  const list = useQuery(stockListQuery(q)) // loader already filled the cache; keepPreviousData avoids flicker between pages
  const canEdit = useCan('stock.edit')
  const canExport = useCan('stock.export')
  const [adding, setAdding] = useState(false)

  const setSearch = (patch: Partial<StockSearch>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })
  const columns = buildStockColumns(config, {
    actions: (row) => <StockRowActions row={row} />,
  })
  const hasFilters = !!(search.q || search.blockId || search.floorId || search.areaId || search.categoryId || search.condition)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Stock"
        description={list.data ? `${fmtNumber(list.data.total)} lines · ${fmtNumber(list.data.totalQuantity)} units${hasFilters ? ' (filtered)' : ''}` : ' '}
        actions={<>
          {canExport && <ExportButton config={config} filters={q} hasFilters={hasFilters} />}
          {canEdit && <Button onClick={() => setAdding(true)}><PlusIcon /> Add stock</Button>}
        </>}
      />
      <StockFilters config={config} search={search} onChange={setSearch} />
      {list.isError ? (
        <InlineError error={list.error} onRetry={() => list.refetch()} className="min-h-64" />
      ) : !list.data ? (
        <DataTableSkeleton widths={stockColumnWidths(config.fields, true)} />
      ) : (
        <div className={list.isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <DataTable
            columns={columns}
            rows={list.data.rows}
            getRowId={(r) => r.id}
            sort={{ key: q.sort, dir: q.dir }}
            onSort={(s) => setSearch({ sort: s.key as StockSearch['sort'], dir: s.dir, page: undefined })}
            empty={hasFilters ? 'No stock matches these filters.' : 'No stock yet. Add some or use bulk import.'}
          />
        </div>
      )}
      {list.data && <Pager page={q.page} pageSize={q.pageSize} total={list.data.total} onChange={(p) => setSearch(p)} />}
      {adding && <StockDialog open onOpenChange={(o) => !o && setAdding(false)} defaults={{ blockId: search.blockId, floorId: search.floorId, areaId: search.areaId }} />}
    </div>
  )
}
