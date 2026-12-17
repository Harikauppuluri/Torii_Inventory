import { Router, type Request } from 'express'
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { prisma } from '../prisma.js'
import { HttpError, param, parse } from '../http.js'
import { can, requirePermission } from '../middleware/auth.js'
import { deleteBlob } from './uploads.js'
import { imageUrlSchema } from '../../shared/fields.js'
import { adjustSchema, issueSchema, returnSchema, stockInputSchema, stockQuerySchema, transferSchema, type StockQuery } from '../../shared/schemas.js'

type Tx = Prisma.TransactionClient

/** Access rules for one request: share-link scope + which fields to strip. */
export interface Scope { blockIds?: string[]; floorIds?: string[]; categoryIds?: string[]; hidden: Set<string> }

export async function scopeFor(req: Request): Promise<Scope> {
  if (can(req, 'staff.viewPrivate')) return { hidden: new Set() }
  const sensitive = await prisma.fieldDef.findMany({ where: { sensitive: true }, select: { key: true } })
  return { hidden: new Set(sensitive.map((f) => f.key)) }
}

const restrict = (requested: string | undefined, allowed: string[] | undefined) =>
  allowed?.length ? (requested ? (allowed.includes(requested) ? requested : '__none__') : { in: allowed }) : requested

export async function buildWhere(q: Partial<StockQuery>, scope: Scope): Promise<Prisma.StockWhereInput> {
  const where: Prisma.StockWhereInput = {
    archived: false,
    blockId: restrict(q.blockId, scope.blockIds),
    floorId: restrict(q.floorId, scope.floorIds),
    categoryId: restrict(q.categoryId, scope.categoryIds),
    areaId: q.areaId,
    condition: q.condition || undefined,
    ...(q.assignee && !scope.hidden.has('assignee') && { assignee: q.assignee }),
  }
  // '__none__' = filter outside the link's scope → match nothing (it's not a valid ObjectId, so short-circuit).
  if ([where.blockId, where.floorId, where.categoryId].includes('__none__')) return { id: { in: [] } }
  if (q.q) {
    const contains = { contains: q.q, mode: 'insensitive' as const }
    // Mongo can't filter across collections in one query: resolve matching ids first, then OR them.
    const [items, cats, areas] = await Promise.all([
      prisma.item.findMany({ where: { OR: [{ name: contains }, { specification: contains }] }, select: { id: true } }),
      prisma.category.findMany({ where: { name: contains }, select: { id: true } }),
      prisma.area.findMany({ where: { name: contains }, select: { id: true } }),
    ])
    where.OR = [
      { itemId: { in: items.map((i) => i.id) } },
      { categoryId: { in: cats.map((c) => c.id) } },
      { areaId: { in: areas.map((a) => a.id) } },
      { remarks: contains },
      ...(scope.hidden.has('assignee') ? [] : [{ assignee: contains }]),
    ]
  }
  return where
}

const include = {
  item: { select: { id: true, name: true, specification: true, category: { select: { id: true, name: true } } } },
  area: { select: { id: true, name: true, kind: true, floor: { select: { id: true, name: true, block: { select: { id: true, name: true } } } } } },
} satisfies Prisma.StockInclude
type StockWithRefs = Prisma.StockGetPayload<{ include: typeof include }>

export function toRow(s: StockWithRefs, hidden: Set<string>) {
  const extra = Object.fromEntries(Object.entries((s.extra as Record<string, unknown>) ?? {}).filter(([k]) => !hidden.has(k)))
  const row = {
    id: s.id,
    quantity: s.quantity,
    condition: s.condition,
    assignee: s.assignee,
    issuedAt: s.issuedAt,
    remarks: s.remarks,
    imageUrl: s.imageUrl,
    specification: s.item.specification,
    extra,
    updatedAt: s.updatedAt,
    item: { id: s.item.id, name: s.item.name },
    category: s.item.category,
    area: { id: s.area.id, name: s.area.name, kind: s.area.kind },
    floor: { id: s.area.floor.id, name: s.area.floor.name },
    block: s.area.floor.block,
  }
  for (const k of ['assignee', 'issuedAt', 'remarks', 'condition', 'specification'] as const) if (hidden.has(k)) delete (row as Partial<typeof row>)[k]
  if (hidden.has('image')) delete (row as Partial<typeof row>).imageUrl
  return row
}
export type StockRow = ReturnType<typeof toRow>

