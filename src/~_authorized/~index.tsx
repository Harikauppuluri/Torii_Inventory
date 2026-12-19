import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { ArchiveIcon, BoxesIcon, CalendarRangeIcon, LayersIcon, UserRoundIcon } from 'lucide-react'
import { z } from 'zod'
import { Card } from '@/components/ui/card'
import { SegmentedControl, SegmentedControlItem } from '@/components/ui/segmented-control'
import { RadioGroupPrimitive, RadioPrimitive } from '@/components/ui/radio-group'
import { ChartCard, ChartSkeleton, fmtMonth } from '@/components/charts'
import { DateRangePicker, type RangePreset } from '@/components/date-picker'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/page-header'
import { Boundary } from '@/components/boundary'
import { StatCard, StatCardSkeleton, StatGrid } from '@/components/stat-card'
import { BreakdownSkeleton } from '@/components/breakdown'
import { StorageOverview } from '@/components/storage-usage'
import { useConfig } from '@/lib/config'
import { guard } from '@/lib/guard'
import { fmtNumber } from '@shared/format'
import { stockSummaryQuery, stockTrendsQuery, type StockSummary } from './~stock/stock.api'
import { CategoryChart, ConditionNow, ConditionTrendChart, IssuingTrendChart, MonthlyFlowChart, type TrendRange } from './dashboard-charts'
import { BlockCards } from './~locations/block-cards'

const RANGES = [6, 12, 24] as const
const YM = /^\d{4}-(0[1-9]|1[0-2])$/
type Search = { months?: 6 | 12 | 24; from?: string; to?: string }
/** A complete custom range wins; otherwise a preset (default 12 months). */
const toRange = (s: Search): TrendRange => (s.from && s.to && s.from <= s.to ? { from: s.from, to: s.to } : { months: s.months ?? 12 })
// Trends are monthly, so a picked date range covers the months it touches.
const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const monthStart = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1)
const monthEnd = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0)
const PRESETS: RangePreset[] = [
  { label: 'This year', range: () => ({ from: new Date(new Date().getFullYear(), 0, 1), to: new Date() }) },
  { label: 'Last year', range: () => ({ from: new Date(new Date().getFullYear() - 1, 0, 1), to: new Date(new Date().getFullYear() - 1, 11, 31) }) },
  { label: 'Last 3 years', range: () => ({ from: new Date(new Date().getFullYear() - 2, 0, 1), to: new Date() }) },
]

export const Route = createFileRoute('/_authorized/')({
  validateSearch: z.object({
    months: z.union([z.literal(6), z.literal(12), z.literal(24)]).optional().catch(undefined),
    from: z.string().regex(YM).optional().catch(undefined), // custom range, YYYY-MM inclusive
    to: z.string().regex(YM).optional().catch(undefined),
  }),
  beforeLoad: guard('stock.view'),
  loaderDeps: ({ search }) => toRange(search),
  // Prefetch without blocking: each section suspends on its own and shows its own skeleton.
  loader: ({ context, deps }) => {
    void context.queryClient.prefetchQuery(stockSummaryQuery())
    void context.queryClient.prefetchQuery(stockTrendsQuery(deps))
  },
  component: Dashboard,
})

const useSummary = () => useSuspenseQuery(stockSummaryQuery()).data

function sumByKind(s: StockSummary, areaKind: (id: string) => string | undefined, kind: string) {
  return s.areas.filter((a) => areaKind(a.key) === kind).reduce((n, a) => n + a.quantity, 0)
}

function Stats() {
  const s = useSummary()
  const c = useConfig()
  const kind = (id: string) => c.areaById.get(id)?.kind
  return (
    <StatGrid>
      <StatCard label="Total units" value={fmtNumber(s.quantity)} hint={`${fmtNumber(s.rows)} stock lines`} icon={<BoxesIcon />} />
      <StatCard label="Categories" value={fmtNumber(s.categories.length)} hint={`${fmtNumber(c.categories.length)} defined`} icon={<LayersIcon />} />
      <StatCard label={c.kindLabel('STORE')} value={fmtNumber(sumByKind(s, kind, 'STORE'))} hint="Available, not placed or issued" icon={<ArchiveIcon />} />
      <StatCard label={c.kindLabel('STAFF')} value={fmtNumber(sumByKind(s, kind, 'STAFF'))} hint="Held by people" icon={<UserRoundIcon />} />
    </StatGrid>
  )
}

