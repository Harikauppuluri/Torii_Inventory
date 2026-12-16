import type { ReactNode } from 'react'
import { ArrowDownIcon, ArrowUpIcon, ChevronLeftIcon, ChevronRightIcon, ChevronsUpDownIcon } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select'
import { fmtNumber } from '@shared/format'
import { cn } from '@/lib/utils'
import { Truncated } from './truncated'

export interface Column<T> {
  id: string
  header: ReactNode
  /** Fixed width (px or CSS). Fixed layout keeps columns even: long text ellipsizes instead of pushing others. */
  width?: number | string
  align?: 'left' | 'right' | 'center'
  sortKey?: string
  cell: (row: T) => ReactNode
}

export interface SortState { key: string; dir: 'asc' | 'desc' }

const alignCls = { left: 'text-left', right: 'text-right', center: 'text-center' }

// Action columns (id "actions"/"__actions") stick to the right edge so they stay reachable when the table scrolls sideways.
const isSticky = (id: string) => id === 'actions' || id === '__actions'
const stickyCls = 'sticky right-0 z-[1] bg-card shadow-[-8px_0_8px_-8px_rgb(0_0_0/0.12)]'

/** Flexible (width-less) columns get at least 200px; past that the table scrolls sideways instead of collapsing a column. */
const minTableWidth = (widths: (number | string | undefined)[]) =>
  widths.reduce<number>((n, w) => n + (typeof w === 'number' ? w : 200), 0)

function Cell({ value }: { value: ReactNode }) {
  // Plain text gets ellipsis + hover reveal automatically; rich cells render as-is.
  return typeof value === 'string' || typeof value === 'number' ? <Truncated>{value === '' ? '—' : value}</Truncated> : <>{value}</>
}

export function DataTable<T>({
  columns, rows, getRowId, sort, onSort, empty, className,
}: {
  columns: Column<T>[]; rows: T[]; getRowId: (r: T) => string
  sort?: SortState; onSort?: (s: SortState) => void; empty?: ReactNode; className?: string
}) {
  return (
    <div className={cn('overflow-hidden rounded-xl border bg-card', className)}>
      <Table className="table-fixed" style={{ minWidth: minTableWidth(columns.map((c) => c.width)) }}>
        <colgroup>{columns.map((c) => <col key={c.id} style={{ width: c.width }} />)}</colgroup>
        <TableHeader className="bg-muted/40">
          <TableRow>
            {columns.map((c) => {
              const active = sort?.key === c.sortKey
              const Icon = !active || !sort ? ChevronsUpDownIcon : sort.dir === 'asc' ? ArrowUpIcon : ArrowDownIcon
              return (
                <TableHead key={c.id} className={cn(alignCls[c.align ?? 'left'], isSticky(c.id) && stickyCls)} aria-sort={active && sort ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.sortKey && onSort ? (
                    <button
                      type="button"
                      className={cn('inline-flex max-w-full items-center gap-1 rounded hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', active && 'text-foreground', c.align === 'right' && 'flex-row-reverse')}
                      onClick={() => onSort({ key: c.sortKey!, dir: active && sort?.dir === 'asc' ? 'desc' : 'asc' })}
                    >
                      <span className="truncate">{c.header}</span>
                      <Icon className={cn('size-3.5 shrink-0', !active && 'opacity-40')} />
                    </button>
                  ) : (
                    <span className="block truncate">{c.header}</span>
                  )}
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-40 text-center text-muted-foreground">{empty ?? 'No results'}</TableCell>
            </TableRow>
          ) : (
            rows.map((r) => (
              <TableRow key={getRowId(r)} className="h-11">
                {columns.map((c) => (
                  <TableCell key={c.id} className={cn('overflow-hidden', alignCls[c.align ?? 'left'], c.align === 'right' && 'num', isSticky(c.id) && cn(stickyCls, 'overflow-visible'))}>
                    <Cell value={c.cell(r)} />
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}

/** Same column widths as the real table, so nothing jumps when data arrives. */
export function DataTableSkeleton({ widths, rows = 8 }: { widths: (number | string | undefined)[]; rows?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card" aria-busy="true" aria-label="Loading">
      <Table className="table-fixed" style={{ minWidth: minTableWidth(widths) }}>
        <colgroup>{widths.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
        <TableHeader className="bg-muted/40">
          <TableRow>{widths.map((_, i) => <TableHead key={i}><Skeleton className="h-3.5 w-16" /></TableHead>)}</TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }, (_, r) => (
            <TableRow key={r} className="h-11">
              {widths.map((_, i) => <TableCell key={i}><Skeleton className={cn('h-4', i % 3 === 0 ? 'w-4/5' : 'w-1/2')} /></TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

const SIZES = [10, 25, 50, 100]
export function Pager({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: { page?: number; pageSize?: number }) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(page * pageSize, total)
  const sizeItems = SIZES.map((s) => ({ label: `${s} / page`, value: s }))
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-muted-foreground text-sm">
      <span className="num">{fmtNumber(from)}–{fmtNumber(to)} of {fmtNumber(total)}</span>
      <div className="flex items-center gap-2">
        <Select items={sizeItems} value={pageSize} onValueChange={(v) => onChange({ pageSize: Number(v), page: 1 })}>
          <SelectTrigger size="sm" className="w-32"><SelectValue /></SelectTrigger>
          <SelectPopup>{sizeItems.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectPopup>
        </Select>
        <Button size="icon-sm" variant="outline" aria-label="Previous page" disabled={page <= 1} onClick={() => onChange({ page: page - 1 })}><ChevronLeftIcon /></Button>
        <span className="num min-w-16 text-center">{fmtNumber(page)} / {fmtNumber(pages)}</span>
        <Button size="icon-sm" variant="outline" aria-label="Next page" disabled={page >= pages} onClick={() => onChange({ page: page + 1 })}><ChevronRightIcon /></Button>
      </div>
    </div>
  )
}