const ORDER: Record<StockQuery['sort'], (d: 'asc' | 'desc') => Prisma.StockOrderByWithRelationInput> = {
  item: (d) => ({ item: { name: d } }),
  category: (d) => ({ categoryId: d }),
  area: (d) => ({ area: { name: d } }),
  quantity: (d) => ({ quantity: d }),
  updatedAt: (d) => ({ updatedAt: d }),
}

export async function listStock(query: unknown, scope: Scope) {
  const q = parse(stockQuerySchema, query)
  const where = await buildWhere(q, scope)
  const [rows, total, sum] = await Promise.all([
    prisma.stock.findMany({
      where, include,
      orderBy: [ORDER[q.sort](q.dir), { id: 'asc' }], // id tiebreak = stable pages
      skip: (q.page - 1) * q.pageSize, take: q.pageSize,
    }),
    prisma.stock.count({ where }),
    prisma.stock.aggregate({ where, _sum: { quantity: true } }),
  ])
  return { rows: rows.map((r) => toRow(r, scope.hidden)), total, totalQuantity: sum._sum.quantity ?? 0, page: q.page, pageSize: q.pageSize }
}

export async function summarize(query: unknown, scope: Scope) {
  const q = parse(stockQuerySchema.partial(), query)
  const where = await buildWhere(q, scope)
  const by = async (field: 'blockId' | 'floorId' | 'areaId' | 'categoryId' | 'condition') => {
    const g = await prisma.stock.groupBy({ by: [field], where, _sum: { quantity: true }, _count: { _all: true } })
    return g.map((r) => ({ key: r[field] as string, quantity: r._sum.quantity ?? 0, rows: r._count._all }))
  }
  const [total, blocks, floors, areas, categories, conditions] = await Promise.all([
    prisma.stock.aggregate({ where, _sum: { quantity: true }, _count: { _all: true } }),
    by('blockId'), by('floorId'), by('areaId'), by('categoryId'), by('condition'),
  ])
  return { quantity: total._sum.quantity ?? 0, rows: total._count._all, blocks, floors, areas, categories, conditions }
}

/**
 * Month-end running totals rebuilt from the history: units per condition, and units with staff / in store.
 * ponytail: replays every txn for the scoped lines in memory — fine to ~100k txns; switch to a $group pipeline beyond that.
 */
