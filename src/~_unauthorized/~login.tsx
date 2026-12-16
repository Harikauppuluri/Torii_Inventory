import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Logo } from '@/components/brand/logo'
import { ApiError, api } from '@/lib/api'
import { ensureSession } from '@/lib/guard'
import { useAuth, type SessionUser } from '@/stores/auth.store'

export const Route = createFileRoute('/_unauthorized/login')({
  validateSearch: z.object({ redirect: z.string().optional().catch(undefined) }),
  beforeLoad: async ({ search }) => {
    if (await ensureSession()) throw redirect({ href: safeRedirect(search.redirect) })
  },
  component: LoginPage,
})

// Only same-app paths: never bounce to an external URL taken from the query string.
const safeRedirect = (r?: string) => (r && r.startsWith('/') && !r.startsWith('//') ? r : '/')

function LoginPage() {
  const { redirect: to } = Route.useSearch()
  const navigate = useNavigate()
  const login = useMutation({
    meta: { silent: true },
    mutationFn: (body: { email: string; password: string }) => api<{ accessToken: string; user: SessionUser }>('/auth/login', { method: 'POST', json: body }),
    onSuccess: ({ accessToken, user }) => {
      useAuth.getState().setSession(accessToken, user)
      navigate({ href: safeRedirect(to), replace: true })
    },
  })
  const err = login.error instanceof ApiError ? login.error : null

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Logo withWord className="mx-auto mb-3 size-24 rounded-2xl p-2" />
          <CardTitle className="text-lg">Sign in</CardTitle>
          <CardDescription>Inventory management</CardDescription>
        </CardHeader>
        <CardPanel>
          <Form
            className="flex flex-col gap-4"
            errors={err?.fields}
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              login.mutate({ email: String(f.get('email')), password: String(f.get('password')) })
            }}
          >
            {err && !err.fields && (
              <Alert variant="error"><AlertDescription>{err.message}</AlertDescription></Alert>
            )}
            <Field name="email">
              <FieldLabel>Email</FieldLabel>
              <Input name="email" type="email" autoComplete="username" required autoFocus />
              <FieldError />
            </Field>
            <Field name="password">
              <FieldLabel>Password</FieldLabel>
              <Input name="password" type="password" autoComplete="current-password" required />
              <FieldError />
            </Field>
            <Button type="submit" className="w-full" loading={login.isPending}>Sign in</Button>
            <p className="text-center text-muted-foreground text-xs">Forgot your password? Ask an admin for a reset link.</p>
          </Form>
        </CardPanel>
      </Card>
    </main>
  )
}
