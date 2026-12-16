import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { NumberField, NumberFieldDecrement, NumberFieldGroup, NumberFieldIncrement, NumberFieldInput } from '@/components/ui/number-field'
import { FilterSelect } from '@/components/filter-select'
import { useConfig } from '@/lib/config'
import { ApiError } from '@/lib/api'
import { fmtNumber } from '@shared/format'
import type { StockRow } from '../~stock/stock.api'
import { peopleQuery, useIssueReturn } from './staff.api'

/**
 * Issue (line not assigned) or return (line assigned). Issue defaults the destination to the first staff area,
 * return to the first store, so the common case is pick a person / qty and confirm.
 */
export function IssueReturnDialog({ row, onClose }: { row: StockRow; onClose: () => void }) {
  const c = useConfig()
  const kind = row.assignee ? 'return' : 'issue'
  const people = useQuery({ ...peopleQuery, enabled: kind === 'issue' })
  const mutate = useIssueReturn()
  const areas = c.locations.flatMap((b) => b.floors.flatMap((f) => f.areas.filter((a) => a.active).map((a) => ({ ...a, path: `${b.name} · ${f.name} · ${a.name}` }))))
  const preferred = kind === 'issue' ? 'STAFF' : 'STORE'
  const [toAreaId, setTo] = useState(areas.find((a) => a.kind === preferred && a.id !== row.area.id)?.id)
  const [assignee, setAssignee] = useState<string>()
  const [quantity, setQty] = useState(1)
  const [reason, setReason] = useState('')
  const err = mutate.error instanceof ApiError ? mutate.error : null
  const ordered = [...areas].sort((a, b) => Number(b.kind === preferred) - Number(a.kind === preferred))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPopup>
        <Form className="contents" errors={err?.fields} onSubmit={(e) => {
          e.preventDefault()
          if (toAreaId) mutate.mutate({ id: row.id, kind, toAreaId, quantity, assignee, reason }, { onSuccess: onClose })
        }}>
          <DialogHeader>
            <DialogTitle>{kind === 'issue' ? 'Issue to a person' : `Return from ${row.assignee}`}</DialogTitle>
            <DialogDescription>{row.item.name} · {fmtNumber(row.quantity)} in {row.area.name}</DialogDescription>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            {kind === 'issue' && (
              <Field name="assignee">
                <FieldLabel>Person</FieldLabel>
                <FilterSelect className="w-full" label="Person" value={assignee} onChange={setAssignee}
                  options={(people.data ?? []).filter((p) => p.active).map((p) => ({ value: p.name, label: p.department ? `${p.name} · ${p.department}` : p.name }))} />
                <FieldError />
              </Field>
            )}
            <Field name="toAreaId">
              <FieldLabel>{kind === 'issue' ? 'Record it under' : 'Return to'}</FieldLabel>
              <FilterSelect className="w-full" label={c.label('area')} value={toAreaId} onChange={setTo}
                options={ordered.filter((a) => a.id !== row.area.id || kind === 'issue').map((a) => ({ value: a.id, label: a.kind === 'ROOM' ? a.path : `${a.path} (${c.kindLabel(a.kind)})` }))} />
              <FieldError />
            </Field>
            <Field name="quantity">
              <FieldLabel>{c.label('quantity')}</FieldLabel>
              <NumberField value={quantity} min={1} max={row.quantity} onValueChange={(v) => setQty(v ?? 1)}>
                <NumberFieldGroup><NumberFieldDecrement /><NumberFieldInput /><NumberFieldIncrement /></NumberFieldGroup>
              </NumberField>
              <FieldError />
            </Field>
            <Field name="reason"><FieldLabel>Note (optional)</FieldLabel><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" disabled={!toAreaId || (kind === 'issue' && !assignee)} loading={mutate.isPending}>{kind === 'issue' ? 'Issue' : 'Return'}</Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}
