import { redirect } from '@tanstack/react-router'
import type { Permission } from '@shared/permissions'
import { hasPermission, useAuth } from '@/stores/auth.store'
import { ApiError, refreshSession } from './api'

/** Resolve the session once per page load (the refresh cookie survives reloads; the access token does not). */
export async function ensureSession() {
  if (useAuth.getState().status === 'unknown') await refreshSession()
  return useAuth.getState().status === 'authenticated'
}

export async function requireSession(href: string) {
  if (!(await ensureSession())) throw redirect({ to: '/login', search: { redirect: href } })
}

/** Route-level permission gate: renders the route's 403 state instead of the page. */
export const guard = (...perms: Permission[]) => () => {
  if (!hasPermission(useAuth.getState().user, ...perms)) throw new ApiError(403, 'forbidden', 'You do not have permission to view this page.')
}
