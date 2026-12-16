import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { UndoIcon, UserRoundPlusIcon, ArrowRightLeftIcon, EllipsisVerticalIcon, HistoryIcon, PencilIcon, Trash2Icon } from 'lucide-react'
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from '@/components/ui/menu'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetDescription, SheetHeader, SheetPanel, SheetPopup, SheetTitle } from '@/components/ui/sheet'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { NumberField, NumberFieldDecrement, NumberFieldGroup, NumberFieldIncrement, NumberFieldInput } from '@/components/ui/number-field'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/confirm'
import { FilterSelect } from '@/components/filter-select'
import { InlineError } from '@/components/boundary'
import { useConfig } from '@/lib/config'
import { ApiError } from '@/lib/api'
import { useCan } from '@/stores/auth.store'
import { fmtDateTime, fmtNumber } from '@shared/format'
import { cn } from '@/lib/utils'
import { StockDialog } from './stock-dialog'
import { IssueReturnDialog } from '../~staff/issue-dialog'
import { stockHistoryQuery, useArchiveStock, useTransferStock, type StockRow } from './stock.api'

function TransferDialog({ row, open, onOpenChange }: { row: StockRow; open: boolean; onOpenChange: (o: boolean) => void }) {
  const config = useConfig()
  const transfer = useTransferStock()
  const [toAreaId, setTo] = useState<string>()
  const [quantity, setQty] = useState(1)
  const [reason, setReason] = useState('')
  const err = transfer.error instanceof ApiError ? transfer.error : null
  const areas = config.locations.flatMap((b) => b.floors.flatMap((f) => f.areas
    .filter((a) => a.active && a.id !== row.area.id)
    .map((a) => ({ value: a.id, label: `${b.name} · ${f.name} · ${a.name}` }))))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        <Form className="contents" errors={err?.fields} onSubmit={(e) => {
          e.preventDefault()
          if (toAreaId) transfer.mutate({ id: row.id, toAreaId, quantity, reason }, { onSuccess: () => onOpenChange(false) })
        }}>
          <DialogHeader>
            <DialogTitle>Transfer stock</DialogTitle>
            <DialogDescription>Move {row.item.name} out of {row.area.name}. {fmtNumber(row.quantity)} available.</DialogDescription>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            <Field name="toAreaId">
              <FieldLabel>Move to</FieldLabel>
              <FilterSelect className="w-full" label={config.label('area')} value={toAreaId} options={areas} onChange={setTo} />
              <FieldError />
            </Field>
            <Field name="quantity">
              <FieldLabel>{config.label('quantity')}</FieldLabel>
              <NumberField value={quantity} min={1} max={row.quantity} onValueChange={(v) => setQty(v ?? 1)}>
                <NumberFieldGroup><NumberFieldDecrement /><NumberFieldInput /><NumberFieldIncrement /></NumberFieldGroup>
              </NumberField>
              <FieldError />
            </Field>
            <Field name="reason">
              <FieldLabel>Reason (optional)</FieldLabel>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" disabled={!toAreaId} loading={transfer.isPending}>Transfer</Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}

function HistoryList({ id }: { id: string }) {
  const q = useQuery(stockHistoryQuery(id))
  if (q.isPending) return <div className="space-y-3">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
  if (q.isError) return <InlineError error={q.error} onRetry={() => q.refetch()} />
  if (!q.data.length) return <p className="text-muted-foreground text-sm">No history yet.</p>
  return (
    <ol className="space-y-2">
      {q.data.map((t) => (
        <li key={t.id} className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm">
          <div className="min-w-0">
            <p className="truncate font-medium">{t.reason || '—'}</p>
            <p className="truncate text-muted-foreground text-xs">{t.userName} · {fmtDateTime(t.at)}</p>
          </div>
          <span className={cn('num shrink-0 font-semibold', t.delta > 0 && 'text-success-foreground', t.delta < 0 && 'text-destructive-foreground')}>
            {t.delta > 0 ? '+' : ''}{fmtNumber(t.delta)}
          </span>
        </li>
      ))}
    </ol>
  )
}

export function StockRowActions({ row }: { row: StockRow }) {
  const canEdit = useCan('stock.edit')
  const canAudit = useCan('audit.view')
  const archive = useArchiveStock()
  const canPeople = useCan('staff.viewPrivate')
  const [open, setOpen] = useState<'edit' | 'transfer' | 'issue' | 'history' | 'remove' | null>(null)
  if (!canEdit && !canAudit) return null
  const close = (o: boolean) => !o && setOpen(null)
  return (
    <>
      <Menu>
        <MenuTrigger render={<Button size="icon-sm" variant="outline" aria-label={`Actions for ${row.item.name}`} />}><EllipsisVerticalIcon /></MenuTrigger>
        <MenuPopup align="end">
          {canEdit && <MenuItem onClick={() => setOpen('edit')}><PencilIcon /> Edit</MenuItem>}
          {canEdit && <MenuItem onClick={() => setOpen('transfer')} disabled={row.quantity === 0}><ArrowRightLeftIcon /> Transfer</MenuItem>}
          {canEdit && canPeople && (
            <MenuItem onClick={() => setOpen('issue')} disabled={row.quantity === 0}>
              {row.assignee ? <><UndoIcon /> Return</> : <><UserRoundPlusIcon /> Issue to person</>}
            </MenuItem>
          )}
          {canAudit && <MenuItem onClick={() => setOpen('history')}><HistoryIcon /> History</MenuItem>}
          {canEdit && (<><MenuSeparator /><MenuItem variant="destructive" onClick={() => setOpen('remove')}><Trash2Icon /> Remove</MenuItem></>)}
        </MenuPopup>
      </Menu>
      {open === 'edit' && <StockDialog open onOpenChange={close} row={row} />}
      {open === 'transfer' && <TransferDialog open onOpenChange={close} row={row} />}
      {open === 'issue' && <IssueReturnDialog row={row} onClose={() => setOpen(null)} />}
      <Sheet open={open === 'history'} onOpenChange={close}>
        <SheetPopup>
          <SheetHeader>
            <SheetTitle>History</SheetTitle>
            <SheetDescription>{row.item.name} · {row.area.name}</SheetDescription>
          </SheetHeader>
          <SheetPanel>{open === 'history' && <HistoryList id={row.id} />}</SheetPanel>
        </SheetPopup>
      </Sheet>
      <ConfirmDialog
        open={open === 'remove'} onOpenChange={close} destructive pending={archive.isPending}
        title={`Remove ${row.item.name}?`} description="It disappears from stock and totals. Its history is kept for audit."
        confirmLabel="Remove" onConfirm={() => archive.mutate(row.id, { onSuccess: () => setOpen(null) })}
      />
    </>
  )
}
