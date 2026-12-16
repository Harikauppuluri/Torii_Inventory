import { Autocomplete, AutocompleteEmpty, AutocompleteInput, AutocompleteItem, AutocompleteList, AutocompletePopup } from '@/components/ui/autocomplete'

/** Free-text input with suggestions: pick an existing value or type a new one (created on save). */
export function SuggestInput({
  value, onChange, suggestions, placeholder, name, autoFocus, newHint = 'New, will be created',
}: {
  value: string; onChange: (v: string) => void; suggestions: string[]; placeholder?: string; name?: string; autoFocus?: boolean; newHint?: string
}) {
  const exists = suggestions.some((s) => s.toLowerCase() === value.trim().toLowerCase())
  return (
    <div className="w-full">
      <Autocomplete items={suggestions} value={value} onValueChange={(v) => onChange(String(v ?? ''))}>
        <AutocompleteInput name={name} placeholder={placeholder} autoFocus={autoFocus} showClear={!!value} />
        <AutocompletePopup>
          <AutocompleteEmpty>No matches. Keep typing to add a new one.</AutocompleteEmpty>
          <AutocompleteList>{(s: string) => <AutocompleteItem key={s} value={s}>{s}</AutocompleteItem>}</AutocompleteList>
        </AutocompletePopup>
      </Autocomplete>
      {value.trim() && !exists && <p className="mt-1 text-primary text-xs">{newHint}</p>}
    </div>
  )
}
