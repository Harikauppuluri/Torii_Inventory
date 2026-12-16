import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LockIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { PageHeader } from '@/components/page-header'
import { DataTable, type Column } from '@/components/data-table'
import { ConfirmDialog } from '@/components/confirm'
import { FilterSelect } from '@/components/filter-select'
import { Truncated } from '@/components/truncated'
import { useConfig, type FieldDTO } from '@/lib/config'
import { ApiError } from '@/lib/api'
import { guard } from '@/lib/guard'
import type { FieldType } from '@shared/fields'
import type { Status } from '@shared/schemas'
import { cn } from '@/lib/utils'
import { send, useAdminMutation } from './admin.api'

export const Route = createFileRoute('/_authorized/admin/fields')({ beforeLoad: guard('fields.manage'), component: FieldsAdmin })

const LOCKED_REQUIRED = ['block', 'floor', 'area', 'category', 'item', 'quantity']
const TYPES: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Text' }, { value: 'number', label: 'Number' }, { value: 'date', label: 'Date' }, { value: 'select', label: 'Choice list' },
]

type Draft = Omit<FieldDTO, 'id'> & { id?: string }

const STATUS_OPTIONS = [
  { value: 'good', label: 'Good' }, { value: 'warning', label: 'Warning' }, { value: 'critical', label: 'Critical' }, { value: 'neutral', label: 'Neutral' },
]
const STATUS_SWATCH: Record<Status | 'none', string> = {
  good: 'bg-[var(--status-good)]', warning: 'bg-[var(--status-warning)]', critical: 'bg-[var(--status-critical)]', neutral: 'bg-[var(--status-none)]', none: 'border',
}
const blank: Draft = { key: '', label: '', type: 'text', required: false, options: [], order: 100, showInTable: true, inTemplate: true, system: false, sensitive: false }

function Check({ label, checked, onChange, disabled, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; hint?: string }) {
  return (
    <Label className="flex items-start gap-2 font-normal">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(!!v)} disabled={disabled} className="mt-0.5" />
      <span>{label}{hint && <span className="block text-muted-foreground text-xs">{hint}</span>}</span>
    </Label>
  )
}

