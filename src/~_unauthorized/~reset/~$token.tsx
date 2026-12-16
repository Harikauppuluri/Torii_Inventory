import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { queryOptions, useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { toastManager } from '@/components/ui/toast'
import { Logo } from '@/components/brand/logo'
import { ApiError, api } from '@/lib/api'

const resetQuery = (token: string) => queryOptions({ queryKey: ['reset', token], queryFn: () => api<{ email: string; expiresAt: string }>(`/auth/reset/${token}`) })

/** Public page for a one-time reset link an admin created. Expired/used links show the route's error state (410). */
export const Route = createFileRoute('/_unauthorized/reset/$token')({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(resetQuery(params.token)),
  component: ResetPage,
})

function ResetPage() {
  const { token } = Route.useParams()
  const { email } = useSuspenseQuery(resetQuery(token)).data
  const navigate = useNavigate()
  const reset = useMutation({
    meta: { silent: true },
    mutationFn: (newPassword: string) => api('/auth/reset', { method: 'POST', json: { token, newPassword } }),
    onSuccess: () => { toastManager.add({ type: 'success', title: 'Password set', description: 'Sign in with your new password.' }); navigate({ to: '/login', replace: true }) },
  })
  const err = reset.error instanceof ApiError ? reset.error : null
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Logo withWord className="mx-auto mb-3 size-20 rounded-2xl p-2" />
          <CardTitle className="text-lg">Set a new password</CardTitle>
          <CardDescription>{email}</CardDescription>
        </CardHeader>
        <CardPanel>
          <Form className="flex flex-col gap-4" errors={err?.fields} onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            if (f.get('p1') !== f.get('p2')) return toastManager.add({ type: 'error', title: 'Passwords do not match' })
            reset.mutate(String(f.get('p1')))
          }}>
            {err && !err.fields && <p role="alert" className="text-destructive-foreground text-sm">{err.message}</p>}
            <Field name="newPassword"><FieldLabel>New password</FieldLabel><Input name="p1" type="password" autoComplete="new-password" minLength={8} required autoFocus /><FieldDescription>At least 8 characters.</FieldDescription><FieldError /></Field>
            <Field><FieldLabel>Confirm</FieldLabel><Input name="p2" type="password" autoComplete="new-password" minLength={8} required /></Field>
            <Button type="submit" loading={reset.isPending}>Set password</Button>
            <Link to="/login" className="text-center text-muted-foreground text-xs">Back to sign in</Link>
          </Form>
        </CardPanel>
      </Card>
    </main>
  )
}
