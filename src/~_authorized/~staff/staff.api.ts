import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { toastManager } from '@/components/ui/toast'
import { stockKeys } from '../~stock/stock.api'

export interface Person {
  id: string; name: string; email: string; department: string; active: boolean; createdAt: string
  images: string[]; videos: string[]
  holding: { quantity: number; lines: number }
}
export const peopleQuery = queryOptions({ queryKey: ['people'], queryFn: () => api<Person[]>('/people') })

export function useSavePerson() {
  const qc = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ id, ...body }: Partial<Person> & { name: string }) => api<Person>(id ? `/people/${id}` : '/people', { method: id ? 'PATCH' : 'POST', json: body }),
    onSuccess: () => {
      toastManager.add({ type: 'success', title: 'Saved' })
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['people'] }),
        qc.invalidateQueries({ queryKey: stockKeys.all }),
        qc.invalidateQueries({ queryKey: ['storage', 'usage'] }),
      ])
    },
  })
}

export function useSavePersonMedia() {
  const qc = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ id, images, videos }: { id: string; images: string[]; videos: string[] }) =>
      api<Person>(`/people/${id}/media`, { method: 'PATCH', json: { images, videos } }),
    onSuccess: () => {
      toastManager.add({ type: 'success', title: 'Media saved' })
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['people'] }),
        qc.invalidateQueries({ queryKey: ['storage', 'usage'] }),
      ])
    },
  })
}

/** Issue to a person or return from one; both move units between areas and refresh stock + people. */
export function useIssueReturn() {
  const qc = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ id, kind, ...body }: { id: string; kind: 'issue' | 'return'; toAreaId: string; quantity: number; assignee?: string; reason: string }) =>
      api(`/stock/${id}/${kind}`, { method: 'POST', json: body }),
    onSuccess: (_r, v) => {
      toastManager.add({ type: 'success', title: v.kind === 'issue' ? `Issued to ${v.assignee}` : 'Returned' })
      return Promise.all([qc.invalidateQueries({ queryKey: stockKeys.all }), qc.invalidateQueries({ queryKey: ['people'] })])
    },
  })
}
