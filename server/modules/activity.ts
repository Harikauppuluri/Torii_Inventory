import { Router } from 'express'
import type { Prisma } from '@prisma/client'
import { prisma } from '../prisma.js'
import { parse } from '../http.js'
import { requirePermission } from '../middleware/auth.js'
import { activityQuerySchema } from '../../shared/schemas.js'

/** Who changed what, across all stock: one paged timeline over every history entry. */
export const activityRouter = Router()

activityRouter.get('/', requirePermission('audit.view'), async (req, res) => {
  const q = parse(activityQuerySchema, req.query)
  const where: Prisma.StockTxnWhereInput = {
    userId: q.userId,
    at: q.from || q.to ? { gte: q.from, lte: q.to } : undefined,
  }
  const [txns, total] = await Promise.all([
    prisma.stockTxn.findMany({
      where, orderBy: { at: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize,
      include: { stock: { select: { assignee: true, item: { select: { name: true } }, area: { select: { name: true, floor: { select: { name: true, block: { select: { name: true } } } } } } } } },
    }),
    prisma.stockTxn.count({ where }),
  ])
  const users = await prisma.user.findMany({ where: { id: { in: [...new Set(txns.flatMap((t) => (t.userId ? [t.userId] : [])))] } }, select: { id: true, name: true } })
  const names = new Map(users.map((u) => [u.id, u.name]))
  const hideAssignee = !req.user!.permissions.has('staff.viewPrivate')
  res.json({
    total, page: q.page, pageSize: q.pageSize,
    rows: txns.map((t) => ({
      id: t.id, at: t.at, delta: t.delta, condition: t.condition, importJobId: t.importJobId,
      reason: hideAssignee ? t.reason.replace(/(Issued to|Returned by) [^:]+/, '$1 •••') : t.reason,
      user: t.userId ? names.get(t.userId) ?? 'Deleted user' : 'System',
      item: t.stock.item.name,
      location: `${t.stock.area.floor.block.name} · ${t.stock.area.floor.name} · ${t.stock.area.name}`,
    })),
  })
})
