// Pure parser for the original Torii_Stock_Inventory_Report.xlsx "Floor-Wise Reports" sheet. No DB access → unit-testable.
import * as XLSX from 'xlsx'

export interface LegacyRow {
  block: string; floor: string; area: string; areaKind: 'ROOM' | 'STAFF' | 'STORE'
  category: string; item: string; specification: string; quantity: number
  condition: string; assignee: string; issuedAt: Date | null; remarks: string
}

// ponytail: one-off migration map for this workbook's section headers; new data comes in via the runtime template, not this.
const SECTIONS: Record<string, { block: string; floor: string; area?: (loc: string) => string }> = {
  '1ST FLOOR TORII BLOCK': { block: 'Torii Block', floor: '1st Floor' },
  '1ST FLOOR TORII BLOCK - OUTDOOR INVENTORY': { block: 'Torii Block', floor: '1st Floor', area: () => 'Outdoor' },
  '1ST FLOOR TORII BLOCK - SEMINAR HALL': { block: 'Torii Block', floor: '1st Floor', area: () => 'Seminar Hall' },
  '2ND FLOOR BLOCK - STAFF CABIN': { block: 'Torii Block', floor: '2nd Floor', area: (l) => `Staff ${l}` },
  '2ND FLOOR BLOCK - OUTDOOR INVENTORY': { block: 'Torii Block', floor: '2nd Floor', area: () => 'Outdoor' },
  '2ND FLOOR BLOCK - HALL 206': { block: 'Torii Block', floor: '2nd Floor', area: () => 'Hall 206' },
  '2ND FLOOR EXAMINATION BLOCK': { block: 'Examination Block', floor: '2nd Floor', area: () => 'Exam Hall' },
  '3RD FLOOR EXAMINATION BLOCK': { block: 'Examination Block', floor: '3rd Floor', area: () => 'Exam Hall' },
  'STAFF USAGE': { block: 'General', floor: 'Staff Usage', area: () => 'Staff Assets' },
  'AVAILABLE STOCK': { block: 'General', floor: 'Store', area: () => 'Available Stock' },
}

const clean = (v: unknown) => {
  const s = String(v ?? '').trim()
  return s === '—' || s === '-' ? '' : s
}

export function parseLegacyDate(v: unknown): Date | null {
  if (v instanceof Date) return v
  const s = clean(v).replace(/(\d+)(st|nd|rd|th)/i, '$1').replace(/ocober/i, 'October')
  if (!s) return null
  const d = new Date(`${s} UTC`)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Free-text conditions become a short condition + the original text kept in remarks. */
export function normaliseCondition(raw: string): { condition: string; remarks: string } {
  if (!raw) return { condition: '', remarks: '' }
  if (/^good$/i.test(raw)) return { condition: 'Good', remarks: '' }
  if (/^damage(d)?$/i.test(raw)) return { condition: 'Damaged', remarks: '' }
  if (/damag/i.test(raw)) return { condition: 'Damaged', remarks: raw }
  return { condition: '', remarks: raw }
}

export function parseLegacyWorkbook(buf: Buffer | ArrayBuffer) {
  const wb = XLSX.read(buf, { cellDates: true })
  const sheet = wb.Sheets['Floor-Wise Reports']
  if (!sheet) throw new Error('Sheet "Floor-Wise Reports" not found')
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })
  const rows: LegacyRow[] = []
  const unknownSections: string[] = []
  let section: (typeof SECTIONS)[string] | undefined
  let grandTotal: number | null = null

  for (const r of grid.slice(1)) {
    const [c0, loc, type, name, spec, qty, cond, date] = r
    if (typeof c0 === 'string' && c0 && !loc && c0 !== 'Total') {
      section = SECTIONS[c0.trim().toUpperCase()]
      if (!section) unknownSections.push(c0)
      continue
    }
    if (clean(cond) === 'GRAND TOTAL') grandTotal = Number(qty)
    if (!section || !clean(loc) || !clean(type)) continue // blank + "Floor Total" rows
    const location = clean(loc)
    const isStore = /^available stock$/i.test(location) || section.floor === 'Store'
    const isStaff = section.floor === 'Staff Usage'
    const { condition, remarks } = normaliseCondition(clean(cond))
    rows.push({
      block: section.block,
      floor: section.floor,
      area: isStore ? 'Available Stock' : section.area ? section.area(location) : location,
      areaKind: isStaff ? 'STAFF' : isStore ? 'STORE' : 'ROOM',
      category: clean(type),
      item: clean(name) || clean(type),
      specification: clean(spec),
      quantity: Number(qty) || 0,
      condition, remarks,
      assignee: isStaff ? location : '',
      issuedAt: parseLegacyDate(date),
    })
  }
  const sum = rows.reduce((a, r) => a + r.quantity, 0)
  return { rows, sum, grandTotal, unknownSections }
}
