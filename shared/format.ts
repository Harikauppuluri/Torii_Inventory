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
