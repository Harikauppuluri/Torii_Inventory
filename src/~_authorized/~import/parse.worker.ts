/// <reference lib="webworker" />
// Parses the workbook off the main thread and validates each row with the same zod schema the server uses.
import * as XLSX from 'xlsx'
import { buildRowSchema, mapHeaders, type FieldDefDTO } from '@shared/fields'

export interface ParsedRow { index: number; excelRow: number; data: Record<string, unknown>; errors: string[] }
export interface ParseResult {
  sheet: string; headers: string[]; mapped: (string | null)[]; missing: string[]; unknown: string[]
  rows: ParsedRow[]; valid: number; invalid: number
}

self.onmessage = async (e: MessageEvent<{ file: ArrayBuffer; fields: FieldDefDTO[] }>) => {
  try {
    const { file, fields } = e.data
    const wb = XLSX.read(file, { cellDates: true })
    // Prefer a sheet called "Data" (our template), else the first sheet.
    const sheet = wb.SheetNames.find((n) => n.toLowerCase() === 'data') ?? wb.SheetNames[0]
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheet], { header: 1, defval: '', blankrows: false })
    const headers = (grid[0] ?? []).map((h) => String(h ?? '').trim())
    const templateFields = fields.filter((f) => f.inTemplate)
    const mapped = mapHeaders(headers, templateFields)
    const missing = templateFields.filter((f) => f.required && !mapped.includes(f.key)).map((f) => f.label)
    const unknown = headers.filter((h, i) => h && !mapped[i])
    const schema = buildRowSchema(templateFields)

    const rows: ParsedRow[] = []
    grid.slice(1).forEach((cells, i) => {
      if (!cells.some((c) => String(c ?? '').trim())) return // skip blank lines
      const raw: Record<string, unknown> = {}
      mapped.forEach((key, c) => { if (key) raw[key] = cells[c] })
      const r = schema.safeParse(raw)
      rows.push({
        index: rows.length,
        excelRow: i + 2,
        data: r.success ? (r.data as Record<string, unknown>) : raw,
        errors: r.success ? [] : r.error.issues.map((x) => `${templateFields.find((f) => f.key === x.path[0])?.label ?? String(x.path[0])}: ${x.message}`),
      })
    })
    const invalid = rows.filter((r) => r.errors.length).length
    self.postMessage({ ok: true, result: { sheet, headers, mapped, missing, unknown, rows, valid: rows.length - invalid, invalid } satisfies ParseResult })
  } catch (err) {
    self.postMessage({ ok: false, error: (err as Error).message || 'Could not read this file' })
  }
}
