import { Router } from 'express'
import { prisma } from '../prisma.js'
import { HttpError, param, parse } from '../http.js'
import { requirePermission } from '../middleware/auth.js'
import { DEFAULT_SETTINGS } from '../bootstrap.js'
import { isCoreKey } from '../../shared/fields.js'
import { areaSchema, blockSchema, categorySchema, fieldDefSchema, floorSchema, settingsSchema } from '../../shared/schemas.js'

export async function getSettings() {
  const rows = await prisma.setting.findMany()
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) } as typeof DEFAULT_SETTINGS
}

export async function getLocationTree(where: { blockIds?: string[]; floorIds?: string[] } = {}) {
  return prisma.block.findMany({
    where: where.blockIds?.length ? { id: { in: where.blockIds } } : undefined,
    orderBy: [{ order: 'asc' }, { name: 'asc' }],
    include: {
      floors: {
        where: where.floorIds?.length ? { id: { in: where.floorIds } } : undefined,
        orderBy: [{ order: 'asc' }, { name: 'asc' }],
        include: { areas: { orderBy: [{ order: 'asc' }, { name: 'asc' }] } },
      },
    },
  })
}

export const getFields = () => prisma.fieldDef.findMany({ orderBy: { order: 'asc' } })

/** Everything the UI needs to render labels, filters and forms. One cached query on the client. */
export const configRouter = Router()
configRouter.get('/', async (req, res) => {
  const [settings, fields, locations, categories] = await Promise.all([
    getSettings(), getFields(), getLocationTree(),
    prisma.category.findMany({ orderBy: [{ order: 'asc' }, { name: 'asc' }] }),
  ])
  const canPrivate = req.user!.permissions.has('staff.viewPrivate')
  res.json({ settings, fields: fields.filter((f) => canPrivate || !f.sensitive), locations, categories })
})

// Name suggestions for the entry form, so people pick existing items instead of creating near-duplicates.
configRouter.get('/items', async (req, res) => {
  const categoryId = typeof req.query.categoryId === 'string' && /^[a-f0-9]{24}$/i.test(req.query.categoryId) ? req.query.categoryId : undefined
  const items = await prisma.item.findMany({ where: { categoryId }, select: { name: true, specification: true }, orderBy: { name: 'asc' }, take: 500 })
  res.json({ names: [...new Set(items.map((i) => i.name))], specifications: [...new Set(items.map((i) => i.specification).filter(Boolean))] })
})

export const adminConfigRouter = Router()

// ── Settings
adminConfigRouter.put('/settings', requirePermission('settings.manage'), async (req, res) => {
  const data = parse(settingsSchema, req.body)
  for (const [key, value] of Object.entries(data)) await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
  res.json(await getSettings())
})

// ── Locations. Delete only when unused; otherwise deactivate (keeps history intact).
const L = requirePermission('locations.manage')
adminConfigRouter.post('/blocks', L, async (req, res) => { res.status(201).json(await prisma.block.create({ data: parse(blockSchema, req.body) })) })
adminConfigRouter.patch('/blocks/:id', L, async (req, res) => {
  res.json(await prisma.block.update({ where: { id: param(req, 'id') }, data: parse(blockSchema.partial(), req.body) }))
})
adminConfigRouter.delete('/blocks/:id', L, async (req, res) => {
  const id = param(req, 'id')
  if (await prisma.floor.count({ where: { blockId: id } })) throw new HttpError(409, 'in_use', 'Remove its floors first, or deactivate it instead')
  await prisma.block.delete({ where: { id } })
  res.status(204).end()
})

adminConfigRouter.post('/floors', L, async (req, res) => { res.status(201).json(await prisma.floor.create({ data: parse(floorSchema, req.body) })) })
adminConfigRouter.patch('/floors/:id', L, async (req, res) => {
  const { blockId: _ignored, ...data } = parse(floorSchema.partial(), req.body)
  res.json(await prisma.floor.update({ where: { id: param(req, 'id') }, data }))
})
adminConfigRouter.delete('/floors/:id', L, async (req, res) => {
  const id = param(req, 'id')
  if (await prisma.area.count({ where: { floorId: id } })) throw new HttpError(409, 'in_use', 'Remove its areas first, or deactivate it instead')
  await prisma.floor.delete({ where: { id } })
  res.status(204).end()
})

adminConfigRouter.post('/areas', L, async (req, res) => { res.status(201).json(await prisma.area.create({ data: parse(areaSchema, req.body) })) })
adminConfigRouter.patch('/areas/:id', L, async (req, res) => {
  const { floorId: _ignored, ...data } = parse(areaSchema.partial(), req.body)
  res.json(await prisma.area.update({ where: { id: param(req, 'id') }, data }))
})
adminConfigRouter.delete('/areas/:id', L, async (req, res) => {
  const id = param(req, 'id')
  if (await prisma.stock.count({ where: { areaId: id } })) throw new HttpError(409, 'in_use', 'This area holds stock. Move it or deactivate the area instead')
  await prisma.area.delete({ where: { id } })
  res.status(204).end()
})

// ── Categories
const C = requirePermission('categories.manage')
adminConfigRouter.post('/categories', C, async (req, res) => { res.status(201).json(await prisma.category.create({ data: parse(categorySchema, req.body) })) })
adminConfigRouter.patch('/categories/:id', C, async (req, res) => {
  res.json(await prisma.category.update({ where: { id: param(req, 'id') }, data: parse(categorySchema.partial(), req.body) }))
})
adminConfigRouter.delete('/categories/:id', C, async (req, res) => {
  const id = param(req, 'id')
  if (await prisma.item.count({ where: { categoryId: id } })) throw new HttpError(409, 'in_use', 'This category has items. Deactivate it instead')
  await prisma.category.delete({ where: { id } })
  res.status(204).end()
})

// ── Fields. Core fields: key/type are locked (code depends on them); label, order, visibility, options stay editable.
const F = requirePermission('fields.manage')
adminConfigRouter.post('/fields', F, async (req, res) => {
  const data = parse(fieldDefSchema, req.body)
  if (isCoreKey(data.key)) throw new HttpError(409, 'conflict', 'This key is reserved')
  res.status(201).json(await prisma.fieldDef.create({ data: { ...data, system: false } }))
})
adminConfigRouter.patch('/fields/:id', F, async (req, res) => {
  const id = param(req, 'id')
  const current = await prisma.fieldDef.findUniqueOrThrow({ where: { id } })
  const data = parse(fieldDefSchema.partial(), req.body)
  if (current.system) {
    delete data.key
    delete data.type
    if (['block', 'floor', 'area', 'category', 'item', 'quantity'].includes(current.key)) delete data.required
  }
  res.json(await prisma.fieldDef.update({ where: { id }, data }))
})
adminConfigRouter.delete('/fields/:id', F, async (req, res) => {
  const id = param(req, 'id')
  const f = await prisma.fieldDef.findUniqueOrThrow({ where: { id } })
  if (f.system) throw new HttpError(400, 'system_field', 'Core fields cannot be deleted. Hide them instead')
  await prisma.fieldDef.delete({ where: { id } })
  res.status(204).end()
})
