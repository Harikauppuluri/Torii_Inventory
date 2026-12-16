import { create } from 'zustand'
import type { Permission } from '@shared/permissions'

export interface SessionUser {
  id: string; email: string; name: string; role: string; permissions: string[]; mustChangePassword: boolean
}

interface AuthState {
  accessToken: string | null // memory only: never persisted, so XSS can't read it from storage
  user: SessionUser | null
  status: 'unknown' | 'authenticated' | 'anonymous'
  setSession: (accessToken: string, user: SessionUser) => void
  clear: () => void
}

export const useAuth = create<AuthState>()((set) => ({
  accessToken: null,
  user: null,
  status: 'unknown',
  setSession: (accessToken, user) => set({ accessToken, user, status: 'authenticated' }),
  clear: () => set({ accessToken: null, user: null, status: 'anonymous' }),
}))

export const hasPermission = (user: SessionUser | null, ...perms: Permission[]) =>
  !!user && perms.every((p) => user.permissions.includes(p))

/** Reactive permission check for components. */
export const useCan = (...perms: Permission[]) => useAuth((s) => hasPermission(s.user, ...perms))
