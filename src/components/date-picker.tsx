import { useState, type ReactNode } from 'react'
import type { DateRange } from '@daypicker/react'
import { CalendarIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverPopup, PopoverTrigger } from '@/components/ui/popover'
import { fmtDate } from '@shared/format'
import { cn } from '@/lib/utils'

// Dates travel as "YYYY-MM-DD" strings (what the API and forms use); the calendar works in local Date objects.
export const toISODate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const fromISODate = (s?: string | null) => {
  if (!s) return undefined
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d) : undefined
}
const YEARS = { startMonth: new Date(2000, 0), endMonth: new Date(new Date().getFullYear() + 5, 11) }

/** coss date-picker pattern: outline button → popover calendar, month/year dropdowns, closes on pick. */
export function DatePicker({
  value, onChange, placeholder = 'Pick a date', min, max, className, id, 'aria-label': ariaLabel,
}: {
  value?: string | null; onChange: (v: string | undefined) => void; placeholder?: string
  min?: Date; max?: Date; className?: string; id?: string; 'aria-label'?: string
}) {
  const [open, setOpen] = useState(false)
  const date = fromISODate(value)
  return (
    <div className={cn('relative w-full', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger id={id} aria-label={ariaLabel} data-field-trigger="" render={<Button variant="outline" className={cn('w-full justify-start pe-9 text-left font-normal', !date && 'text-muted-foreground')} />}>
          <CalendarIcon />
          <span className="truncate">{date ? fmtDate(toISODate(date)) : placeholder}</span>
        </PopoverTrigger>
        <PopoverPopup align="start" className="w-auto p-0">
          <Calendar
            mode="single" captionLayout="dropdown" {...YEARS}
            selected={date} defaultMonth={date}
            disabled={[...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])]}
            onSelect={(d) => { onChange(d ? toISODate(d) : undefined); setOpen(false) }}
          />
        </PopoverPopup>
      </Popover>
      {date && (
        <Button size="icon-xs" variant="ghost" className="absolute end-1.5 top-1/2 -translate-y-1/2" aria-label="Clear date" onClick={() => onChange(undefined)}>
          <XIcon />
        </Button>
      )}
    </div>
  )
}

export interface RangePreset { label: string; range: () => { from: Date; to: Date } }

/** Range picker with presets on the side (coss "with presets" pattern) and a two-month calendar. */
export function DateRangePicker({
  value, onChange, presets = [], trigger, max,
}: {
  value?: DateRange; onChange: (r: { from: Date; to: Date }) => void
  presets?: RangePreset[]; trigger: ReactNode; max?: Date
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<DateRange | undefined>(value)
  const apply = (r: DateRange | undefined) => { if (r?.from && r.to) { onChange({ from: r.from, to: r.to }); setOpen(false) } }
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setDraft(value) }}>
      <PopoverTrigger render={trigger as React.ReactElement} />
      <PopoverPopup align="end" className="w-auto max-w-[calc(100vw-2rem)] p-0">
        <div className="flex flex-col sm:flex-row">
          {presets.length > 0 && (
            <ul className="flex gap-1 overflow-x-auto border-b p-2 sm:flex-col sm:border-e sm:border-b-0">
              {presets.map((p) => (
                <li key={p.label}><Button size="sm" variant="ghost" className="w-full justify-start whitespace-nowrap" onClick={() => apply(p.range())}>{p.label}</Button></li>
              ))}
            </ul>
          )}
          <div>
            <Calendar mode="range" numberOfMonths={2} captionLayout="dropdown" {...YEARS}
              selected={draft} onSelect={setDraft} defaultMonth={draft?.from ?? new Date(new Date().getFullYear(), new Date().getMonth() - 1)} disabled={max ? { after: max } : undefined} />
            <div className="flex items-center justify-between gap-2 border-t p-3 text-sm">
              <span className="truncate text-muted-foreground">
                {draft?.from ? `${fmtDate(toISODate(draft.from))} – ${draft.to ? fmtDate(toISODate(draft.to)) : '…'}` : 'Pick a start and end date'}
              </span>
              <Button size="sm" disabled={!draft?.from || !draft.to} onClick={() => apply(draft)}>Apply</Button>
            </div>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  )
}