export async function trends(query: unknown, scope: Scope) {
  const ym = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM')
  const q = parse(stockQuerySchema.partial().extend({ months: z.coerce.number().int().min(1).max(60).default(12), from: ym.optional(), to: ym.optional() })
    .refine((v) => !v.from || !v.to || v.from <= v.to, { message: 'Start must be before end', path: ['from'] }), query)
  const { archived: _all, ...where } = await buildWhere(q, scope) // archived lines still count for the months they existed
  const lines = await prisma.stock.findMany({ where, select: { id: true, area: { select: { kind: true } } } })
  const kind = new Map(lines.map((l) => [l.id, l.area.kind]))
  const txns = await prisma.stockTxn.findMany({ where: { stockId: { in: [...kind.keys()] } }, select: { stockId: true, delta: true, condition: true, at: true, reason: true }, orderBy: { at: 'asc' } })

  // Either an explicit from..to (YYYY-MM, inclusive, max 60 months) or the last N months up to now.
  const end = q.to ? new Date(`${q.to}-01T00:00:00Z`) : new Date()
  const start = q.from ? new Date(`${q.from}-01T00:00:00Z`) : new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - (q.months - 1), 1))
  const span = Math.min(60, (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth() + 1)
  const months = Array.from({ length: span }, (_, i) =>
    new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1)).toISOString().slice(0, 7))
  const conditions = new Map<string, number>()
  const byCondition: Record<string, number[]> = {}
  const staff: number[] = [], store: number[] = [], total: number[] = [], added: number[] = [], removed: number[] = [], issued: number[] = []
  // Moves (transfer, issue, return, condition change) are -n/+n pairs written by this server: not new or lost stock.
  const isMove = (reason: string) => /^(Transferred|Issued to|Returned by|Condition:)/.test(reason)
  let running = { staff: 0, store: 0, total: 0 }
  let t = 0
  for (const [m, month] of months.entries()) {
    const end = month
    let inflow = 0, outflow = 0, issuedNow = 0
    for (; t < txns.length && txns[t].at.toISOString().slice(0, 7) <= end; t++) {
      const x = txns[t]
      conditions.set(x.condition, (conditions.get(x.condition) ?? 0) + x.delta)
      const k = kind.get(x.stockId)
      running = { staff: running.staff + (k === 'STAFF' ? x.delta : 0), store: running.store + (k === 'STORE' ? x.delta : 0), total: running.total + x.delta }
      if (x.at.toISOString().slice(0, 7) === end) {
        if (x.delta > 0 && x.reason.startsWith('Issued to')) issuedNow += x.delta
        else if (!isMove(x.reason)) x.delta > 0 ? (inflow += x.delta) : (outflow -= x.delta)
      }
    }
    for (const [c, v] of conditions) (byCondition[c] ??= Array(months.length).fill(0))[m] = v
    staff.push(running.staff); store.push(running.store); total.push(running.total); added.push(inflow); removed.push(outflow); issued.push(issuedNow)
  }
  return { months, byCondition, staff, store, total, added, removed, issued }
}

// ── Writes ──────────────────────────────────────────────────────────────

export async function resolveCategory(tx: Tx, categoryId?: string, categoryName?: string) {
  if (categoryId) return tx.category.findUniqueOrThrow({ where: { id: categoryId } })
  const name = categoryName!.trim().replace(/\s+/g, ' ')
  const hit = (await tx.category.findUnique({ where: { name } })) ?? (await tx.category.findFirst({ where: { name: { equals: name, mode: 'insensitive' } } }))
  return hit ?? tx.category.create({ data: { name } })
}

// ponytail: exact (whitespace-normalised) match on the unique key; Prisma's insensitive mode on Mongo is regex-based and misfires on names with ( ) / etc.
export async function resolveItem(tx: Tx, categoryId: string, name: string, specification: string) {
  const key = { categoryId, name: name.trim().replace(/\s+/g, ' '), specification: specification.trim() }
  return tx.item.upsert({ where: { categoryId_name_specification: key }, create: key, update: {} })
}

const areaRefs = (tx: Tx, areaId: string) =>
  tx.area.findUniqueOrThrow({ where: { id: areaId }, select: { id: true, floorId: true, floor: { select: { blockId: true } } } })

/** Every quantity change is a txn tagged with the line's condition, so history (and the trend charts) can be replayed. */
async function writeTxn(tx: Tx, t: { stockId: string; delta: number; condition: string; reason: string; userId?: string; at?: Date }) {
  await tx.stockTxn.create({ data: t })
}

/** Rows with the same item+area+condition+assignee are one stock line: adding merges instead of duplicating. */
async function findLine(tx: Tx, itemId: string, areaId: string, condition: string, assignee: string, excludeId?: string) {
  return tx.stock.findFirst({ where: { itemId, areaId, condition, assignee, archived: false, ...(excludeId && { id: { not: excludeId } }) } })
}

