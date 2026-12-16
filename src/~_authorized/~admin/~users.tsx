import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { CheckIcon, CopyIcon, KeyRoundIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { PageHeader } from '@/components/page-header'
import { DataTable, DataTableSkeleton, type Column } from '@/components/data-table'
import { FilterSelect } from '@/components/filter-select'
import { Truncated } from '@/components/truncated'
import { UserAvatar } from '@/components/user-avatar'
import { ApiError, api } from '@/lib/api'
import { guard } from '@/lib/guard'
import { useAuth } from '@/stores/auth.store'
import { fmtDate, fmtDateTime } from '@shared/format'
import { roleOptionsQuery, send, useAdminMutation, usersQuery, type UserDTO } from './admin.api'

export const Route = createFileRoute('/_authorized/admin/users')({
  beforeLoad: guard('users.manage'),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(usersQuery), context.queryClient.ensureQueryData(roleOptionsQuery)]),
  pendingComponent: () => <DataTableSkeleton widths={[undefined, 220, 140, 110, 120, 56]} rows={5} />,
  component: UsersAdmin,
})

function UserDialog({ user, onClose }: { user?: UserDTO; onClose: () => void }) {
  const roles = useQuery(roleOptionsQuery).data ?? []
  const me = useAuth((s) => s.user)!
  const [v, setV] = useState({ name: user?.name ?? '', email: user?.email ?? '', roleId: user?.role.id ?? roles.find((r) => r.name === 'Viewer')?.id ?? '', password: '', active: user?.active ?? true })
  const save = useAdminMutation(
    () => user
      ? send('PATCH', `/users/${user.id}`, { name: v.name, roleId: v.roleId !== user.role.id ? v.roleId : undefined, active: v.active, password: v.password || undefined })
      : send('POST', '/users', { name: v.name, email: v.email, roleId: v.roleId, password: v.password }),
    { invalidate: [['admin', 'users']], success: user ? 'User updated' : 'User created', silent: true },
  )
  const err = save.error instanceof ApiError ? save.error : null
  const self = user?.id === me.id
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPopup className="sm:max-w-md">
        <Form className="contents" errors={err?.fields} onSubmit={(e) => { e.preventDefault(); save.mutate(undefined, { onSuccess: onClose }) }}>
          <DialogHeader>
            <DialogTitle>{user ? 'Edit user' : 'Add user'}</DialogTitle>
            <DialogDescription>{user ? user.email : 'They will be asked to change the password on first sign-in.'}</DialogDescription>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            <Field name="name"><FieldLabel>Name</FieldLabel><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required autoFocus /><FieldError /></Field>
            {!user && <Field name="email"><FieldLabel>Email</FieldLabel><Input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} required /><FieldError /></Field>}
            <Field name="roleId">
              <FieldLabel>Role</FieldLabel>
              <FilterSelect className="w-full" label="Role" value={v.roleId || undefined} disabled={self} options={roles.map((r) => ({ value: r.id, label: r.name }))} onChange={(roleId) => setV({ ...v, roleId: roleId ?? '' })} />
              {self && <FieldDescription>You cannot change your own role.</FieldDescription>}
              <FieldError />
            </Field>
            <Field name="password">
              <FieldLabel>{user ? 'Reset password' : 'Temporary password'}</FieldLabel>
              <Input type="password" autoComplete="new-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} required={!user} minLength={8} placeholder={user ? 'Leave empty to keep' : ''} />
              <FieldDescription>At least 8 characters.{user && ' Resetting signs them out everywhere.'}</FieldDescription>
              <FieldError />
            </Field>
            {user && !self && (
              <Field><FieldLabel>Active</FieldLabel><Switch checked={v.active} onCheckedChange={(active) => setV({ ...v, active })} /><FieldDescription>Disabled users cannot sign in.</FieldDescription></Field>
            )}
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" loading={save.isPending} disabled={!v.roleId}>Save</Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  )
}

/** Creates a one-time, 24h reset link to send the person (chat, email…). No email service needed. */
function ResetLinkDialog({ user, onClose }: { user: UserDTO; onClose: () => void }) {
  const create = useMutation({ mutationFn: () => api<{ token: string; expiresAt: string }>(`/users/${user.id}/reset-link`, { method: 'POST' }) })
  const url = create.data ? `${location.origin}/reset/${create.data.token}` : ''
  const [copied, setCopied] = useState(false)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogPopup className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Password reset link</DialogTitle>
          <DialogDescription>For {user.name}. Works once, for 24 hours. Creating a new link cancels the previous one.</DialogDescription>
        </DialogHeader>
        <DialogPanel className="space-y-3">
          {!create.data ? (
            <Button loading={create.isPending} onClick={() => create.mutate()}><KeyRoundIcon /> Create link</Button>
          ) : (
            <>
              <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Reset link" />
              <Button variant="outline" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true) }}>{copied ? <CheckIcon /> : <CopyIcon />} {copied ? 'Copied' : 'Copy link'}</Button>
              <p className="text-muted-foreground text-xs">Expires {fmtDateTime(create.data.expiresAt)}. Only send it to {user.name}.</p>
            </>
          )}
        </DialogPanel>
        <DialogFooter><DialogClose render={<Button variant="ghost" />}>Done</DialogClose></DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

function UsersAdmin() {
  const users = useSuspenseQuery(usersQuery).data
  const [editing, setEditing] = useState<UserDTO | 'new' | null>(null)
  const [resetFor, setResetFor] = useState<UserDTO | null>(null)
  const columns: Column<UserDTO>[] = [
    { id: 'name', header: 'Name', cell: (u) => <span className="flex min-w-0 items-center gap-2"><UserAvatar seed={u.id} name={u.name} className="size-7" /><Truncated className="font-medium">{u.name}</Truncated></span> },
    { id: 'email', header: 'Email', width: 240, cell: (u) => u.email },
    { id: 'role', header: 'Role', width: 140, cell: (u) => <Badge variant="outline">{u.role.name}</Badge> },
    { id: 'status', header: 'Status', width: 140, cell: (u) => !u.active ? <Badge variant="secondary">Disabled</Badge> : u.mustChangePassword ? <Badge variant="warning">Temp password</Badge> : <Badge variant="success">Active</Badge> },
    { id: 'created', header: 'Added', width: 120, cell: (u) => fmtDate(u.createdAt) },
    {
      id: 'actions', header: <span className="sr-only">Actions</span>, width: 96, align: 'right',
      cell: (u) => (
        <span className="inline-flex gap-1">
          <Button size="icon-sm" variant="outline" aria-label={`Edit ${u.name}`} onClick={() => setEditing(u)}><PencilIcon /></Button>
          <Button size="icon-sm" variant="outline" aria-label={`Password reset link for ${u.name}`} onClick={() => setResetFor(u)}><KeyRoundIcon /></Button>
        </span>
      ),
    },
  ]
  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Who can sign in, and with which role." actions={<Button onClick={() => setEditing('new')}><PlusIcon /> Add user</Button>} />
      <DataTable columns={columns} rows={users} getRowId={(u) => u.id} />
      {editing && <UserDialog user={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {resetFor && <ResetLinkDialog user={resetFor} onClose={() => setResetFor(null)} />}
    </div>
  )
}