function RangePicker({ search }: { search: Search }) {
  const navigate = Route.useNavigate()
  const range = toRange(search)
  const custom = !!range.from
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl aria-label="Time range"
        render={<RadioGroupPrimitive value={custom ? null : range.months} onValueChange={(v) => navigate({ search: { months: v as 6 | 12 | 24 }, replace: true })} />}>
        {RANGES.map((m) => <SegmentedControlItem key={m} render={<RadioPrimitive.Root value={m} />}>{m === 24 ? '2 years' : `${m} months`}</SegmentedControlItem>)}
      </SegmentedControl>
      <DateRangePicker
        value={custom ? { from: monthStart(range.from!), to: monthEnd(range.to!) } : undefined}
        max={new Date()}
        presets={PRESETS}
        onChange={(r) => navigate({ search: { from: ym(r.from), to: ym(r.to) }, replace: true })}
        trigger={
          <Button size="sm" variant={custom ? 'default' : 'outline'}>
            <CalendarRangeIcon />
            {custom ? (range.from === range.to ? fmtMonth(range.from!, true) : `${fmtMonth(range.from!, true)} – ${fmtMonth(range.to!, true)}`) : 'Custom range'}
          </Button>
        }
      />
      {custom && <Button size="sm" variant="ghost" onClick={() => navigate({ search: {}, replace: true })}>Clear</Button>}
    </div>
  )
}

function Dashboard() {
  const c = useConfig()
  const search = Route.useSearch()
  const range = toRange(search)
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description={`${c.settings.orgName} · live totals across every location`} />
      <Boundary className="min-h-[104px]" fallback={<StatGrid>{Array.from({ length: 4 }, (_, i) => <StatCardSkeleton key={i} />)}</StatGrid>}>
        <Stats />
      </Boundary>

      <section className="space-y-3" aria-labelledby="trends-h">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="trends-h" className="font-medium text-muted-foreground text-sm">Trends</h2>
          <RangePicker search={search} />
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          <ChartCard title={`Stock by ${c.label('condition').toLowerCase()}`} description="Units at the end of each month">
            <Boundary className="h-72" fallback={<ChartSkeleton />}><ConditionTrendChart range={range} /></Boundary>
          </ChartCard>
          <ChartCard title={`${c.kindLabel('STAFF')} vs ${c.kindLabel('STORE').toLowerCase()}`} description="Units at the end of each month">
            <Boundary className="h-72" fallback={<ChartSkeleton />}><IssuingTrendChart range={range} /></Boundary>
          </ChartCard>
          <ChartCard className="xl:col-span-2" title="Monthly activity" description="New stock added, issued to people, and removed each month (moves between areas excluded)">
            <Boundary className="h-72" fallback={<ChartSkeleton />}><MonthlyFlowChart range={range} /></Boundary>
          </ChartCard>
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-5">
        <ChartCard className="lg:col-span-3" title={`Units by ${c.label('category').toLowerCase()}`} description="Top 10, the rest grouped. Click a bar to see that stock.">
          <Boundary className="h-80" fallback={<ChartSkeleton height={300} />}><CategoryChart /></Boundary>
        </ChartCard>
        <ChartCard className="lg:col-span-2" title={`${c.label('condition')} right now`} description="Share of all units">
          <Boundary className="h-40" fallback={<BreakdownSkeleton rows={3} />}><ConditionNow /></Boundary>
        </ChartCard>
      </div>

      <section className="space-y-3">
        <h2 className="font-medium text-muted-foreground text-sm">{c.label('block')}s &amp; {c.label('floor').toLowerCase()}s</h2>
        <Boundary className="min-h-40" fallback={<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <Card key={i} className="h-48 p-4"><BreakdownSkeleton rows={3} /></Card>)}</div>}>
          <BlockCards />
        </Boundary>
      </section>

      <StorageOverview compact />
    </div>
  )
}
