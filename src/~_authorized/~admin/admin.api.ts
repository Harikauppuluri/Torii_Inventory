import { queryOptions, useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { toastManager } from '@/components/ui/toast'

export interface UserDTO { id: string; name: string; email: string; active: boolean; mustChangePassword: boolean; createdAt: string; role: { id: string; name: string } }
export interface RoleDTO { id: string; name: string; description: string; permissions: string[]; isSystem: boolean; userCount: number }
export interface ShareLinkDTO {
  id: string; name: string; blockIds: string[]; floorIds: string[]; categoryIds: string[]; hiddenFields: string[]
  expiresAt: string | null; revokedAt: string | null; createdAt: string; token?: string
}

export const usersQuery = queryOptions({ queryKey: ['admin', 'users'], queryFn: () => api<UserDTO[]>('/users') })
export const rolesQuery = queryOptions({ queryKey: ['admin', 'roles'], queryFn: () => api<RoleDTO[]>('/roles') })
export const roleOptionsQuery = queryOptions({ queryKey: ['admin', 'roles', 'options'], queryFn: () => api<{ id: string; name: string }[]>('/roles/options') })
export const shareLinksQuery = queryOptions({ queryKey: ['admin', 'share-links'], queryFn: () => api<ShareLinkDTO[]>('/share-links') })

/**
 * One mutation shape for every admin screen: call the API, toast, refresh what changed.
 * `silent` forms render field errors inline instead of a toast.
 */
export function useAdminMutation<V, R = unknown>(
  fn: (v: V) => Promise<R>,
  opts: { invalidate: QueryKey[]; success?: string | ((r: R, v: V) => string); silent?: boolean },
) {
  const qc = useQueryClient()
  return useMutation({
    meta: { silent: opts.silent },
    mutationFn: fn,
    onSuccess: (r, v) => {
      if (opts.success) toastManager.add({ type: 'success', title: typeof opts.success === 'function' ? opts.success(r, v) : opts.success })
      return Promise.all(opts.invalidate.map((queryKey) => qc.invalidateQueries({ queryKey })))
    },
  })
}

export const send = <R = unknown>(method: string, path: string, json?: unknown) => api<R>(path, { method, json })
