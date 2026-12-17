import { Router } from 'express'
import crypto from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from '../prisma.js'
import { HttpError, param, parse } from '../http.js'
import { requirePermission } from '../middleware/auth.js'
import { getFields } from './config.js'
import { buildRowSchema, isCoreKey, type ImportRowData } from '../../shared/fields.js'
import { importChunkSchema, importJobSchema } from '../../shared/schemas.js'

type Tx = Prisma.TransactionClient
const key = (...parts: string[]) => parts.map((p) => p.trim().toLowerCase()).join('\u0000')
const ACTIVE = ['uploading', 'ready', 'committing']

/** Name → id lookups for one chunk, so each row doesn't hit the DB per level. */
async function loadLookups(db: Tx | typeof prisma) {
  const [blocks, floors, areas, cats] = await Promise.all([
    db.block.findMany({ select: { id: true, name: true } }),
    db.floor.findMany({ select: { id: true, name: true, blockId: true } }),
    db.area.findMany({ select: { id: true, name: true, floorId: true } }),
    db.category.findMany({ select: { id: true, name: true } }),
  ])
  return {
    block: new Map(blocks.map((b) => [key(b.name), b.id])),
    floor: new Map(floors.map((f) => [key(f.blockId, f.name), f.id])),
    area: new Map(areas.map((a) => [key(a.floorId, a.name), a.id])),
    category: new Map(cats.map((c) => [key(c.name), c.id])),
  }
}

export const importRouter = Router()
importRouter.use(requirePermission('stock.import'))

