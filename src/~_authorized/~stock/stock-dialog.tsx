import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { NumberField, NumberFieldDecrement, NumberFieldGroup, NumberFieldIncrement, NumberFieldInput } from '@/components/ui/number-field'
import { FilterSelect } from '@/components/filter-select'
import { SuggestInput } from '@/components/suggest-input'
import { DatePicker } from '@/components/date-picker'
import { ImagePicker } from '@/components/stock-image'
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ApiError, api, qs } from '@/lib/api'
import { useConfig, type FieldDTO } from '@/lib/config'
import { isCoreKey } from '@shared/fields'
import { useSaveStock, type StockInput, type StockRow } from './stock.api'

const toDateInput = (d?: Date | string | null) => (d ? new Date(d).toISOString().slice(0, 10) : '')

function OptionSelect({ value, options, onChange, label }: { value: string; options: string[]; onChange: (v: string) => void; label: string }) {
  const items = [{ value: '', label: '—' }, ...options.map((o) => ({ value: o, label: o }))]
  return (
    <Select items={items} value={value} onValueChange={(v) => onChange(String(v ?? ''))}>
      <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
      <SelectPopup>{items.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectPopup>
    </Select>
  )
}

function CustomInput({ f, value, onChange }: { f: FieldDTO; value: unknown; onChange: (v: unknown) => void }) {
  if (f.type === 'select') return <OptionSelect label={f.label} value={String(value ?? '')} options={f.options} onChange={onChange} />
  if (f.type === 'number') return <Input type="number" inputMode="numeric" value={value === undefined ? '' : String(value)} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />
  if (f.type === 'date') return <DatePicker aria-label={f.label} value={toDateInput(value as string)} onChange={onChange} />
  return <Input value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
}

/**
 * Add or edit one stock line. Location pickers cascade; category/item suggest existing names but accept new ones,
 * so data entry never stops to visit an admin screen.
 */
export function StockDialog({ open, onOpenChange, row, defaults }: {
  open: boolean; onOpenChange: (o: boolean) => void; row?: StockRow; defaults?: { blockId?: string; floorId?: string; areaId?: string }
}) {
  const config = useConfig()
  const save = useSaveStock()
  const initialArea = row?.area.id ?? defaults?.areaId
  const ia = initialArea ? config.areaById.get(initialArea) : undefined
  const [blockId, setBlockId] = useState(ia?.block.id ?? defaults?.blockId)
  const [floorId, setFloorId] = useState(ia?.floor.id ?? defaults?.floorId)
  const [form, setForm] = useState({
    areaId: initialArea ?? '',
    category: row?.category.name ?? '',
    itemName: row?.item.name ?? '',
    specification: row?.specification ?? '',
    quantity: row?.quantity ?? 1,
    condition: row?.condition ?? '',
    assignee: row?.assignee ?? '',
    issuedAt: toDateInput(row?.issuedAt as unknown as string),
    remarks: row?.remarks ?? '',
    imageUrl: row?.imageUrl ?? '',
    extra: (row?.extra ?? {}) as Record<string, unknown>,
  })
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))

  const category = config.categories.find((c) => c.name.toLowerCase() === form.category.trim().toLowerCase())
  const suggestions = useQuery({
    queryKey: ['item-suggestions', category?.id ?? null],
    queryFn: () => api<{ names: string[]; specifications: string[] }>(`/config/items${qs({ categoryId: category?.id })}`),
    enabled: open,
    staleTime: 60_000,
  })

  const floors = config.locations.find((b) => b.id === blockId)?.floors ?? []
  const areas = floors.find((f) => f.id === floorId)?.areas ?? []
  const fields = config.fieldByKey
  const custom = config.fields.filter((f) => !isCoreKey(f.key))
  const err = save.error instanceof ApiError ? save.error : null
  const fieldErrors = err?.fields ? { ...err.fields, category: err.fields.categoryId ?? err.fields.categoryName } : undefined

  const submit = () => {
    const body: StockInput & { id?: string } = {
      id: row?.id,
      areaId: form.areaId,
      ...(category ? { categoryId: category.id } : { categoryName: form.category.trim() }),
      itemName: form.itemName.trim(),
      specification: form.specification.trim(),
      quantity: form.quantity,
      condition: form.condition,
      assignee: form.assignee.trim(),
      issuedAt: form.issuedAt || null,
      remarks: form.remarks.trim(),
      imageUrl: form.imageUrl,
      extra: form.extra,
    }
    save.mutate(body, { onSuccess: () => onOpenChange(false) })
  }

  // Plain render helper (not a component) so inputs keep focus across re-renders. Hidden fields render nothing.
  const field = (key: string, children: ReactNode, opts: { name?: string; className?: string } = {}) =>
    fields.has(key) ? (
      <Field key={key} name={opts.name ?? key} className={opts.className}>
        <FieldLabel>{fields.get(key)!.label}{fields.get(key)!.required && <span className="text-destructive"> *</span>}</FieldLabel>
        {children}
        <FieldError />
      </Field>
    ) : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="sm:max-w-2xl">
        <Form
          className="contents"
          errors={fieldErrors}
          onSubmit={(e) => { e.preventDefault(); submit() }}
          onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit() }}
        >
          <DialogHeader>
            <DialogTitle>{row ? 'Edit stock' : 'Add stock'}</DialogTitle>
            <DialogDescription>{row ? `${row.item.name} · ${row.area.name}` : 'Adding the same item to the same place increases its quantity.'}</DialogDescription>
          </DialogHeader>
          <DialogPanel className="space-y-5">
            {err && !err.fields && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive-foreground text-sm">{err.message}</p>}
            <fieldset className="grid gap-4 sm:grid-cols-3">
              <legend className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wide">Location</legend>
              <Field>
                <FieldLabel>{config.label('block')}</FieldLabel>
                <FilterSelect className="w-full" label={config.label('block')} value={blockId}
                  options={config.locations.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }))}
                  onChange={(v) => { setBlockId(v); setFloorId(undefined); set('areaId', '') }} />
              </Field>
              <Field>
                <FieldLabel>{config.label('floor')}</FieldLabel>
                <FilterSelect className="w-full" label={config.label('floor')} value={floorId} disabled={!blockId}
                  options={floors.filter((f) => f.active).map((f) => ({ value: f.id, label: f.name }))}
                  onChange={(v) => { setFloorId(v); set('areaId', '') }} />
              </Field>
              <Field name="areaId">
                <FieldLabel>{config.label('area')} <span className="text-destructive">*</span></FieldLabel>
                <FilterSelect className="w-full" label={config.label('area')} value={form.areaId || undefined} disabled={!floorId}
                  options={areas.filter((a) => a.active || a.id === form.areaId).map((a) => ({ value: a.id, label: a.name }))}
                  onChange={(v) => set('areaId', v ?? '')} />
                <FieldError />
              </Field>
            </fieldset>

            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wide">Item</legend>
              {field('category', (
                <SuggestInput name="category" value={form.category} onChange={(v) => set('category', v)} suggestions={config.categories.map((c) => c.name)} newHint="New category, will be created" />
              ))}
              {field('item', (
                <SuggestInput name="itemName" value={form.itemName} onChange={(v) => set('itemName', v)} suggestions={suggestions.data?.names ?? []} newHint="New item, will be created" />
              ), { name: 'itemName' })}
              {field('specification', (
                <SuggestInput value={form.specification} onChange={(v) => set('specification', v)} suggestions={suggestions.data?.specifications ?? []} newHint="" />
              ), { className: 'sm:col-span-2' })}
              {field('quantity', (
                <NumberField value={form.quantity} min={0} onValueChange={(v) => set('quantity', v ?? 0)}>
                  <NumberFieldGroup><NumberFieldDecrement /><NumberFieldInput /><NumberFieldIncrement /></NumberFieldGroup>
                </NumberField>
              ))}
              {field('condition', (
                <OptionSelect label={config.label('condition')} value={form.condition} options={fields.get('condition')?.options ?? []} onChange={(v) => set('condition', v)} />
              ))}
            </fieldset>

            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wide">Details</legend>
              {field('assignee', (
                <Input value={form.assignee} onChange={(e) => set('assignee', e.target.value)} />
              ))}
              {field('issuedAt', (
                <DatePicker aria-label={config.label('issuedAt')} value={form.issuedAt} max={new Date()} onChange={(v) => set('issuedAt', v ?? '')} />
              ))}
              {custom.map((f) => field(f.key, (
                <CustomInput f={f} value={form.extra[f.key]} onChange={(v) => set('extra', { ...form.extra, [f.key]: v })} />
              )))}
              {field('image', (
                <ImagePicker value={form.imageUrl} alt={form.itemName || 'Item'} onChange={(url) => set('imageUrl', url)} />
              ), { name: 'imageUrl', className: 'sm:col-span-2' })}
              {field('remarks', (
                <Textarea value={form.remarks} onChange={(e) => set('remarks', e.target.value)} rows={2} />
              ), { className: 'sm:col-span-2' })}
            </fieldset>
          </DialogPanel>
          <DialogFooter>
            <span className="me-auto hidden items-center gap-1 text-muted-foreground text-xs sm:flex"><Kbd>Ctrl</Kbd>+<Kbd>Enter</Kbd> to save</span>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" loading={save.isPending}>{row ? 'Save changes' : 'Add stock'}</Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}
