// All number/date display goes through Intl so client, exports and server messages agree.
let locale = 'en-IN'
export const setLocale = (l: string) => { locale = l }

const nf = new Map<string, Intl.NumberFormat>()
export function fmtNumber(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return '—'
  let f = nf.get(locale)
  if (!f) nf.set(locale, (f = new Intl.NumberFormat(locale)))
  return f.format(n)
}

export function fmtDate(d: string | Date | null | undefined) {
  if (!d) return '—'
  const date = typeof d === 'string' ? new Date(d) : d
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date)
}

export function fmtDateTime(d: string | Date | null | undefined) {
  if (!d) return '—'
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d))
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31536e6], ['month', 2592e6], ['day', 864e5], ['hour', 36e5], ['minute', 6e4],
]
export function fmtRelative(d: string | Date) {
  const diff = new Date(d).getTime() - Date.now()
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  for (const [unit, ms] of UNITS) if (Math.abs(diff) >= ms) return rtf.format(Math.round(diff / ms), unit)
  return rtf.format(0, 'minute')
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const
export function fmtBytes(bytes: number | null | undefined) {
  if (bytes == null || Number.isNaN(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${fmtNumber(Math.round(bytes))} B`
  let val = bytes
  let i = 0
  while (val >= 1024 && i < BYTE_UNITS.length - 1) {
    val /= 1024
    i += 1
  }
  const decimals = val >= 100 ? 0 : val >= 10 ? 1 : 2
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(val)
  return `${formatted} ${BYTE_UNITS[i]}`
}

export interface StorageBreakdownBucket {
  count: number
  bytes: number
}

export interface StorageReport {
  checkedAt: string
  blob: {
    configured: boolean
    usedBytes: number
    totalBytes: number
    freeBytes: number
    fileCount: number
    breakdown: {
      images: StorageBreakdownBucket
      videos: StorageBreakdownBucket
      other: StorageBreakdownBucket
    }
    truncated: boolean
    error: string | null
  }
  database: {
    available: boolean
    usedBytes: number
    dataBytes: number
    indexBytes: number
    totalBytes: number
    freeBytes: number
    collections: number
    documents: number
    error: string | null
  }
}
