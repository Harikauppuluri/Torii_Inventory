import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import type { StockQuery } from '@shared/schemas'
import type { StockRow } from '../../../server/modules/stock'
import { api, qs } from '@/lib/api'
import { toastManager } from '@/components/ui/toast'

export type { StockRow }
export interface StockPage { rows: StockRow[]; total: number; totalQuantity: number; page: number; pageSize: number }
export interface Bucket { key: string; quantity: number; rows: number }
export interface StockSummary { quantity: number; rows: number; blocks: Bucket[]; floors: Bucket[]; areas: Bucket[]; categories: Bucket[]; conditions: Bucket[] }
export interface StockTxn { id: string; delta: number; reason: string; at: string; userName: string }

/** `base` is '/stock' for signed-in users or '/public/<token>/stock' for share links: same queries, scoped server-side. */
export const stockKeys = { all: ['stock'] as const }

export const stockListQuery = (q: Partial<StockQuery>, base = '/stock') =>
  queryOptions({
    queryKey: [...stockKeys.all, base, 'list', q],
    queryFn: () => api<StockPage>(`${base}${qs(q)}`),
    placeholderData: keepPreviousData, // keep the old page visible while the next loads: no table flicker
  })

export const stockSummaryQuery = (q: Partial<StockQuery> = {}, base = '/stock') =>
  queryOptions({
    queryKey: [...stockKeys.all, base, 'summary', q],
    queryFn: () => api<StockSummary>(`${base}/summary${qs(q)}`),
  })

export const stockHistoryQuery = (id: string) =>
  queryOptions({ queryKey: [...stockKeys.all, 'history', id], queryFn: () => api<StockTxn[]>(`/stock/${id}/history`) })

export interface StockInput {
  areaId: string; categoryId?: string; categoryName?: string; itemName: string; specification: string
  quantity: number; condition: string; assignee: string; issuedAt?: string | null; remarks: string; imageUrl: string; extra: Record<string, unknown>
}

function useInvalidate() {
  const qc = useQueryClient()
  return () => Promise.all([qc.invalidateQueries({ queryKey: stockKeys.all }), qc.invalidateQueries({ queryKey: ['config'] })])
}

export function useSaveStock() {
  const invalidate = useInvalidate()
  return useMutation({
    meta: { silent: true }, // the form shows field errors inline
    mutationFn: ({ id, ...body }: StockInput & { id?: string }) =>
      api<StockRow>(id ? `/stock/${id}` : '/stock', { method: id ? 'PUT' : 'POST', json: body }),
    onSuccess: (_r, v) => {
      toastManager.add({ type: 'success', title: v.id ? 'Stock updated' : 'Stock added' })
      return invalidate()
    },
  })
}

export function useTransferStock() {
  const invalidate = useInvalidate()
  return useMutation({
    meta: { silent: true },
    mutationFn: ({ id, ...body }: { id: string; toAreaId: string; quantity: number; reason: string }) =>
      api(`/stock/${id}/transfer`, { method: 'POST', json: body }),
    onSuccess: () => { toastManager.add({ type: 'success', title: 'Stock transferred' }); return invalidate() },
  })
}

export function useArchiveStock() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => api(`/stock/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toastManager.add({ type: 'success', title: 'Stock removed' }); return invalidate() },
  })
}

export interface StockTrends {
  months: string[]; byCondition: Record<string, number[]>
  staff: number[]; store: number[]; total: number[]; added: number[]; removed: number[]; issued: number[]
}
export const stockTrendsQuery = (q: Partial<StockQuery> & { months?: number; from?: string; to?: string } = {}, base = '/stock') =>
  queryOptions({
    queryKey: [...stockKeys.all, base, 'trends', q],
    queryFn: () => api<StockTrends>(`${base}/trends${qs(q)}`),
  })