export async function addToLine(
  tx: Tx,
  input: { itemId: string; categoryId: string; areaId: string; quantity: number; condition: string; assignee: string; issuedAt?: Date | null; remarks?: string; imageUrl?: string; extra?: Record<string, unknown> },
  reason: string, userId?: string, at?: Date,
) {
  const area = await areaRefs(tx, input.areaId)
  const line = await findLine(tx, input.itemId, input.areaId, input.condition, input.assignee)
  if (line) {
    const s = await tx.stock.update({
      where: { id: line.id },
      data: {
        quantity: { increment: input.quantity },
        ...(input.issuedAt && { issuedAt: input.issuedAt }),
        ...(input.remarks && { remarks: input.remarks }),
        ...(input.imageUrl && !line.imageUrl && { imageUrl: input.imageUrl }), // a line keeps its own photo
        ...(input.extra && Object.keys(input.extra).length && { extra: { ...((line.extra as object) ?? {}), ...input.extra } as Prisma.InputJsonValue }),
      },
    })
    await writeTxn(tx, { stockId: s.id, delta: input.quantity, condition: s.condition, reason, userId, at })
    return s
  }
  const s = await tx.stock.create({
    data: {
      itemId: input.itemId, categoryId: input.categoryId, areaId: area.id, floorId: area.floorId, blockId: area.floor.blockId,
      quantity: input.quantity, condition: input.condition, assignee: input.assignee,
      issuedAt: input.issuedAt ?? null, remarks: input.remarks ?? '', imageUrl: input.imageUrl ?? '', extra: (input.extra ?? {}) as Prisma.InputJsonValue,
    },
  })
  await writeTxn(tx, { stockId: s.id, delta: input.quantity, condition: s.condition, reason, userId, at })
  return s
}

async function validateExtra(extra: Record<string, unknown>) {
  const custom = await prisma.fieldDef.findMany({ where: { system: false } })
  const out: Record<string, unknown> = {}
  for (const f of custom) {
    const v = extra[f.key]
    if (v === undefined || v === '' || v === null) {
      if (f.required) throw new HttpError(400, 'validation', `${f.label} is required`, { [f.key]: ['Required'] })
      continue
    }
    if (f.type === 'number' && Number.isNaN(Number(v))) throw new HttpError(400, 'validation', `${f.label} must be a number`, { [f.key]: ['Must be a number'] })
    if (f.type === 'select' && !f.options.includes(String(v))) throw new HttpError(400, 'validation', `${f.label} has an invalid option`, { [f.key]: ['Invalid option'] })
    out[f.key] = f.type === 'number' ? Number(v) : v
  }
  return out
}

const refetch = async (id: string, req: Request) =>
  toRow(await prisma.stock.findUniqueOrThrow({ where: { id }, include }), (await scopeFor(req)).hidden)

export const stockRouter = Router()

stockRouter.get('/', requirePermission('stock.view'), async (req, res) => { res.json(await listStock(req.query, await scopeFor(req))) })
stockRouter.get('/trends', requirePermission('stock.view'), async (req, res) => { res.json(await trends(req.query, await scopeFor(req))) })
stockRouter.get('/summary', requirePermission('stock.view'), async (req, res) => { res.json(await summarize(req.query, await scopeFor(req))) })

stockRouter.get('/:id/history', requirePermission('audit.view'), async (req, res) => {
  const txns = await prisma.stockTxn.findMany({ where: { stockId: param(req, 'id') }, orderBy: { at: 'desc' }, take: 200 })
  const users = await prisma.user.findMany({ where: { id: { in: txns.flatMap((t) => (t.userId ? [t.userId] : [])) } }, select: { id: true, name: true } })
  const names = new Map(users.map((u) => [u.id, u.name]))
  res.json(txns.map((t) => ({ ...t, userName: t.userId ? names.get(t.userId) ?? 'Deleted user' : 'System' })))
})

stockRouter.post('/', requirePermission('stock.edit'), async (req, res) => {
  const input = parse(stockInputSchema, req.body)
  const extra = await validateExtra(input.extra)
  const s = await prisma.$transaction(async (tx) => {
    const cat = await resolveCategory(tx, input.categoryId, input.categoryName)
    const item = await resolveItem(tx, cat.id, input.itemName, input.specification)
    return addToLine(tx, { ...input, itemId: item.id, categoryId: cat.id, extra }, 'Added', req.user!.id)
  })
  res.status(201).json(await refetch(s.id, req))
})

