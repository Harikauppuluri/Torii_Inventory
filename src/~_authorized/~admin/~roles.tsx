import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { LockIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from '@/components/ui/card'
import { Dialog, DialogClose, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHeader } from '@/components/page-header'
import { ConfirmDialog } from '@/components/confirm'
import { Truncated } from '@/components/truncated'
import { ApiError } from '@/lib/api'
import { guard } from '@/lib/guard'
import { ALL_PERMISSIONS, PERMISSIONS } from '@shared/permissions'
import { rolesQuery, send, useAdminMutation, type RoleDTO } from './admin.api'

export const Route = createFileRoute('/_authorized/admin/roles')({
  beforeLoad: guard('roles.manage'),
  loader: ({ context }) => context.queryClient.ensureQueryData(rolesQuery),
  pendingComponent: () => <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>,
  component: RolesAdmin,
})

function RoleDialog({ role, onClose }: { role?: RoleDTO; onClose: () => void }) {
  const [v, setV] = useState({ name: role?.name ?? '', description: role?.description ?? '', permissions: new Set(role?.permissions ?? ['stock.view']) })
  const save = useAdminMutation(
    () => send(role ? 'PUT' : 'POST', `/roles${role ? `/${role.id}` : ''}`, { ...v, permissions: [...v.permissions] }),
    { invalidate: [['admin', 'roles']], success: 'Role saved', silent: true },
  )
  const err = save.error instanceof ApiError ? save.error : null
  const toggle = (p: string, on: boolean) => setV((x) => { const s = new Set(x.permissions); on ? s.add(p) : s.delete(p); return { ...x, permissions: s } })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPopup className="sm:max-w-lg">
        <Form className="contents" errors={err?.fields} onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: onClose }) }}>
          <DialogHeader><DialogTitle>{role ? `Edit ${role.name}` : 'New role'}</DialogTitle></DialogHeader>
          <DialogPanel className="space-y-4">
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            <Field name="name"><FieldLabel>Name</FieldLabel><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required autoFocus /><FieldError /></Field>
            <Field name="description"><FieldLabel>Description</FieldLabel><Input value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
            <fieldset className="space-y-2">
              <legend className="mb-2 font-medium text-sm">Permissions</legend>
              {ALL_PERMISSIONS.map((p) => (
                <Label key={p} className="flex items-start gap-2 rounded-lg border p-2.5 font-normal hover:bg-accent/50">
                  <Checkbox checked={v.permissions.has(p)} onCheckedChange={(on) => toggle(p, !!on)} className="mt-0.5" />
                  <span className="min-w-0"><span className="block">{PERMISSIONS[p]}</span><code className="text-muted-foreground text-xs">{p}</code></span>
                </Label>
              ))}
            </fieldset>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" loading={save.isPending}>Save role</Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}

function RolesAdmin() {
  const roles = useSuspenseQuery(rolesQuery).data
  const [editing, setEditing] = useState<RoleDTO | 'new' | null>(null)
  const [deleting, setDeleting] = useState<RoleDTO | null>(null)
  const remove = useAdminMutation((id: string) => send('DELETE', `/roles/${id}`), { invalidate: [['admin', 'roles']], success: 'Role deleted' })
  return (
    <div className="space-y-6">
      <PageHeader title="Roles" description="A role is a set of permissions. Changes apply to signed-in users immediately." actions={<Button onClick={() => setEditing('new')}><PlusIcon /> New role</Button>} />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {roles.map((r) => (
          <Card key={r.id} className="gap-0">
            <CardHeader className="flex flex-row items-start gap-2">
              <div className="min-w-0 flex-1">
                <CardTitle className="flex items-center gap-1.5 text-base"><Truncated>{r.name}</Truncated>{r.isSystem && <LockIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="System role" />}</CardTitle>
                <CardDescription><Truncated>{r.description || '—'}</Truncated></CardDescription>
              </div>
              <Badge variant="outline" className="shrink-0">{r.userCount} user{r.userCount === 1 ? '' : 's'}</Badge>
            </CardHeader>
            <CardPanel className="flex flex-1 flex-col gap-3 pt-0">
              <div className="flex min-h-14 flex-wrap content-start gap-1">
                {r.isSystem ? <Badge variant="success">All permissions</Badge> : r.permissions.map((p) => <Badge key={p} variant="secondary" size="sm">{p}</Badge>)}
              </div>
              {!r.isSystem && (
                <div className="mt-auto flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditing(r)}><PencilIcon /> Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => setDeleting(r)}><Trash2Icon /> Delete</Button>
                </div>
              )}
            </CardPanel>
          </Card>
        ))}
      </div>
      {editing && <RoleDialog role={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} destructive pending={remove.isPending}
        title={`Delete role ${deleting?.name}?`} description="Roles that still have users cannot be deleted." confirmLabel="Delete"
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </div>
  )
}
