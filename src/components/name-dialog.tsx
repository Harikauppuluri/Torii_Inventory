import { useState, type ReactNode } from 'react'
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { ApiError } from '@/lib/api'

export interface NamedValues { name: string; order: number; active: boolean }

/** Create/rename dialog shared by blocks, floors, areas and categories. `extra` slots in type-specific inputs. */
export function NameDialog({
  open, onOpenChange, title, description, initial, pending, error, onSubmit, extra,
}: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string
  initial?: Partial<NamedValues>; pending?: boolean; error?: unknown
  onSubmit: (v: NamedValues) => void; extra?: ReactNode
}) {
  const [v, setV] = useState<NamedValues>({ name: initial?.name ?? '', order: initial?.order ?? 0, active: initial?.active ?? true })
  const err = error instanceof ApiError ? error : null
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="sm:max-w-md">
        <Form className="contents" errors={err?.fields} onSubmit={(e) => { e.preventDefault(); onSubmit({ ...v, name: v.name.trim() }) }}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <DialogPanel className="space-y-4">
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            <Field name="name">
              <FieldLabel>Name</FieldLabel>
              <Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required autoFocus maxLength={120} />
              <FieldError />
            </Field>
            {extra}
            <div className="grid grid-cols-2 gap-4">
              <Field name="order">
                <FieldLabel>Sort order</FieldLabel>
                <Input type="number" value={v.order} onChange={(e) => setV({ ...v, order: Number(e.target.value) || 0 })} />
              </Field>
              <Field>
                <FieldLabel>Active</FieldLabel>
                <Switch checked={v.active} onCheckedChange={(active) => setV({ ...v, active })} />
              </Field>
            </div>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" loading={pending}>Save</Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}
