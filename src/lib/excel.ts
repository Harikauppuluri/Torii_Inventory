// Browser-side Excel: template, export and backup are built here, so files never hit Vercel's 4.5 MB request cap.
// SheetJS is loaded on demand to keep it out of the main bundle.
import type { WorkBook, WorkSheet } from 'xlsx'
import type { StockQuery } from '@shared/schemas'
import { isCoreKey } from '@shared/fields'
import { api, qs } from './api'
import type { AppConfig, FieldDTO } from './config'
import type { StockPage, StockRow } from '@/~_authorized/~stock/stock.api'

const xlsx = () => import('xlsx')

/** The value a field shows in a spreadsheet cell. Same mapping for export and backup, so exports re-import cleanly. */
export function cellValue(f: FieldDTO, r: StockRow): string | number | Date | null {
  switch (f.key) {
    case 'block': return r.block.name
    case 'floor': return r.floor.name
    case 'area': return r.area.name
    case 'category': return r.category.name
    case 'item': return r.item.name
    case 'specification': return r.specification ?? ''
    case 'quantity': return r.quantity
    case 'condition': return r.condition ?? ''
    case 'assignee': return r.assignee ?? ''
    case 'issuedAt': return r.issuedAt ? new Date(r.issuedAt as unknown as string) : null
    case 'remarks': return r.remarks ?? ''
    case 'image': return r.imageUrl ?? ''
    default: {
      const v = r.extra?.[f.key]
      if (v === undefined || v === null) return null
      return f.type === 'date' ? new Date(String(v)) : (v as string | number)
    }
  }
}

function sized(XLSX: typeof import('xlsx'), rows: unknown[][]): WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows, { cellDates: true })
  ws['!cols'] = (rows[0] ?? []).map((_, c) => ({ wch: Math.min(48, Math.max(10, ...rows.slice(0, 200).map((r) => String(r[c] ?? '').length + 2))) }))
  return ws
}

async function download(wb: WorkBook, name: string) {
  const XLSX = await xlsx()
  XLSX.writeFile(wb, name, { compression: true })
}

/** Page through the list endpoint (1,000 rows per request) with the same filters as the table. */
export async function fetchAllStock(q: Partial<StockQuery>, base = '/stock', onProgress?: (done: number, total: number) => void) {
  const rows: StockRow[] = []
  for (let page = 1; ; page++) {
    const r = await api<StockPage>(`${base}${qs({ ...q, page, pageSize: 1000, sort: 'item', dir: 'asc' })}`)
    rows.push(...r.rows)
    onProgress?.(rows.length, r.total)
    if (rows.length >= r.total || !r.rows.length) return rows
  }
}

const stamp = () => new Date().toISOString().slice(0, 10)
const slug = (s: string) => s.replace(/[^\w-]+/g, '_')

export async function exportStock(config: Pick<AppConfig, 'fields' | 'settings'>, rows: StockRow[], fileLabel = 'stock') {
  const XLSX = await xlsx()
  const fields = config.fields
  const wb = XLSX.utils.book_new()

  // 1. Row level, columns + labels from field config.
  XLSX.utils.book_append_sheet(wb, sized(XLSX, [fields.map((f) => f.label), ...rows.map((r) => fields.map((f) => cellValue(f, r)))]), 'Stock')

  // 2. Item × area pivot (what the old "Item-Wise" sheet showed), computed instead of stored.
  const areaKey = (r: StockRow) => `${r.block.name} · ${r.floor.name} · ${r.area.name}`
  const areas = [...new Set(rows.map(areaKey))].sort()
  const items = new Map<string, { cat: string; item: string; spec: string; by: Map<string, number>; total: number }>()
  for (const r of rows) {
    const k = `${r.category.name}\u0000${r.item.name}\u0000${r.specification ?? ''}`
    const e = items.get(k) ?? { cat: r.category.name, item: r.item.name, spec: r.specification ?? '', by: new Map(), total: 0 }
    e.by.set(areaKey(r), (e.by.get(areaKey(r)) ?? 0) + r.quantity)
    e.total += r.quantity
    items.set(k, e)
  }
  const label = (k: string, d: string) => fields.find((f) => f.key === k)?.label ?? d
  const pivot = [
    [label('category', 'Category'), label('item', 'Item'), label('specification', 'Specification'), 'Total', ...areas],
    ...[...items.values()].sort((a, b) => a.cat.localeCompare(b.cat) || a.item.localeCompare(b.item))
      .map((e) => [e.cat, e.item, e.spec, e.total, ...areas.map((a) => e.by.get(a) ?? null)]),
  ]
  XLSX.utils.book_append_sheet(wb, sized(XLSX, pivot), 'By Location')

  // 3. Totals.
  const group = (key: (r: StockRow) => string) => {
    const m = new Map<string, { lines: number; qty: number }>()
    for (const r of rows) { const g = m.get(key(r)) ?? { lines: 0, qty: 0 }; g.lines++; g.qty += r.quantity; m.set(key(r), g) }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, v.lines, v.qty])
  }
  const total = rows.reduce((a, r) => a + r.quantity, 0)
  const summary = [
    [config.settings.orgName, `Exported ${new Date().toLocaleString()}`],
    [],
    ['Total quantity', total], ['Stock lines', rows.length],
    [], [label('block', 'Block'), 'Lines', 'Quantity'], ...group((r) => r.block.name),
    [], [`${label('block', 'Block')} · ${label('floor', 'Floor')}`, 'Lines', 'Quantity'], ...group((r) => `${r.block.name} · ${r.floor.name}`),
    [], [label('category', 'Category'), 'Lines', 'Quantity'], ...group((r) => r.category.name),
  ]
  XLSX.utils.book_append_sheet(wb, sized(XLSX, summary), 'Summary')
  await download(wb, `${slug(config.settings.orgName)}_${slug(fileLabel)}_${stamp()}.xlsx`)
}

