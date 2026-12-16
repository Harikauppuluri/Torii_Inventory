import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Truncated } from './truncated'

/** Scrollable multi-select as checkboxes: accessible, no popover juggling inside dialogs. */
// A real <fieldset>/<legend>, so each checkbox is named by its own option and the group by the legend.
export function CheckList({ legend, description, options, value, onChange, empty = 'Nothing to choose' }: {
  legend: string; description?: string
  options: { value: string; label: string; hint?: string }[]; value: string[]; onChange: (v: string[]) => void; empty?: string
}) {
  const set = new Set(value)
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-medium text-sm">{legend}</legend>
      {!options.length ? <p className="text-muted-foreground text-sm">{empty}</p> : (
    <div className="max-h-44 overflow-y-auto overscroll-contain rounded-lg border">
      <div className="grid gap-0.5 p-1.5 sm:grid-cols-2">
        {options.map((o) => (
          <Label key={o.value} className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 font-normal hover:bg-accent/60">
            <Checkbox checked={set.has(o.value)} onCheckedChange={(on) => onChange(on ? [...value, o.value] : value.filter((x) => x !== o.value))} />
            <Truncated className="flex-1">{o.label}</Truncated>
            {o.hint && <span className="shrink-0 text-muted-foreground text-xs">{o.hint}</span>}
          </Label>
        ))}
      </div>
    </div>
      )}
      {description && <p className="text-muted-foreground text-xs">{description}</p>}
    </fieldset>
  )
}
