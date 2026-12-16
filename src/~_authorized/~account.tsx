import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { UserAvatar } from '@/components/user-avatar'
import { useMutation } from '@tanstack/react-query'
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { toastManager } from '@/components/ui/toast'
import { PageHeader } from '@/components/page-header'
import { ApiError, api } from '@/lib/api'
import { useAuth, type SessionUser } from '@/stores/auth.store'

export const Route = createFileRoute('/_authorized/account')({ component: AccountPage })

function ProfileCard() {
  const user = useAuth((s) => s.user)!
  const [name, setName] = useState(user.name)
  const save = useMutation({
    meta: { silent: true },
    mutationFn: () => api<SessionUser>('/auth/me', { method: 'PATCH', json: { name } }),
    onSuccess: (u) => {
      const { accessToken } = useAuth.getState()
      useAuth.getState().setSession(accessToken!, u)
      toastManager.add({ type: 'success', title: 'Profile updated' })
    },
  })
  const err = save.error instanceof ApiError ? save.error : null
  return (
    <Card className="max-w-lg">
      <CardHeader className="flex flex-row items-center gap-3">
        <UserAvatar seed={user.id} name={user.name} className="size-12 rounded-xl" />
        <div className="min-w-0"><CardTitle className="text-base">Profile</CardTitle><CardDescription>{user.email} · {user.role}</CardDescription></div>
      </CardHeader>
      <CardPanel>
        <Form className="flex flex-col gap-4" errors={err?.fields} onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <Field name="name"><FieldLabel>Display name</FieldLabel><Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} /><FieldError /></Field>
          <Button type="submit" className="self-start" disabled={!name.trim() || name === user.name} loading={save.isPending}>Save</Button>
        </Form>
      </CardPanel>
    </Card>
  )
}

function AccountPage() {
  const user = useAuth((s) => s.user)!
  const change = useMutation({
    meta: { silent: true },
    mutationFn: (body: { currentPassword: string; newPassword: string }) =>
      api<{ accessToken: string; user: SessionUser }>('/auth/change-password', { method: 'POST', json: body }),
    onSuccess: ({ accessToken, user }) => {
      useAuth.getState().setSession(accessToken, user)
      toastManager.add({ type: 'success', title: 'Password changed', description: 'Other devices have been signed out.' })
    },
  })
  const err = change.error instanceof ApiError ? change.error : null
  return (
    <div className="space-y-6">
      <PageHeader title="Account" description={`${user.name} · ${user.email} · ${user.role}`} />
      <ProfileCard />
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle className="text-base">Change password</CardTitle>
          <CardDescription>Use at least 8 characters. Changing it signs you out everywhere else.</CardDescription>
        </CardHeader>
        <CardPanel>
          <Form
            className="flex flex-col gap-4"
            errors={err?.fields}
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              const f = new FormData(form)
              if (f.get('newPassword') !== f.get('confirm')) return toastManager.add({ type: 'error', title: 'Passwords do not match' })
              change.mutate(
                { currentPassword: String(f.get('currentPassword')), newPassword: String(f.get('newPassword')) },
                { onSuccess: () => form.reset() },
              )
            }}
          >
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            <Field name="currentPassword">
              <FieldLabel>Current password</FieldLabel>
              <Input name="currentPassword" type="password" autoComplete="current-password" required />
              <FieldError />
            </Field>
            <Field name="newPassword">
              <FieldLabel>New password</FieldLabel>
              <Input name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
              <FieldDescription>At least 8 characters.</FieldDescription>
              <FieldError />
            </Field>
            <Field name="confirm">
              <FieldLabel>Confirm new password</FieldLabel>
              <Input name="confirm" type="password" autoComplete="new-password" minLength={8} required />
              <FieldError />
            </Field>
            <Button type="submit" className="self-start" loading={change.isPending}>Change password</Button>
          </Form>
        </CardPanel>
      </Card>
    </div>
  )
}