/** Template generated from the live field config: nothing about its shape is fixed in code. */
export async function downloadTemplate(config: AppConfig) {
  const XLSX = await xlsx()
  const fields = config.fields.filter((f) => f.inTemplate)
  const wb = XLSX.utils.book_new()
  const example = fields.map((f) => {
    const b = config.locations[0]; const fl = b?.floors[0]; const a = fl?.areas[0]
    switch (f.key) {
      case 'block': return b?.name ?? 'Main Block'
      case 'floor': return fl?.name ?? 'Ground Floor'
      case 'area': return a?.name ?? 'Room 1'
      case 'category': return config.categories[0]?.name ?? 'Chairs'
      case 'item': return 'Example item (delete this row)'
      case 'quantity': return 1
      default: return f.type === 'select' ? f.options[0] ?? '' : f.type === 'number' ? 0 : ''
    }
  })
  const data = sized(XLSX, [fields.map((f) => f.label), example])
  XLSX.utils.book_append_sheet(wb, data, 'Data')

  // Current names for reference, so people type existing values instead of near-duplicates.
  const paths = config.locations.flatMap((b) => b.floors.flatMap((f) => f.areas.map((a) => [b.name, f.name, a.name])))
  const lists: unknown[][] = [[labelOf(fields, 'block'), labelOf(fields, 'floor'), labelOf(fields, 'area'), '', labelOf(fields, 'category'), ...fields.filter((f) => f.type === 'select').map((f) => f.label)]]
  const selects = fields.filter((f) => f.type === 'select')
  const n = Math.max(paths.length, config.categories.length, ...selects.map((f) => f.options.length))
  for (let i = 0; i < n; i++) lists.push([...(paths[i] ?? ['', '', '']), '', config.categories[i]?.name ?? '', ...selects.map((f) => f.options[i] ?? '')])
  XLSX.utils.book_append_sheet(wb, sized(XLSX, lists), 'Lists')

  const help = [
    ['Column', 'Required', 'Type', 'Notes'],
    ...fields.map((f) => [f.label, f.required ? 'Yes' : 'No', f.type, f.type === 'select' ? `One of: ${f.options.join(', ')}` : f.type === 'date' ? 'A date, e.g. 2026-12-31' : f.type === 'number' ? 'Whole number, 0 or more' : isCoreKey(f.key) ? '' : 'Custom field']),
    [],
    ['Fill the "Data" sheet: one row per item per place. Keep the header row as it is.'],
    ['Names are matched without regard to case. New places and categories can be created during import if you allow it.'],
  ]
  XLSX.utils.book_append_sheet(wb, sized(XLSX, help), 'Help')
  await download(wb, `${slug(config.settings.orgName)}_import_template.xlsx`)
}

const labelOf = (fields: FieldDTO[], key: string) => fields.find((f) => f.key === key)?.label ?? key

/** Full backup: every stock row in template layout (re-importable) plus the location and category lists. */
export async function downloadBackup(config: AppConfig) {
  const XLSX = await xlsx()
  const rows = await fetchAllStock({})
  const tpl = config.fields.filter((f) => f.inTemplate)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sized(XLSX, [tpl.map((f) => f.label), ...rows.map((r) => tpl.map((f) => cellValue(f, r)))]), 'Data')
  XLSX.utils.book_append_sheet(wb, sized(XLSX, [
    ['Block', 'Floor', 'Area', 'Area type', 'Active'],
    ...config.locations.flatMap((b) => b.floors.flatMap((f) => f.areas.map((a) => [b.name, f.name, a.name, a.kind, a.active && f.active && b.active ? 'Yes' : 'No']))),
  ]), 'Locations')
  XLSX.utils.book_append_sheet(wb, sized(XLSX, [['Category', 'Active'], ...config.categories.map((c) => [c.name, c.active ? 'Yes' : 'No'])]), 'Categories')
  XLSX.utils.book_append_sheet(wb, sized(XLSX, [
    ['Key', 'Label', 'Type', 'Required', 'Options', 'In table', 'In template', 'Sensitive'],
    ...config.fields.map((f) => [f.key, f.label, f.type, f.required, f.options.join(', '), f.showInTable, f.inTemplate, f.sensitive]),
  ]), 'Fields')
  await download(wb, `${slug(config.settings.orgName)}_backup_${stamp()}.xlsx`)
}

export type { WorkBook }
