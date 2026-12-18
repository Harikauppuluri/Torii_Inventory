import { z } from 'zod'
import { ALL_PERMISSIONS } from './permissions.js'
import { imageUrlSchema, mediaUrlSchema } from './fields.js'

const id = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id')
export const objectId = id
const name = z.string().trim().min(1, 'Required').max(120)

export const loginSchema = z.object({ email: z.email().trim().toLowerCase(), password: z.string().min(1, 'Required') })
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'At least 8 characters'),
})

export const userCreateSchema = z.object({
  name, email: z.email().trim().toLowerCase(), roleId: id, password: z.string().min(8, 'At least 8 characters'),
})
export const userUpdateSchema = z.object({
  name: name.optional(), roleId: id.optional(), active: z.boolean().optional(),
  password: z.string().min(8, 'At least 8 characters').optional(),
})

export const roleSchema = z.object({
  name, description: z.string().max(300).default(''),
  permissions: z.array(z.enum(ALL_PERMISSIONS as [string, ...string[]])),
})

export const blockSchema = z.object({ name, order: z.number().int().default(0), active: z.boolean().default(true) })
export const floorSchema = blockSchema.extend({ blockId: id })
export const areaSchema = blockSchema.extend({ floorId: id, kind: z.enum(['ROOM', 'STAFF', 'STORE']).default('ROOM') })
export const categorySchema = blockSchema

export const fieldDefSchema = z.object({
  key: z.string().trim().regex(/^[a-zA-Z][a-zA-Z0-9]*$/, 'Letters and digits, starting with a letter'),
  label: name,
  type: z.enum(['text', 'number', 'date', 'select']),
  required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1)).default([]),
  order: z.number().int().default(0),
  showInTable: z.boolean().default(true),
  inTemplate: z.boolean().default(true),
  sensitive: z.boolean().default(false),
  optionStatus: z.record(z.string(), z.enum(['good', 'warning', 'critical', 'neutral'])).optional(),
})

export const settingsSchema = z.object({
  orgName: z.string().trim().min(1).max(80),
  locale: z.string().trim().min(2).max(20),
  areaKindLabels: z.object({ ROOM: name, STORE: name, STAFF: name }),
})

export const STATUSES = ['good', 'warning', 'critical', 'neutral'] as const
export type Status = (typeof STATUSES)[number]

export const personSchema = z.object({
  name,
  email: z.union([z.email(), z.literal('')]).default(''),
  department: z.string().trim().max(80).default(''),
  active: z.boolean().default(true),
  images: z.array(mediaUrlSchema).max(20).default([]),
  videos: z.array(mediaUrlSchema).max(10).default([]),
})
export const personMediaSchema = personSchema.pick({ images: true, videos: true })
export const issueSchema = z.object({ toAreaId: id, assignee: name, quantity: z.number().int().min(1), reason: z.string().trim().max(200).default('') })
export const returnSchema = z.object({ toAreaId: id, quantity: z.number().int().min(1), reason: z.string().trim().max(200).default('') })
export const profileSchema = z.object({ name })
export const resetPasswordSchema = z.object({ token: z.string().min(20).max(200), newPassword: z.string().min(8, 'At least 8 characters') })
export const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  userId: id.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
})

export const stockQuerySchema = z.object({
  q: z.string().trim().optional(),
  blockId: id.optional(),
  floorId: id.optional(),
  areaId: id.optional(),
  categoryId: id.optional(),
  condition: z.string().optional(),
  assignee: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(1000).default(10),
  sort: z.enum(['item', 'category', 'quantity', 'updatedAt', 'area']).default('updatedAt'),
  dir: z.enum(['asc', 'desc']).default('desc'),
})
export type StockQuery = z.infer<typeof stockQuerySchema>

export const stockInputSchema = z.object({
  areaId: id,
  categoryId: id.optional(),
  categoryName: z.string().trim().optional(), // create inline if new
  itemName: name,
  specification: z.string().trim().default(''),
  quantity: z.number().int().min(0),
  condition: z.string().trim().default(''),
  assignee: z.string().trim().default(''),
  issuedAt: z.coerce.date().nullish(),
  remarks: z.string().trim().default(''),
  imageUrl: imageUrlSchema.default(''),
  extra: z.record(z.string(), z.unknown()).default({}),
}).refine((v) => v.categoryId || v.categoryName, { message: 'Category is required', path: ['categoryId'] })

export const adjustSchema = z.object({ delta: z.number().int().refine((n) => n !== 0, 'Cannot be zero'), reason: z.string().trim().max(200).default('') })
export const transferSchema = z.object({ toAreaId: id, quantity: z.number().int().min(1), reason: z.string().trim().max(200).default('') })

export const shareLinkSchema = z.object({
  name,
  blockIds: z.array(id).default([]),
  floorIds: z.array(id).default([]),
  categoryIds: z.array(id).default([]),
  hiddenFields: z.array(z.string()).default([]),
  expiresAt: z.coerce.date().nullish(),
})

export const importJobSchema = z.object({
  fileName: z.string().max(200),
  fileHash: z.string().regex(/^[a-f0-9]{64}$/),
  totalRows: z.number().int().min(1).max(200_000),
  chunkSize: z.number().int().min(1).max(1000),
  mode: z.enum(['add', 'set']), // add = increase matching lines, set = overwrite their quantity
  createMissing: z.boolean(),
})
export const importChunkSchema = z.object({ startRow: z.number().int().min(0), rows: z.array(z.record(z.string(), z.unknown())).max(1000) })
