import { z } from 'zod'

// URL is the source of truth for table state: shareable, bookmarkable, back-button friendly.
export const stockSearchSchema = z.object({
  q: z.string().optional().catch(undefined),
  blockId: z.string().optional().catch(undefined),
  floorId: z.string().optional().catch(undefined),
  areaId: z.string().optional().catch(undefined),
  categoryId: z.string().optional().catch(undefined),
  condition: z.string().optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
  pageSize: z.number().int().min(1).max(100).optional().catch(undefined),
  sort: z.enum(['item', 'category', 'quantity', 'updatedAt', 'area']).optional().catch(undefined),
  dir: z.enum(['asc', 'desc']).optional().catch(undefined),
})
export type StockSearch = z.infer<typeof stockSearchSchema>

export const withDefaults = (s: StockSearch) => ({ page: 1, pageSize: 10, sort: 'updatedAt' as const, dir: 'desc' as const, ...s })
