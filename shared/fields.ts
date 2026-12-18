import { z } from 'zod'

export type FieldType = 'text' | 'number' | 'date' | 'select'
export interface FieldDefDTO {
  key: string
  label: string
  type: FieldType
  required: boolean
  options: string[]
  order: number
  showInTable: boolean
  inTemplate: boolean
  system: boolean
  sensitive: boolean
  optionStatus?: Record<string, 'good' | 'warning' | 'critical' | 'neutral'> | null
}

// Core field keys the code relies on. Labels/order/visibility are data (seeded below, editable in Admin → Fields).
export const CORE_KEYS = [
  'block', 'floor', 'area', 'category', 'item', 'specification',
  'quantity', 'condition', 'assignee', 'issuedAt', 'remarks', 'image',
] as const
export type CoreKey = (typeof CORE_KEYS)[number]
export const isCoreKey = (k: string): k is CoreKey => (CORE_KEYS as readonly string[]).includes(k)

// Seed defaults only — inserted once, then owned by the database.
export const DEFAULT_FIELDS: Omit<FieldDefDTO, 'order'>[] = [
  { key: 'image', label: 'Image', type: 'text', required: false, options: [], showInTable: true, inTemplate: true, system: true, sensitive: false },
  { key: 'block', label: 'Block', type: 'text', required: true, options: [], showInTable: true, inTemplate: true, system: true, sensitive: false },
  { key: 'floor', label: 'Floor', type: 'text', required: true, options: [], showInTable: true, inTemplate: true, system: true, sensitive: false },
  { key: 'area', label: 'Area', type: 'text', required: true, options: [], showInTable: true, inTemplate: true, system: true, sensitive: false },
  { key: 'category', label: 'Category', type: 'text', required: true, options: [], showInTable: true, inTemplate: true, system: true, sensitive: false },
  { key: 'item', label: 'Item', type: 'text', required: true, options: [], showInTable: true, inTemplate: true, system: true, sensitive: false },
  { key: 'specification', label: 'Specification', type: 'text', required: false, options: [], showInTable: true, inTemplate: true, system: true, sensitive: false },
  { key: 'quantity', label: 'Quantity', type: 'number', required: true, options: [], showInTable: true, inTemplate: true, system: true, sensitive: false },
  { key: 'condition', label: 'Condition', type: 'select', required: false, options: ['Good', 'Damaged', 'Under Repair'], showInTable: true, inTemplate: true, system: true, sensitive: false },
  { key: 'assignee', label: 'Issued To', type: 'text', required: false, options: [], showInTable: true, inTemplate: true, system: true, sensitive: true },
  { key: 'issuedAt', label: 'Issued Date', type: 'date', required: false, options: [], showInTable: false, inTemplate: true, system: true, sensitive: false },
  { key: 'remarks', label: 'Remarks', type: 'text', required: false, options: [], showInTable: false, inTemplate: true, system: true, sensitive: false },
]

// Excel dates arrive as Date (cellDates), ISO strings, or serial numbers.
const excelDate = z.preprocess((v) => {
  if (v === '' || v == null) return undefined
  if (v instanceof Date) return v
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 864e5))
  const d = new Date(String(v))
  return Number.isNaN(d.getTime()) ? v : d
}, z.date({ error: 'Not a valid date' }).optional())

const str = z.preprocess((v) => (v == null ? '' : String(v).trim()), z.string())

/** http(s) URL or empty. Anything else (javascript:, data:, file:) is rejected so it can never end up in an <img src>. */
export const imageUrlSchema = z.preprocess((v) => (v == null ? '' : String(v).trim()),
  z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Must be an http(s) image link' }).max(2000)]))

/** Strict non-empty http(s) URL for arrays of media links (images / videos). */
export const mediaUrlSchema = z.preprocess((v) => (v == null ? '' : String(v).trim()),
  z.url({ protocol: /^https?$/, error: 'Must be an http(s) link' }).max(2000))

function fieldSchema(f: FieldDefDTO): z.ZodType {
  if (f.key === 'image') return imageUrlSchema
  switch (f.type) {
    case 'number': {
      const n = z.preprocess(
        (v) => (v === '' || v == null ? undefined : Number(v)),
        z.number({ error: 'Must be a number' }).int('Must be a whole number').min(0, 'Cannot be negative'),
      )
      return f.required ? n : n.optional()
    }
    case 'date':
      return f.required ? excelDate.refine((d) => d != null, 'Required') : excelDate
    case 'select': {
      const allowed = new Map(f.options.map((o) => [o.toLowerCase(), o]))
      return str.transform((v, ctx) => {
        if (!v) {
          if (f.required) ctx.addIssue({ code: 'custom', message: 'Required' })
          return ''
        }
        const hit = allowed.get(v.toLowerCase())
        if (!hit) ctx.addIssue({ code: 'custom', message: `Must be one of: ${f.options.join(', ')}` })
        return hit ?? v
      })
    }
    default:
      return f.required ? str.pipe(z.string().min(1, 'Required')) : str
  }
}

/** One zod schema per row, built from the live field config. Used in the browser (preview) and the server (re-validation). */
export function buildRowSchema(fields: FieldDefDTO[]) {
  return z.object(Object.fromEntries(fields.map((f) => [f.key, fieldSchema(f)])))
}

export type ImportRowData = Record<string, unknown> & {
  block: string; floor: string; area: string; category: string; item: string
  specification?: string; quantity: number; condition?: string; assignee?: string
  issuedAt?: Date | string; remarks?: string; image?: string
}

/** Header text → field key, ignoring case/spaces/punctuation. */
export const normHeader = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
export function mapHeaders(headers: string[], fields: FieldDefDTO[]) {
  const byLabel = new Map(fields.flatMap((f) => [[normHeader(f.label), f.key], [normHeader(f.key), f.key]]))
  return headers.map((h) => byLabel.get(normHeader(h)) ?? null)
}
