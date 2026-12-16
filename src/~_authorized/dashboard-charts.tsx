import { useMemo } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Tooltip as UiTooltip, TooltipPopup, TooltipTrigger } from '@/components/ui/tooltip'
import { ChartTooltip, Legend, axis, conditionColor, conditionLabel, fmtMonth, grid, statusRank } from '@/components/charts'
import { useConfig } from '@/lib/config'
import { fmtNumber } from '@shared/format'
import { stockSummaryQuery, stockTrendsQuery } from './~stock/stock.api'

const yTick = (v: number) => new Intl.NumberFormat(undefined, { notation: 'compact' }).format(v)

function useConditionColors() {
  const c = useConfig()
  return {
    order: (keys: string[]) => [...keys].sort((a, b) => statusRank(c.statusOf(a), !a) - statusRank(c.statusOf(b), !b) || a.localeCompare(b)),
    colors: (keys: string[]) => { let other = 0; return keys.map((k) => conditionColor(c.statusOf(k), !k, c.statusOf(k) || !k ? 0 : other++)) },
  }
}

/** Stacked area: total stock per month split by condition. Shows growth and the good/damaged mix together. */
export type TrendRange = { months?: number; from?: string; to?: string }

export function ConditionTrendChart({ range }: { range: TrendRange }) {
  const t = useSuspenseQuery(stockTrendsQuery(range)).data
  const cc = useConditionColors()
  const keys = cc.order(Object.keys(t.byCondition).filter((k) => t.byCondition[k].some(Boolean)))
  const data = t.months.map((m, i) => ({ m, ...Object.fromEntries(keys.map((k) => [conditionLabel(k), t.byCondition[k][i]])) }))
  const last = t.months.length - 1
  const colors = cc.colors(keys)
  return (
    <div className="space-y-3">
      <Legend items={keys.map((k, i) => ({ label: conditionLabel(k), color: colors[i], value: t.byCondition[k][last] }))} />
      <div className="h-60">
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid {...grid} />
            <XAxis dataKey="m" tickFormatter={(m) => fmtMonth(m)} {...axis} interval="preserveStartEnd" minTickGap={16} />
            <YAxis tickFormatter={yTick} {...axis} width={44} />
            <Tooltip content={<ChartTooltip labelFormatter={(m) => fmtMonth(m, true)} />} cursor={{ stroke: 'var(--chart-axis)', strokeDasharray: '3 3' }} />
            {keys.map((k, i) => (
              <Area key={k} type="linear" dataKey={conditionLabel(k)} stackId="c" stroke="var(--card)" strokeWidth={2} fill={colors[i]} fillOpacity={0.9} isAnimationActive={false} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

/** Two lines on one axis (same unit): what is issued to people vs what sits in the store. */
export function IssuingTrendChart({ range }: { range: TrendRange }) {
  const t = useSuspenseQuery(stockTrendsQuery(range)).data
  const c = useConfig()
  const issued = c.kindLabel('STAFF')
  const store = c.kindLabel('STORE')
  const data = t.months.map((m, i) => ({ m, [issued]: t.staff[i], [store]: t.store[i], Added: t.added[i] }))
  const last = t.months.length - 1
  const noKinds = !c.locations.some((b) => b.floors.some((f) => f.areas.some((a) => a.kind !== 'ROOM')))
  return (
    <div className="space-y-3">
      <Legend items={[
        { label: issued, color: 'var(--series-2)', value: t.staff[last] },
        { label: store, color: 'var(--series-1)', value: t.store[last] },
      ]} />
      <div className="h-60">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid {...grid} />
            <XAxis dataKey="m" tickFormatter={(m) => fmtMonth(m)} {...axis} interval="preserveStartEnd" minTickGap={16} />
            <YAxis tickFormatter={yTick} {...axis} width={44} allowDecimals={false} />
            <Tooltip content={<ChartTooltip labelFormatter={(m) => fmtMonth(m, true)} />} cursor={{ stroke: 'var(--chart-axis)', strokeDasharray: '3 3' }} />
            <Line type="linear" dataKey={issued} stroke="var(--series-2)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} isAnimationActive={false} />
            <Line type="linear" dataKey={store} stroke="var(--series-1)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {noKinds && <p className="text-muted-foreground text-xs">Mark areas as "Staff" or "Store" in Admin → Locations to track these.</p>}
    </div>
  )
}

/** Part-to-whole right now: one 100% bar (status colours) + a labelled breakdown. Clicking filters the stock list. */
export function ConditionNow() {
  const s = useSuspenseQuery(stockSummaryQuery()).data
  const navigate = useNavigate()
  const cc = useConditionColors()
  const rows = cc.order(s.conditions.map((c) => c.key)).map((k) => s.conditions.find((c) => c.key === k)!).filter((r) => r.quantity > 0)
  const colors = cc.colors(rows.map((r) => r.key))
  const items = rows.map((r, i) => ({ ...r, color: colors[i], pct: s.quantity ? r.quantity / s.quantity : 0 }))
  const pct = (n: number) => new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: n < 0.1 ? 1 : 0 }).format(n)
  return (
    <div className="space-y-4">
      <div className="flex h-4 w-full gap-0.5 overflow-hidden rounded-md" role="img" aria-label={items.map((i) => `${conditionLabel(i.key)} ${pct(i.pct)}`).join(', ')}>
        {items.map((i) => (
          <UiTooltip key={i.key}>
            <TooltipTrigger render={<span className="h-full min-w-1 first:rounded-s-md last:rounded-e-md" style={{ width: `${i.pct * 100}%`, background: i.color }} />} />
            <TooltipPopup>{conditionLabel(i.key)}: {fmtNumber(i.quantity)} ({pct(i.pct)})</TooltipPopup>
          </UiTooltip>
        ))}
      </div>
      <ul className="divide-y text-sm">
        {items.map((i) => (
          <li key={i.key}>
            <button
              type="button"
              disabled={!i.key}
              onClick={() => navigate({ to: '/stock', search: { condition: i.key } })}
              className="flex h-9 w-full items-center gap-2 rounded px-1 text-left enabled:hover:bg-accent disabled:cursor-default"
            >
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: i.color }} aria-hidden />
              <span className="flex-1 truncate">{conditionLabel(i.key)}</span>
              <span className="num w-14 text-right text-muted-foreground">{pct(i.pct)}</span>
              <span className="num w-14 text-right font-medium">{fmtNumber(i.quantity)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Ranked horizontal bars (readable for long names), top 10 + "Other" so the chart never becomes a list. */
export function CategoryChart() {
  const s = useSuspenseQuery(stockSummaryQuery()).data
  const c = useConfig()
  const navigate = useNavigate()
  const data = useMemo(() => {
    const sorted = s.categories.map((x) => ({ id: x.key, name: c.categoryById.get(x.key)?.name ?? 'Unknown', value: x.quantity })).sort((a, b) => b.value - a.value)
    const top = sorted.slice(0, 10)
    const rest = sorted.slice(10).reduce((n, x) => n + x.value, 0)
    return rest ? [...top, { id: '', name: `Other (${sorted.length - 10})`, value: rest }] : top
  }, [s, c.categoryById])
  return (
    <div style={{ height: data.length * 30 + 8 }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, left: 0, bottom: 0 }} barCategoryGap={6}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={150} {...axis} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--accent)' }} />
          <Bar dataKey="value" name="Units" fill="var(--series-2)" radius={[0, 4, 4, 0]} isAnimationActive={false} cursor="pointer"
            onClick={(d: { payload?: { id: string } }) => d.payload?.id && navigate({ to: '/stock', search: { categoryId: d.payload.id } })}>
            <LabelList dataKey="value" position="right" formatter={(v: unknown) => fmtNumber(Number(v))} className="fill-foreground" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Grouped bars per month: new stock added, issued to people, removed. Moves between areas are excluded. */
export function MonthlyFlowChart({ range }: { range: TrendRange }) {
  const t = useSuspenseQuery(stockTrendsQuery(range)).data
  const series = [
    { key: 'Added', color: 'var(--series-1)', values: t.added },
    { key: 'Issued', color: 'var(--series-2)', values: t.issued },
    { key: 'Removed', color: 'var(--series-3)', values: t.removed },
  ]
  const data = t.months.map((m, i) => ({ m, ...Object.fromEntries(series.map((s) => [s.key, s.values[i]])) }))
  return (
    <div className="space-y-3">
      <Legend items={series.map((s) => ({ label: s.key, color: s.color, value: s.values.reduce((a, b) => a + b, 0) }))} />
      <div className="h-60">
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 4, right: 8, left: -8, bottom: 0 }} barGap={2} barCategoryGap="20%">
            <CartesianGrid {...grid} />
            <XAxis dataKey="m" tickFormatter={(m) => fmtMonth(m)} {...axis} interval="preserveStartEnd" minTickGap={16} />
            <YAxis tickFormatter={yTick} {...axis} width={44} allowDecimals={false} />
            <Tooltip content={<ChartTooltip labelFormatter={(m) => fmtMonth(m, true)} />} cursor={{ fill: 'var(--accent)' }} />
            {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
