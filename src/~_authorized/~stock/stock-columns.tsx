import { useState, type ReactNode } from 'react'
import { StockImage } from '@/components/stock-image'
import { useCan } from '@/stores/auth.store'
import { StockPreview } from './stock-preview'
import { Badge } from '@/components/ui/badge'
import { Truncated } from '@/components/truncated'
import type { Column } from '@/components/data-table'
import type { FieldDTO } from '@/lib/config'
import { fmtDate, fmtNumber } from '@shared/format'
import type { StockRow } from './stock.api'
import type { Status } from '@shared/schemas'

// Column widths per core key; custom fields share a default. Fixed widths = symmetric, predictable table.
const WIDTH: Record<string, number> = {
  image: 76,
  block: 130, floor: 110, area: 160, category: 150, item: 220, specification: 200,
  quantity: 96, condition: 120, assignee: 150, issuedAt: 120, remarks: 200,
}

/** What the columns need from config: labels, the admin-set status of each condition, and area-type names. */
export interface ColumnContext {
  fields: FieldDTO[]
  statusOf: (condition: string) => Status | undefined
  kindLabel: (kind: 'ROOM' | 'STORE' | 'STAFF') => string
}

const BADGE: Record<Status, 'success' | 'warning' | 'error' | 'secondary'> = { good: 'success', warning: 'warning', critical: 'error', neutral: 'secondary' }
export function ConditionBadge({ value, status }: { value?: string; status?: Status }) {
  if (!value) return <span className="text-muted-foreground">—</span>
  return <Badge variant={status ? BADGE[status] : 'secondary'} className="max-w-full"><span className="truncate">{value}</span></Badge>
}

function customCell(f: FieldDTO, v: unknown): ReactNode {
  if (v === undefined || v === null || v === '') return '—'
  if (f.type === 'number') return fmtNumber(Number(v))
  if (f.type === 'date') return fmtDate(String(v))
  return String(v)
}

/** Thumbnail that opens the item preview. Editing in the preview only for users with stock.edit. */
function ImageCell({ row, ctx }: { row: StockRow; ctx: ColumnContext }) {
  const [open, setOpen] = useState(false)
  const editable = useCan('stock.edit')
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Preview ${row.item.name}`}
        className="block rounded-md outline-none ring-offset-1 ring-offset-background hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-ring">
        <StockImage url={row.imageUrl} alt={row.item.name} className="size-9" />
      </button>
      {open && <StockPreview row={row} ctx={ctx} editable={editable} onClose={() => setOpen(false)} />}
    </>
  )
}

function cellFor(f: FieldDTO, r: StockRow, ctx: ColumnContext): ReactNode {
  switch (f.key) {
    case 'image': return <ImageCell row={r} ctx={ctx} />
    case 'block': return r.block.name
    case 'floor': return r.floor.name
    case 'area':
      return (
        <span className="flex min-w-0 items-center gap-1.5">
          <Truncated>{r.area.name}</Truncated>
          {r.area.kind !== 'ROOM' && <Badge variant="outline" size="sm" className="shrink-0">{ctx.kindLabel(r.area.kind)}</Badge>}
        </span>
      )
    case 'category': return r.category.name
    case 'item': return <Truncated className="font-medium">{r.item.name}</Truncated>
    case 'specification': return r.specification ?? ''
    case 'quantity': return fmtNumber(r.quantity)
    case 'condition': return <ConditionBadge value={r.condition} status={ctx.statusOf(r.condition ?? '')} />
    case 'assignee': return r.assignee ?? ''
    case 'issuedAt': return fmtDate(r.issuedAt as unknown as string)
    case 'remarks': return r.remarks ?? ''
    default: return customCell(f, r.extra?.[f.key])
  }
}

const SORT: Record<string, string> = { item: 'item', category: 'category', area: 'area', quantity: 'quantity' }

/** Columns come from Admin → Fields (showInTable + order + label). Nothing is hard-coded here but how each core key renders. */
export function buildStockColumns(
  ctx: ColumnContext,
  opts: { actions?: (row: StockRow) => ReactNode; fields?: FieldDTO[] } = {},
): Column<StockRow>[] {
  const cols: Column<StockRow>[] = (opts.fields ?? ctx.fields)
    .filter((f) => f.showInTable)
    .map((f) => ({
      id: f.key,
      header: f.label,
      width: WIDTH[f.key] ?? 140,
      align: f.key === 'quantity' || f.type === 'number' ? 'right' : 'left',
      sortKey: SORT[f.key],
      cell: (r) => cellFor(f, r, ctx),
    }))
  if (opts.actions) cols.push({ id: '__actions', header: <span className="sr-only">Actions</span>, width: 60, align: 'right', cell: opts.actions })
  return cols
}

export const stockColumnWidths = (fields: FieldDTO[], withActions: boolean) =>
  [...fields.filter((f) => f.showInTable).map((f) => WIDTH[f.key] ?? 140), ...(withActions ? [56] : [])]
