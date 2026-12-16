import { useMemo } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { queryOptions, useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { EyeIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Logo } from '@/components/brand/logo'
import { Truncated } from '@/components/truncated'
import { Boundary, InlineError } from '@/components/boundary'
import { DataTable, DataTableSkeleton, Pager } from '@/components/data-table'
import { StatCard, StatCardSkeleton, StatGrid } from '@/components/stat-card'
import { ExportButton } from '@/components/export-button'
import { api } from '@/lib/api'
import { indexConfig, type AppConfig } from '@/lib/config'
import { cn } from '@/lib/utils'
import { fmtDate, fmtNumber, setLocale } from '@shared/format'
import { stockListQuery, stockSummaryQuery } from '@/~_authorized/~stock/stock.api'
import { stockSearchSchema, withDefaults, type StockSearch } from '@/~_authorized/~stock/stock.search'
import { buildStockColumns, stockColumnWidths } from '@/~_authorized/~stock/stock-columns'
import { StockFilters } from '@/~_authorized/~stock/stock-filters'

type ShareConfig = AppConfig & { link: { name: string; expiresAt: string | null } }

const shareQuery = (token: string) => queryOptions({
  queryKey: ['share', token],
  queryFn: async () => {
    const c = await api<ShareConfig>(`/public/${token}`)
    setLocale(c.settings.locale)
    return c
  },
  staleTime: 5 * 60_000,
})

/** Public, read-only, scoped: the server clamps every query to this link and strips hidden fields. */
export const Route = createFileRoute('/_unauthorized/share/$token')({
  validateSearch: stockSearchSchema,
  loaderDeps: ({ search }) => withDefaults(search),
  loader: async ({ context, params, deps }) => {
    await context.queryClient.ensureQueryData(shareQuery(params.token))
    void context.queryClient.prefetchQuery(stockListQuery(deps, `/public/${params.token}/stock`))
  },
  component: SharePage,
})

function Summary({ base }: { base: string }) {
  const s = useSuspenseQuery(stockSummaryQuery({}, base)).data
  return (
    <StatGrid>
      <StatCard label="Total units" value={fmtNumber(s.quantity)} />
      <StatCard label="Stock lines" value={fmtNumber(s.rows)} />
      <StatCard label="Locations" value={fmtNumber(s.areas.length)} />
      <StatCard label="Categories" value={fmtNumber(s.categories.length)} />
    </StatGrid>
  )
}

function SharePage() {
  const { token } = Route.useParams()
  const search = Route.useSearch()
  const q = withDefaults(search)
  const navigate = useNavigate({ from: Route.fullPath })
  const { data } = useSuspenseQuery(shareQuery(token))
  const config = useMemo(() => ({ ...data, ...indexConfig(data) }), [data])
  const base = `/public/${token}/stock`
  const list = useQuery(stockListQuery(q, base))
  const setSearch = (patch: Partial<StockSearch>) => navigate({ search: (s) => ({ ...s, ...patch }), replace: true })
  const columns = buildStockColumns(config)
  const hasFilters = !!(search.q || search.blockId || search.floorId || search.areaId || search.categoryId || search.condition)

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 md:px-6">
          <Logo />
          <div className="min-w-0 flex-1 leading-tight">
            <Truncated className="font-semibold">{data.settings.orgName}</Truncated>
            <Truncated className="text-muted-foreground text-xs">{data.link.name}</Truncated>
          </div>
          <Badge variant="outline" className="shrink-0"><EyeIcon /> View only</Badge>
          {data.link.expiresAt && <span className="hidden shrink-0 text-muted-foreground text-xs sm:inline">Until {fmtDate(data.link.expiresAt)}</span>}
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-5 p-4 md:p-6">
        <Boundary fallback={<StatGrid>{Array.from({ length: 4 }, (_, i) => <StatCardSkeleton key={i} />)}</StatGrid>}>
          <Summary base={base} />
        </Boundary>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <StockFilters config={config} search={search} onChange={setSearch} />
          <ExportButton config={data} filters={q} base={base} hasFilters={hasFilters} />
        </div>
        {list.isError ? <InlineError error={list.error} onRetry={() => list.refetch()} className="min-h-64" />
          : !list.data ? <DataTableSkeleton widths={stockColumnWidths(data.fields, false)} />
          : (
            <div className={cn('transition-opacity', list.isPlaceholderData && 'opacity-60')}>
              <DataTable columns={columns} rows={list.data.rows} getRowId={(r) => r.id}
                sort={{ key: q.sort, dir: q.dir }} onSort={(s) => setSearch({ sort: s.key as StockSearch['sort'], dir: s.dir, page: undefined })}
                empty="Nothing matches." />
            </div>
          )}
        {list.data && <Pager page={q.page} pageSize={q.pageSize} total={list.data.total} onChange={(p) => setSearch(p)} />}
      </main>
    </div>
  )
}