stockRouter.put('/:id', requirePermission('stock.edit'), async (req, res) => {
  const id = param(req, 'id')
  const input = parse(stockInputSchema, req.body)
  const extra = await validateExtra(input.extra)
  let replaced = ''
  await prisma.$transaction(async (tx) => {
    const current = await tx.stock.findUniqueOrThrow({ where: { id } })
    const cat = await resolveCategory(tx, input.categoryId, input.categoryName)
    const item = await resolveItem(tx, cat.id, input.itemName, input.specification)
    const area = await areaRefs(tx, input.areaId)
    if (await findLine(tx, item.id, area.id, input.condition, input.assignee, id))
      throw new HttpError(409, 'duplicate_line', 'The same item already exists in that area with this condition and assignee. Adjust that line instead.')
    await tx.stock.update({
      where: { id },
      data: {
        itemId: item.id, categoryId: cat.id, areaId: area.id, floorId: area.floorId, blockId: area.floor.blockId,
        quantity: input.quantity, condition: input.condition, assignee: input.assignee,
        issuedAt: input.issuedAt ?? null, remarks: input.remarks, imageUrl: input.imageUrl, extra: extra as Prisma.InputJsonValue,
      },
    })
    replaced = current.imageUrl !== input.imageUrl ? current.imageUrl : ''
    const userId = req.user!.id
    if (current.condition !== input.condition) {
      // A condition change moves units from one condition to another in the history.
      await writeTxn(tx, { stockId: id, delta: -current.quantity, condition: current.condition, reason: `Condition: ${current.condition || 'not set'} → ${input.condition || 'not set'}`, userId })
      await writeTxn(tx, { stockId: id, delta: input.quantity, condition: input.condition, reason: 'Edited', userId })
    } else if (input.quantity !== current.quantity) {
      await writeTxn(tx, { stockId: id, delta: input.quantity - current.quantity, condition: input.condition, reason: 'Edited', userId })
    }
  })
  // The old photo goes only if no other line still uses it (transfers/issues share the same file).
  if (replaced && !(await prisma.stock.count({ where: { imageUrl: replaced } }))) await deleteBlob(replaced)
  res.json(await refetch(id, req))
})

// Set or clear just the photo (used by the preview). Separate from PUT so hidden fields are never round-tripped.
stockRouter.patch('/:id/image', requirePermission('stock.edit'), async (req, res) => {
  const id = param(req, 'id')
  const { imageUrl } = parse(z.object({ imageUrl: imageUrlSchema }), req.body)
  const before = await prisma.stock.findUniqueOrThrow({ where: { id }, select: { imageUrl: true } })
  await prisma.stock.update({ where: { id }, data: { imageUrl } })
  if (before.imageUrl && before.imageUrl !== imageUrl && !(await prisma.stock.count({ where: { imageUrl: before.imageUrl } }))) await deleteBlob(before.imageUrl)
  res.json(await refetch(id, req))
})

stockRouter.post('/:id/adjust', requirePermission('stock.edit'), async (req, res) => {
  const id = param(req, 'id')
  const { delta, reason } = parse(adjustSchema, req.body)
  await prisma.$transaction(async (tx) => {
    // Conditional update = no lost updates when two people click −1 at once.
    const r = await tx.stock.updateMany({ where: { id, archived: false, quantity: { gte: -delta } }, data: { quantity: { increment: delta } } })
    if (!r.count) throw new HttpError(409, 'insufficient', 'Quantity cannot go below zero')
    const line = await tx.stock.findUniqueOrThrow({ where: { id }, select: { condition: true } })
    await writeTxn(tx, { stockId: id, delta, condition: line.condition, reason: reason || (delta > 0 ? 'Increased' : 'Reduced'), userId: req.user!.id })
  })
  res.json(await refetch(id, req))
})

/**
 * Move part of a line to another area, optionally changing who holds it. Transfer, issue and return are all this:
 * decrement the source (never below zero, checked atomically), add to the matching target line, two history entries.
 */
