import { Router } from 'express'
import { prisma } from '../prisma.js'
import { HttpError, param, parse } from '../http.js'
import { can, requirePermission } from '../middleware/auth.js'
import { personMediaSchema, personSchema } from '../../shared/schemas.js'
import { deleteBlob, isOurBlob } from './uploads.js'

async function cleanupRemovedBlobs(removedUrls: string[]) {
  const ours = [...new Set(removedUrls)].filter(isOurBlob)
  for (const url of ours) {
    const [inPeople, inStock] = await Promise.all([
      prisma.person.count({ where: { OR: [{ images: { has: url } }, { videos: { has: url } }] } }),
      prisma.stock.count({ where: { imageUrl: url } }),
    ])
    if (inPeople === 0 && inStock === 0) {
      await deleteBlob(url)
    }
  }
}

/** Staff directory. Names are sensitive: listing needs staff.viewPrivate (or people.manage). */
export const peopleRouter = Router()

peopleRouter.get('/', async (req, res) => {
  if (!can(req, 'staff.viewPrivate') && !can(req, 'people.manage')) throw new HttpError(403, 'forbidden', 'You do not have permission to see staff')
  const [people, held] = await Promise.all([
    prisma.person.findMany({ orderBy: { name: 'asc' } }),
    prisma.stock.groupBy({ by: ['assignee'], where: { archived: false, assignee: { not: '' } }, _sum: { quantity: true }, _count: { _all: true } }),
  ])
  const by = new Map(held.map((h) => [h.assignee, { quantity: h._sum.quantity ?? 0, lines: h._count._all }]))
  res.json(people.map((p) => ({ ...p, images: p.images ?? [], videos: p.videos ?? [], holding: by.get(p.name) ?? { quantity: 0, lines: 0 } })))
})

peopleRouter.post('/', requirePermission('people.manage'), async (req, res) => {
  res.status(201).json(await prisma.person.create({ data: parse(personSchema, req.body) }))
})

peopleRouter.patch('/:id', requirePermission('people.manage'), async (req, res) => {
  const id = param(req, 'id')
  const data = parse(personSchema.partial(), req.body)
  const before = await prisma.person.findUniqueOrThrow({ where: { id } })
  const person = await prisma.$transaction(async (tx) => {
    const p = await tx.person.update({ where: { id }, data })
    // Renaming a person renames their holdings too: assignee is stored by name.
    if (data.name && data.name !== before.name) await tx.stock.updateMany({ where: { assignee: before.name }, data: { assignee: data.name } })
    return p
  })
  const removed: string[] = []
  if (data.images) {
    const next = new Set(data.images)
    removed.push(...before.images.filter((u) => !next.has(u)))
  }
  if (data.videos) {
    const next = new Set(data.videos)
    removed.push(...before.videos.filter((u) => !next.has(u)))
  }
  if (removed.length) await cleanupRemovedBlobs(removed)
  res.json(person)
})

peopleRouter.patch('/:id/media', requirePermission('people.manage'), async (req, res) => {
  const id = param(req, 'id')
  const data = parse(personMediaSchema, req.body)
  const before = await prisma.person.findUniqueOrThrow({ where: { id } })
  const person = await prisma.person.update({ where: { id }, data })
  const nextImgs = new Set(data.images)
  const nextVids = new Set(data.videos)
  const removed = [
    ...before.images.filter((u) => !nextImgs.has(u)),
    ...before.videos.filter((u) => !nextVids.has(u)),
  ]
  if (removed.length) await cleanupRemovedBlobs(removed)
  res.json(person)
})

peopleRouter.delete('/:id', requirePermission('people.manage'), async (req, res) => {
  const p = await prisma.person.findUniqueOrThrow({ where: { id: param(req, 'id') } })
  if (await prisma.stock.count({ where: { assignee: p.name, archived: false, quantity: { gt: 0 } } }))
    throw new HttpError(409, 'in_use', `${p.name} still holds items. Return them first, or deactivate instead.`)
  await prisma.person.delete({ where: { id: p.id } })
  await cleanupRemovedBlobs([...p.images, ...p.videos])
  res.status(204).end()
})