importRouter.get('/jobs', async (req, res) => {
  res.json(await prisma.importJob.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' }, take: 20 }))
})

importRouter.get('/jobs/:id', async (req, res) => {
  res.json(await prisma.importJob.findFirstOrThrow({ where: { id: param(req, 'id'), userId: req.user!.id } }))
})

// Same file (by SHA-256) + unfinished job → hand back that job, which is what makes uploads resumable.
importRouter.post('/jobs', async (req, res) => {
  const input = parse(importJobSchema, req.body)
  const existing = await prisma.importJob.findFirst({
    where: { userId: req.user!.id, fileHash: input.fileHash, status: { in: ACTIVE }, chunkSize: input.chunkSize, mode: input.mode, createMissing: input.createMissing },
  })
  if (existing) return void res.json(existing)
  res.status(201).json(await prisma.importJob.create({ data: { ...input, userId: req.user!.id, receivedChunks: [], committedChunks: [] } }))
})

/**
 * Undo an import: reverse every quantity change it made (applied chunks only), in one transaction.
 * Refused if a line has since dropped below what the import added (it was issued/moved away); fix those first.
 */
importRouter.post('/jobs/:id/undo', async (req, res) => {
  const job = await prisma.importJob.findFirstOrThrow({ where: { id: param(req, 'id'), userId: req.user!.id } })
  if (job.status === 'undone') throw new HttpError(409, 'undone', 'This import was already undone')
  if (!job.committedChunks.length) throw new HttpError(409, 'nothing', 'Nothing from this import was applied')
  const reason = `Undo import #${job.id.slice(-6)}: ${job.fileName}`
  const reversed = await prisma.$transaction(async (tx) => {
    const txns = await tx.stockTxn.findMany({ where: { importJobId: job.id } })
    const net = new Map<string, { delta: number; condition: string }>()
    for (const t of txns) net.set(t.stockId, { delta: (net.get(t.stockId)?.delta ?? 0) + t.delta, condition: t.condition })
    let n = 0
    for (const [stockId, { delta, condition }] of net) {
      if (!delta) continue
      const r = await tx.stock.updateMany({ where: { id: stockId, quantity: { gte: delta } }, data: { quantity: { decrement: delta } } })
      if (!r.count) {
        const s = await tx.stock.findUniqueOrThrow({ where: { id: stockId }, include: { item: true } })
        throw new HttpError(409, 'changed', `Can't undo: "${s.item.name}" now has ${s.quantity}, less than the ${delta} this import added. Adjust it first.`)
      }
      await tx.stockTxn.create({ data: { stockId, delta: -delta, condition, reason, userId: req.user!.id } })
      // Lines the import created and that are now empty disappear again.
      await tx.stock.updateMany({ where: { id: stockId, quantity: 0, txns: { none: { importJobId: null, NOT: { reason } } } }, data: { archived: true } })
      n++
    }
    await tx.importJob.update({ where: { id: job.id }, data: { status: 'undone' } })
    await tx.importRow.deleteMany({ where: { jobId: job.id } })
    return n
  }, { timeout: 60_000, maxWait: 10_000 })
  res.json({ reversed })
})

importRouter.delete('/jobs/:id', async (req, res) => {
  await prisma.importJob.deleteMany({ where: { id: param(req, 'id'), userId: req.user!.id, status: { not: 'committing' } } })
  res.status(204).end()
})

// Stage one chunk. Idempotent: re-sending a chunk replaces it.
importRouter.put('/jobs/:id/chunks/:index', async (req, res) => {
  const index = Number(param(req, 'index'))
  const job = await prisma.importJob.findFirstOrThrow({ where: { id: param(req, 'id'), userId: req.user!.id } })
  if (job.status !== 'uploading' && job.status !== 'ready') throw new HttpError(409, 'locked', 'This import is already being applied')
  const chunks = Math.ceil(job.totalRows / job.chunkSize)
  if (!Number.isInteger(index) || index < 0 || index >= chunks) throw new HttpError(400, 'validation', 'Invalid chunk index')
  const { startRow, rows } = parse(importChunkSchema, req.body)

  const fields = (await getFields()).filter((f) => f.inTemplate)
  const schema = buildRowSchema(fields as never)
  const look = await loadLookups(prisma)
  const errors: { row: number; message: string }[] = []
  const staged: { rowIndex: number; data: ImportRowData }[] = []
  const created = { blocks: new Set<string>(), floors: new Set<string>(), areas: new Set<string>(), categories: new Set<string>() }

  rows.forEach((raw, i) => {
    const rowIndex = startRow + i
    const r = schema.safeParse(raw) // never trust the browser's validation
    if (!r.success) return void errors.push({ row: rowIndex, message: r.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') })
    const d = r.data as ImportRowData
    const blockId = look.block.get(key(d.block))
    const floorId = blockId && look.floor.get(key(blockId, d.floor))
    const areaId = floorId && look.area.get(key(floorId, d.area))
    const catId = look.category.get(key(d.category))
    if (!areaId || !catId) {
      if (!job.createMissing) {
        const what = !blockId ? `Block "${d.block}"` : !floorId ? `Floor "${d.floor}"` : !areaId ? `Area "${d.area}"` : `Category "${d.category}"`
        return void errors.push({ row: rowIndex, message: `${what} does not exist` })
      }
      if (!blockId) created.blocks.add(d.block)
      if (!floorId) created.floors.add(`${d.block} › ${d.floor}`)
      if (!areaId) created.areas.add(`${d.block} › ${d.floor} › ${d.area}`)
      if (!catId) created.categories.add(d.category)
    }
    staged.push({ rowIndex, data: d })
  })

  await prisma.$transaction([
    prisma.importRow.deleteMany({ where: { jobId: job.id, chunk: index } }),
    ...(staged.length
      ? [prisma.importRow.createMany({ data: staged.map((s) => ({ jobId: job.id, chunk: index, rowIndex: s.rowIndex, data: s.data as Prisma.InputJsonValue })) })]
      : []),
  ])
  const received = [...new Set([...job.receivedChunks, index])].sort((a, b) => a - b)
  await prisma.importJob.update({
    where: { id: job.id },
    data: { receivedChunks: received, status: received.length === chunks ? 'ready' : 'uploading' },
  })
  res.json({
    staged: staged.length, errors, receivedChunks: received,
    creates: Object.fromEntries(Object.entries(created).map(([k, v]) => [k, [...v]])),
  })
})

// Apply one staged chunk. Claiming the chunk index inside the transaction makes a retry or double-click a no-op.
importRouter.post('/jobs/:id/commit/:index', async (req, res) => {
  const index = Number(param(req, 'index'))
  const job = await prisma.importJob.findFirstOrThrow({ where: { id: param(req, 'id'), userId: req.user!.id } })
  if (job.status === 'uploading') throw new HttpError(409, 'not_ready', 'Upload all chunks before applying')
  if (job.status === 'done') return void res.json(job)
  const chunks = Math.ceil(job.totalRows / job.chunkSize)
  const fields = await getFields()
  const extraKeys = fields.filter((f) => !isCoreKey(f.key)).map((f) => f.key)
  const userId = req.user!.id

  await prisma.$transaction(async (tx) => {
    const claim = await tx.importJob.updateMany({
      where: { id: job.id, NOT: { committedChunks: { has: index } } },
      data: { committedChunks: { push: index }, status: 'committing' },
    })
    if (!claim.count) return // already applied
    const rows = (await tx.importRow.findMany({ where: { jobId: job.id, chunk: index }, orderBy: { rowIndex: 'asc' } }))
      .map((r) => r.data as unknown as ImportRowData)
    await applyRows(tx, rows, { jobId: job.id, mode: job.mode as 'add' | 'set', reason: `Import #${job.id.slice(-6)}${job.mode === 'set' ? ' (set)' : ''}: ${job.fileName}`, userId, extraKeys })
  }, { timeout: 60_000, maxWait: 10_000 })

  const after = await prisma.importJob.findUniqueOrThrow({ where: { id: job.id } })
  if (after.committedChunks.length === chunks && after.status !== 'done') {
    const staged = await prisma.importRow.count({ where: { jobId: job.id } })
    await prisma.importRow.deleteMany({ where: { jobId: job.id } }) // staging is temporary
    return void res.json(await prisma.importJob.update({ where: { id: job.id }, data: { status: 'done', summary: { applied: staged } } }))
  }
  res.json(after)
})

// Client-side ObjectIds let us createMany stock + their history rows in two round trips (Mongo createMany returns no ids).
const objectId = () => Math.floor(Date.now() / 1000).toString(16).padStart(8, '0') + crypto.randomBytes(8).toString('hex')

/**
 * Apply one chunk with a fixed number of round trips instead of several per row:
 * resolve names → ids, bulk-resolve items, group rows into stock lines, then createMany new lines
 * and update only lines that already exist.
 */
async function applyRows(tx: Tx, rows: ImportRowData[], opts: { jobId: string; mode: 'add' | 'set'; reason: string; userId: string; extraKeys: string[] }) {
  const look = await loadLookups(tx)
  const floorBlock = new Map<string, string>()
  const areaFloor = new Map<string, string>()

  // 1. Locations + categories (creates are rare; lookups are in memory).
  const resolved = []
  for (const d of rows) {
    let blockId = look.block.get(key(d.block))
    if (!blockId) look.block.set(key(d.block), (blockId = (await tx.block.create({ data: { name: d.block } })).id))
    let floorId = look.floor.get(key(blockId, d.floor))
    if (!floorId) look.floor.set(key(blockId, d.floor), (floorId = (await tx.floor.create({ data: { name: d.floor, blockId } })).id))
    let areaId = look.area.get(key(floorId, d.area))
    if (!areaId) look.area.set(key(floorId, d.area), (areaId = (await tx.area.create({ data: { name: d.area, floorId } })).id))
    let categoryId = look.category.get(key(d.category))
    if (!categoryId) look.category.set(key(d.category), (categoryId = (await tx.category.create({ data: { name: d.category } })).id))
    floorBlock.set(floorId, blockId)
    areaFloor.set(areaId, floorId)
    const name = d.item.trim().replace(/\s+/g, ' ')
    const specification = (d.specification ?? '').trim()
    resolved.push({ d, areaId, categoryId, name, specification })
  }

  // 2. Items: one findMany, one createMany for the missing ones, one findMany for their ids.
  const itemKey = (c: string, n: string, s: string) => `${c}\u0000${n}\u0000${s}`
  const wanted = new Map(resolved.map((r) => [itemKey(r.categoryId, r.name, r.specification), { categoryId: r.categoryId, name: r.name, specification: r.specification }]))
  const findItems = () => tx.item.findMany({ where: { OR: [...wanted.values()] }, select: { id: true, categoryId: true, name: true, specification: true } })
  let items = await findItems()
  const missing = [...wanted.entries()].filter(([k]) => !items.some((i) => itemKey(i.categoryId, i.name, i.specification) === k)).map(([, v]) => v)
  if (missing.length) { await tx.item.createMany({ data: missing }); items = await findItems() }
  const itemId = new Map(items.map((i) => [itemKey(i.categoryId, i.name, i.specification), i.id]))

  // 3. Group rows into stock lines (item + area + condition + assignee), the same identity manual entry uses.
  type Line = { itemId: string; categoryId: string; areaId: string; condition: string; assignee: string; quantity: number; issuedAt: Date | null; remarks: string; imageUrl: string; extra: Record<string, unknown> }
  const lines = new Map<string, Line>()
  for (const r of resolved) {
    const id = itemId.get(itemKey(r.categoryId, r.name, r.specification))!
    const condition = r.d.condition ?? ''
    const assignee = (r.d.assignee ?? '').trim()
    const k = [id, r.areaId, condition, assignee].join('\u0000')
    const extra = Object.fromEntries(opts.extraKeys.filter((x) => r.d[x] !== undefined && r.d[x] !== '').map((x) => [x, r.d[x]]))
    const prev = lines.get(k)
    lines.set(k, {
      itemId: id, categoryId: r.categoryId, areaId: r.areaId, condition, assignee,
      quantity: (prev?.quantity ?? 0) + r.d.quantity, // duplicate rows in a file add up (a count file lists each unit/line)
      issuedAt: r.d.issuedAt ? new Date(r.d.issuedAt) : prev?.issuedAt ?? null,
      remarks: r.d.remarks || prev?.remarks || '',
      imageUrl: r.d.image || prev?.imageUrl || '',
      extra: { ...prev?.extra, ...extra },
    })
  }

  // 4. Existing lines in one query; update those, createMany the rest.
  const existing = await tx.stock.findMany({
    where: { archived: false, itemId: { in: [...new Set([...lines.values()].map((l) => l.itemId))] }, areaId: { in: [...areaFloor.keys()] } },
  })
  const byKey = new Map(existing.map((s) => [[s.itemId, s.areaId, s.condition, s.assignee].join('\u0000'), s]))
  // "Set" means: line = its total in this file. A line already touched by an earlier chunk of the same job keeps adding.
  const touched = opts.mode === 'set' && existing.length
    ? new Set((await tx.stockTxn.findMany({ where: { importJobId: opts.jobId, stockId: { in: existing.map((s) => s.id) } }, select: { stockId: true } })).map((t) => t.stockId))
    : new Set<string>()
  const creates: Prisma.StockCreateManyInput[] = []
  const txns: Prisma.StockTxnCreateManyInput[] = []
  for (const [k, l] of lines) {
    const cur = byKey.get(k)
    if (cur) {
      const quantity = opts.mode === 'set' && !touched.has(cur.id) ? l.quantity : cur.quantity + l.quantity
      await tx.stock.update({
        where: { id: cur.id },
        data: {
          quantity, ...(l.issuedAt && { issuedAt: l.issuedAt }), ...(l.remarks && { remarks: l.remarks }), ...(l.imageUrl && { imageUrl: l.imageUrl }),
          ...(Object.keys(l.extra).length && { extra: { ...((cur.extra as object) ?? {}), ...l.extra } as Prisma.InputJsonValue }),
        },
      })
      if (quantity !== cur.quantity || opts.mode === 'set') txns.push({ stockId: cur.id, delta: quantity - cur.quantity, condition: cur.condition, reason: opts.reason, userId: opts.userId, importJobId: opts.jobId })
    } else {
      const id = objectId()
      const floorId = areaFloor.get(l.areaId)!
      creates.push({
        id, itemId: l.itemId, categoryId: l.categoryId, areaId: l.areaId, floorId, blockId: floorBlock.get(floorId)!,
        quantity: l.quantity, condition: l.condition, assignee: l.assignee, issuedAt: l.issuedAt, remarks: l.remarks, imageUrl: l.imageUrl, extra: l.extra as Prisma.InputJsonValue,
      })
      txns.push({ stockId: id, delta: l.quantity, condition: l.condition, reason: opts.reason, userId: opts.userId, importJobId: opts.jobId })
    }
  }
  if (creates.length) await tx.stock.createMany({ data: creates })
  if (txns.length) await tx.stockTxn.createMany({ data: txns })
}