function FieldDialog({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const [d, setD] = useState(initial)
  const [options, setOptions] = useState(initial.options.join('\n'))
  const [status, setStatus] = useState<Record<string, Status>>((initial.optionStatus ?? {}) as Record<string, Status>)
  const optionList = options.split('\n').map((o) => o.trim()).filter(Boolean)
  const save = useAdminMutation(
    ({ id, system: _s, ...body }: Draft) => send(id ? 'PATCH' : 'POST', `/admin/fields${id ? `/${id}` : ''}`, body),
    { invalidate: [['config']], success: 'Field saved', silent: true },
  )
  const err = save.error instanceof ApiError ? save.error : null
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPopup className="sm:max-w-lg">
        <Form className="contents" errors={err?.fields} onSubmit={(e) => {
          e.preventDefault()
          const opts = options.split('\n').map((o) => o.trim()).filter(Boolean)
          const optionStatus = Object.fromEntries(opts.flatMap((o) => (status[o] ? [[o, status[o]]] : [])))
          save.mutate({ ...d, options: opts, ...(d.type === 'select' && { optionStatus }) }, { onSuccess: onClose })
        }}>
          <DialogHeader>
            <DialogTitle>{d.id ? `Edit "${initial.label}"` : 'Add custom field'}</DialogTitle>
            <DialogDescription>{d.system ? 'Core field: its key and type are fixed, everything else is yours.' : 'Custom fields appear in the form, table, template and exports.'}</DialogDescription>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            <div className="grid grid-cols-2 gap-4">
              <Field name="label" className="col-span-2 sm:col-span-1">
                <FieldLabel>Label</FieldLabel>
                <Input value={d.label} onChange={(e) => set('label', e.target.value)} required autoFocus />
                <FieldError />
              </Field>
              <Field name="key" className="col-span-2 sm:col-span-1">
                <FieldLabel>Key</FieldLabel>
                <Input value={d.key} onChange={(e) => set('key', e.target.value)} disabled={!!d.id} required placeholder="e.g. serialNumber" />
                <FieldDescription>Internal name. Cannot change later.</FieldDescription>
                <FieldError />
              </Field>
              <Field name="type">
                <FieldLabel>Type</FieldLabel>
                <FilterSelect className="w-full" label="Type" value={d.type} options={TYPES} disabled={d.system} onChange={(v) => set('type', (v as FieldType) ?? 'text')} />
              </Field>
              <Field name="order">
                <FieldLabel>Order</FieldLabel>
                <Input type="number" value={d.order} onChange={(e) => set('order', Number(e.target.value) || 0)} />
              </Field>
            </div>
            {d.type === 'select' && (
              <Field name="options">
                <FieldLabel>Choices</FieldLabel>
                <Textarea value={options} onChange={(e) => setOptions(e.target.value)} placeholder="One per line" rows={4} />
                <FieldDescription>One choice per line.</FieldDescription>
                <FieldError />
              </Field>
            )}
            {d.type === 'select' && optionList.length > 0 && (
              <fieldset className="space-y-2">
                <legend className="mb-1 font-medium text-sm">Status of each choice</legend>
                <p className="text-muted-foreground text-xs">Sets its colour in badges and charts (e.g. Good = green, Damaged = red).</p>
                <div className="divide-y rounded-lg border">
                  {optionList.map((o) => (
                    <div key={o} className="flex h-11 items-center gap-3 px-3">
                      <span className={cn('size-2.5 shrink-0 rounded-[3px]', STATUS_SWATCH[status[o] ?? 'none'])} aria-hidden />
                      <Truncated className="flex-1 text-sm">{o}</Truncated>
                      <FilterSelect className="w-36" label={`Status of ${o}`} value={status[o]} options={STATUS_OPTIONS}
                        onChange={(v) => setStatus((x) => { const n = { ...x }; if (v) n[o] = v as Status; else delete n[o]; return n })} />
                    </div>
                  ))}
                </div>
              </fieldset>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Check label="Required" checked={d.required} onChange={(v) => set('required', v)} disabled={LOCKED_REQUIRED.includes(d.key) && d.system} />
              <Check label="Show in table" checked={d.showInTable} onChange={(v) => set('showInTable', v)} />
              <Check label="Include in import template" checked={d.inTemplate} onChange={(v) => set('inTemplate', v)} disabled={LOCKED_REQUIRED.includes(d.key) && d.system} />
              <Check label="Sensitive" hint="Hidden from users without 'see sensitive fields' and from every share link" checked={d.sensitive} onChange={(v) => set('sensitive', v)} />
            </div>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" loading={save.isPending}>Save</Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}

function FieldsAdmin() {
  const c = useConfig()
  const [editing, setEditing] = useState<Draft | null>(null)
  const [deleting, setDeleting] = useState<FieldDTO | null>(null)
  const remove = useAdminMutation((id: string) => send('DELETE', `/admin/fields/${id}`), { invalidate: [['config']], success: 'Field deleted' })
  const yes = (v: boolean) => (v ? <Badge variant="success" size="sm">Yes</Badge> : <span className="text-muted-foreground">—</span>)
  const columns: Column<FieldDTO>[] = [
    { id: 'label', header: 'Label', cell: (f) => <span className="flex min-w-0 items-center gap-1.5"><Truncated className="font-medium">{f.label}</Truncated>{f.system && <LockIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Core field" />}</span> },
    { id: 'key', header: 'Key', width: 140, cell: (f) => <code className="truncate text-muted-foreground text-xs">{f.key}</code> },
    { id: 'type', header: 'Type', width: 110, cell: (f) => TYPES.find((t) => t.value === f.type)?.label ?? f.type },
    { id: 'options', header: 'Choices', width: 200, cell: (f) => f.options.join(', ') },
    { id: 'required', header: 'Required', width: 96, cell: (f) => yes(f.required) },
    { id: 'table', header: 'Table', width: 80, cell: (f) => yes(f.showInTable) },
    { id: 'template', header: 'Template', width: 96, cell: (f) => yes(f.inTemplate) },
    { id: 'sensitive', header: 'Sensitive', width: 96, cell: (f) => yes(f.sensitive) },
    {
      id: 'actions', header: <span className="sr-only">Actions</span>, width: 96, align: 'right',
      cell: (f) => (
        <span className="inline-flex gap-1">
          <Button size="icon-sm" variant="outline" aria-label={`Edit ${f.label}`} onClick={() => setEditing(f)}><PencilIcon /></Button>
          {!f.system && <Button size="icon-sm" variant="outline" aria-label={`Delete ${f.label}`} onClick={() => setDeleting(f)}><Trash2Icon /></Button>}
        </span>
      ),
    },
  ]
  return (
    <div className="space-y-6">
      <PageHeader
        title="Fields & labels"
        description="Every label, column, template header and export column comes from here. Rename freely; add your own fields."
        actions={<Button onClick={() => setEditing({ ...blank, order: (c.fields.at(-1)?.order ?? 0) + 1 })}><PlusIcon /> Add field</Button>}
      />
      <DataTable columns={columns} rows={c.fields} getRowId={(f) => f.id} />
      {editing && <FieldDialog initial={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} destructive pending={remove.isPending}
        title={`Delete "${deleting?.label}"?`} description="Values already saved stay in the database but are no longer shown." confirmLabel="Delete"
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </div>
  )
}
