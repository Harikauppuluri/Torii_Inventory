import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

/** Select with an "All …" option that maps to undefined (= filter off). */
export function FilterSelect({
  label, value, options, onChange, className, disabled,
}: {
  label: string; value?: string; options: { value: string; label: string }[]
  onChange: (v: string | undefined) => void; className?: string; disabled?: boolean
}) {
  const items = [{ value: null as string | null, label: `Any ${label.toLowerCase()}` }, ...options]
  return (
    <Select items={items} value={value ?? null} onValueChange={(v) => onChange((v as string | null) ?? undefined)} disabled={disabled}>
      <SelectTrigger size="sm" className={cn('w-40', className)} aria-label={label}><SelectValue /></SelectTrigger>
      <SelectPopup>
        {items.map((i) => <SelectItem key={i.value ?? '__all'} value={i.value}>{i.label}</SelectItem>)}
      </SelectPopup>
    </Select>
  )
}