async function move(tx: Tx, id: string, opts: { toAreaId: string; quantity: number; assignee?: string; outReason: string; inReason: string; userId: string }) {
  const src = await tx.stock.findUniqueOrThrow({ where: { id } })
  const assignee = opts.assignee ?? src.assignee
  if (src.areaId === opts.toAreaId && assignee === src.assignee) throw new HttpError(400, 'validation', 'Choose a different area', { toAreaId: ['Same as current area'] })
  const r = await tx.stock.updateMany({ where: { id, archived: false, quantity: { gte: opts.quantity } }, data: { quantity: { decrement: opts.quantity } } })
  if (!r.count) throw new HttpError(409, 'insufficient', `Only ${src.quantity} available`)
  await writeTxn(tx, { stockId: id, delta: -opts.quantity, condition: src.condition, reason: opts.outReason, userId: opts.userId })
  await addToLine(tx, {
    ...src, areaId: opts.toAreaId, quantity: opts.quantity, assignee,
    issuedAt: opts.assignee !== undefined && assignee ? new Date() : src.issuedAt, extra: (src.extra as Record<string, unknown>) ?? {},
  }, opts.inReason, opts.userId)
  return src
}

const areaName = async (tx: Tx, id: string) => (await tx.area.findUniqueOrThrow({ where: { id }, select: { name: true } })).name
const why = (r: string) => (r ? `: ${r}` : '')

stockRouter.post('/:id/transfer', requirePermission('stock.edit'), async (req, res) => {
  const { toAreaId, quantity, reason } = parse(transferSchema, req.body)
  await prisma.$transaction(async (tx) => {
    const to = await areaName(tx, toAreaId)
    await move(tx, param(req, 'id'), { toAreaId, quantity, outReason: `Transferred to ${to}${why(reason)}`, inReason: `Transferred in${why(reason)}`, userId: req.user!.id })
  })
  res.status(204).end()
})

// Issue to a person from the staff directory (usually from a store area into a staff area).
stockRouter.post('/:id/issue', requirePermission('stock.edit'), async (req, res) => {
  const { toAreaId, assignee, quantity, reason } = parse(issueSchema, req.body)
  const person = await prisma.person.findUnique({ where: { name: assignee } })
  if (!person?.active) throw new HttpError(400, 'validation', 'Pick someone from the staff directory', { assignee: ['Not in the staff directory'] })
  await prisma.$transaction(async (tx) => {
    await move(tx, param(req, 'id'), { toAreaId, quantity, assignee, outReason: `Issued to ${assignee}${why(reason)}`, inReason: `Issued to ${assignee}${why(reason)}`, userId: req.user!.id })
  })
  res.status(204).end()
})

// Return from a person back to an area (usually a store); the returned units are no longer assigned to anyone.
stockRouter.post('/:id/return', requirePermission('stock.edit'), async (req, res) => {
  const { toAreaId, quantity, reason } = parse(returnSchema, req.body)
  await prisma.$transaction(async (tx) => {
    const src = await tx.stock.findUniqueOrThrow({ where: { id: param(req, 'id') } })
    if (!src.assignee) throw new HttpError(400, 'validation', 'This line is not issued to anyone')
    const to = await areaName(tx, toAreaId)
    await move(tx, src.id, { toAreaId, quantity, assignee: '', outReason: `Returned by ${src.assignee}${why(reason)}`, inReason: `Returned by ${src.assignee} to ${to}${why(reason)}`, userId: req.user!.id })
  })
  res.status(204).end()
})

stockRouter.delete('/:id', requirePermission('stock.edit'), async (req, res) => {
  const id = param(req, 'id')
  // Archive, never hard-delete: the audit trail stays complete.
  await prisma.$transaction(async (tx) => {
    const s = await tx.stock.update({ where: { id }, data: { archived: true } })
    if (s.quantity) await writeTxn(tx, { stockId: id, delta: -s.quantity, condition: s.condition, reason: 'Removed', userId: req.user!.id })
  })
  res.status(204).end()
})
