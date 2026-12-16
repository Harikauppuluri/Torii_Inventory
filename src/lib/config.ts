import { queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { FieldDefDTO } from '@shared/fields'
import type { Status } from '@shared/schemas'
import { setLocale } from '@shared/format'
import { api } from './api'

export interface AreaDTO { id: string; name: string; kind: 'ROOM' | 'STAFF' | 'STORE'; order: number; active: boolean; floorId: string }
export interface FloorDTO { id: string; name: string; order: number; active: boolean; blockId: string; areas: AreaDTO[] }
export interface BlockDTO { id: string; name: string; order: number; active: boolean; floors: FloorDTO[] }
export interface CategoryDTO { id: string; name: string; order: number; active: boolean }
export interface FieldDTO extends FieldDefDTO { id: string }
export interface AppConfig {
  settings: { orgName: string; locale: string; areaKindLabels: Record<AreaDTO['kind'], string> }
  fields: FieldDTO[]
  locations: BlockDTO[]
  categories: CategoryDTO[]
}

export const configQuery = queryOptions({
  queryKey: ['config'],
  queryFn: async () => {
    const c = await api<AppConfig>('/config')
    setLocale(c.settings.locale)
    return c
  },
  staleTime: 5 * 60_000,
})

/** Lookup helpers derived from config: labels by field key, names by id. */
export function indexConfig(c: Pick<AppConfig, 'fields' | 'locations' | 'categories' | 'settings'>) {
  const blockById = new Map(c.locations.map((b) => [b.id, b]))
  const floorById = new Map(c.locations.flatMap((b) => b.floors.map((f) => [f.id, { ...f, block: b }] as const)))
  const areaById = new Map(c.locations.flatMap((b) => b.floors.flatMap((f) => f.areas.map((a) => [a.id, { ...a, floor: f, block: b }] as const))))
  const categoryById = new Map(c.categories.map((x) => [x.id, x]))
  const fieldByKey = new Map(c.fields.map((f) => [f.key, f]))
  const label = (key: string, fallback = key) => fieldByKey.get(key)?.label ?? fallback
  const kindLabel = (kind: AreaDTO['kind']) => c.settings.areaKindLabels?.[kind] ?? kind
  /** Status an admin assigned to a condition option (Fields & labels); drives its colour everywhere. */
  const statusMap = (fieldByKey.get('condition')?.optionStatus ?? {}) as Record<string, Status>
  const statusOf = (condition: string): Status | undefined => (condition ? statusMap[condition] : undefined)
  return { blockById, floorById, areaById, categoryById, fieldByKey, label, kindLabel, statusOf }
}

export function useConfig() {
  const { data } = useSuspenseQuery(configQuery)
  const index = useMemo(() => indexConfig(data), [data])
  return { ...data, ...index }
}

export type IndexedConfig = AppConfig & ReturnType<typeof indexConfig>
