import { useAuth, type SessionUser } from '@/stores/auth.store'

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string[]>) {
    super(message)
  }
}

type Session = { accessToken: string; user: SessionUser }

// One in-flight refresh shared by every request that hits a 401 at the same time.
let refreshing: Promise<boolean> | null = null
export function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    .then(async (r) => {
      if (!r.ok) return useAuth.getState().clear(), false
      const s = (await r.json()) as Session
      useAuth.getState().setSession(s.accessToken, s.user)
      return true
    })
    .catch(() => (useAuth.getState().clear(), false))
    .finally(() => { refreshing = null })
  return refreshing
}

async function toError(r: Response) {
  const body = await r.json().catch(() => null)
  const e = body?.error
  return new ApiError(r.status, e?.code ?? 'http_error', e?.message ?? `Request failed (${r.status})`, e?.fields)
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}, retry = true): Promise<T> {
  const { json, ...rest } = init
  const token = useAuth.getState().accessToken
  const r = await fetch(`/api${path}`, {
    ...rest,
    credentials: 'same-origin',
    headers: {
      ...(json !== undefined && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
      ...rest.headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  }).catch(() => {
    throw new ApiError(0, 'network', 'Network error. Check your connection and try again.')
  })
  if (r.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return api<T>(path, init, false)
  }
  if (!r.ok) throw await toError(r)
  return (r.status === 204 ? undefined : await r.json()) as T
}

export const qs = (params: object) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}
