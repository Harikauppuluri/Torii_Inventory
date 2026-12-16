import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query'
import { CalendarRangeIcon } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/page-header'
import { DataTable, DataTableSkeleton, Pager, type Column } from '@/components/data-table'
import { DateRangePicker, fromISODate, toISODate } from '@/components/date-picker'
import { FilterSelect } from '@/components/filter-select'
import { InlineError } from '@/components/boundary'
import { Truncated } from '@/components/truncated'
import { api, qs } from '@/lib/api'
import { guard } from '@/lib/guard'
import { useCan } from '@/stores/auth.store'
import { cn } from '@/lib/utils'
import { fmtDate, fmtDateTime, fmtNumber, fmtRelative } from '@shared/format'
import { usersQuery } from './~admin/admin.api'

interface ActivityRow { id: string; at: string; delta: number; reason: string; user: string; item: string; location: string; importJobId: string | null }
interface ActivityPage { rows: ActivityRow[]; total: number; page: number; pageSize: number }

const search = z.object({
  page: z.number().int().min(1).optional().catch(undefined),
  pageSize: z.number().int().min(1).max(100).optional().catch(undefined),
  userId: z.string().optional().catch(undefined),
  from: z.string().optional().catch(undefined), // YYYY-MM-DD
  to: z.string().optional().catch(undefined),
})
type Search = z.infer<typeof search>

const activityQuery = (s: Search) => queryOptions({
  queryKey: ['activity', s],
  queryFn: () => api<ActivityPage>(`/activity${qs({ page: s.page ?? 1, pageSize: s.pageSize ?? 20, userId: s.userId, from: s.from, to: s.to && `${s.to}T23:59:59` })}`),
  placeholderData: keepPreviousData,
})

export const Route = createFileRoute('/_authorized/activity')({
  validateSearch: search,
  beforeLoad: guard('audit.view'),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(activityQuery(deps)),
  pendingComponent: () => <DataTableSkeleton widths={[150, 140, undefined, 240, 96]} rows={10} />,
  component: ActivityPage,
})

const columns: Column<ActivityRow>[] = [
  { id: 'at', header: 'When', width: 150, cell: (r) => <span title={fmtDateTime(r.at)} className="block truncate">{fmtRelative(r.at)}</span> },
  { id: 'user', header: 'Who', width: 140, cell: (r) => r.user },
  { id: 'what', header: 'What', cell: (r) => <span className="flex min-w-0 flex-col"><Truncated className="font-medium">{r.item}</Truncated><Truncated className="text-muted-foreground text-xs">{r.reason}</Truncated></span> },
  { id: 'where', header: 'Where', width: 240, cell: (r) => r.location },
  { id: 'delta', header: 'Change', width: 96, align: 'right', cell: (r) => <span className={cn('num font-semibold', r.delta > 0 && 'text-success-foreground', r.delta < 0 && 'text-destructive-foreground')}>{r.delta > 0 ? '+' : ''}{fmtNumber(r.delta)}</span> },
]

function ActivityPage() {
  const s = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const list = useQuery(activityQuery(s))
  const canUsers = useCan('users.manage')
  const users = useQuery({ ...usersQuery, enabled: canUsers })
  const set = (patch: Partial<Search>) => navigate({ search: (x) => ({ ...x, page: undefined, ...patch }), replace: true })
  const hasRange = !!(s.from && s.to)
  return (
    <div className="space-y-4">
      <PageHeader title="Activity" description="Every change to stock: who, what, where and when." />
      <div className="flex flex-wrap items-center gap-2">
        {canUsers && (
          <FilterSelect label="People" value={s.userId} onChange={(userId) => set({ userId })} options={(users.data ?? []).map((u) => ({ value: u.id, label: u.name }))} className="w-48" />
        )}
        <DateRangePicker
          value={hasRange ? { from: fromISODate(s.from)!, to: fromISODate(s.to)! } : undefined}
          max={new Date()}
          onChange={(r) => set({ from: toISODate(r.from), to: toISODate(r.to) })}
          trigger={<Button size="sm" variant={hasRange ? 'default' : 'outline'}><CalendarRangeIcon />{hasRange ? `${fmtDate(s.from)} – ${fmtDate(s.to)}` : 'Any date'}</Button>}
        />
        {(hasRange || s.userId) && <Button size="sm" variant="ghost" onClick={() => navigate({ search: {}, replace: true })}>Clear</Button>}
      </div>
      {list.isError ? <InlineError error={list.error} onRetry={() => list.refetch()} className="min-h-64" />
        : !list.data ? <DataTableSkeleton widths={[150, 140, undefined, 240, 96]} rows={10} />
        : <div className={cn('transition-opacity', list.isPlaceholderData && 'opacity-60')}><DataTable columns={columns} rows={list.data.rows} getRowId={(r) => r.id} empty="No activity in this range." /></div>}
      {list.data && <Pager page={s.page ?? 1} pageSize={s.pageSize ?? 20} total={list.data.total} onChange={(p) => navigate({ search: (x) => ({ ...x, ...p }), replace: true })} />}
    </div>
  )
}
