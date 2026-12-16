import { Router, type Request } from 'express'
import crypto from 'node:crypto'
import { limitByIp } from '../rate-limit.js'
import { prisma } from '../prisma.js'
import { env } from '../env.js'
import { HttpError, param, parse } from '../http.js'
import { requirePermission } from '../middleware/auth.js'
import { getFields, getLocationTree, getSettings } from './config.js'
import { listStock, summarize, trends, type Scope } from './stock.js'
import { shareLinkSchema } from '../../shared/schemas.js'

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex')

// Key derived from JWT_SECRET: rotating that secret makes old links un-copyable (they keep working; revoke + recreate to get a copyable one).
const key = () => crypto.createHash('sha256').update(`${env.JWT_SECRET}:share-links`).digest()
function seal(token: string) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([c.update(token, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64url')).join('.')
}
function open(sealed: string) {
  const [iv, tag, data] = sealed.split('.').map((p) => Buffer.from(p, 'base64url'))
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(data), d.final()]).toString('utf8')
}

export const shareAdminRouter = Router()
shareAdminRouter.use(requirePermission('share.manage'))

shareAdminRouter.get('/', async (_req, res) => {
  const links = await prisma.shareLink.findMany({ orderBy: { createdAt: 'desc' }, omit: { tokenHash: true, tokenEnc: true } })
  res.json(links)
})

shareAdminRouter.post('/', async (req, res) => {
  const data = parse(shareLinkSchema, req.body)
  // Lookup is by hash; the token itself is only kept encrypted, so a database dump alone exposes no working link.
  const token = crypto.randomBytes(32).toString('base64url')
  const link = await prisma.shareLink.create({ data: { ...data, tokenHash: sha256(token), tokenEnc: seal(token), createdById: req.user!.id }, omit: { tokenHash: true, tokenEnc: true } })
  res.status(201).json({ ...link, token })
})

shareAdminRouter.get('/:id/token', async (req, res) => {
  const link = await prisma.shareLink.findUniqueOrThrow({ where: { id: param(req, 'id') } })
  if (link.revokedAt) throw new HttpError(410, 'revoked', 'This link was revoked')
  try {
    res.json({ token: open(link.tokenEnc) })
  } catch {
    throw new HttpError(409, 'unrecoverable', 'This link can no longer be copied (the server secret changed). Create a new one.')
  }
})

shareAdminRouter.post('/:id/revoke', async (req, res) => {
  res.json(await prisma.shareLink.update({ where: { id: param(req, 'id') }, data: { revokedAt: new Date() }, omit: { tokenHash: true, tokenEnc: true } }))
})

shareAdminRouter.delete('/:id', async (req, res) => {
  await prisma.shareLink.delete({ where: { id: param(req, 'id') } })
  res.status(204).end()
})

// ── Public, read-only. Every query is clamped to the link's scope and stripped of hidden + sensitive fields.
async function resolve(req: Request) {
  const link = await prisma.shareLink.findUnique({ where: { tokenHash: sha256(param(req, 'token')) } })
  if (!link) throw new HttpError(404, 'not_found', 'This link does not exist')
  if (link.revokedAt) throw new HttpError(410, 'revoked', 'This link has been revoked')
  if (link.expiresAt && link.expiresAt < new Date()) throw new HttpError(410, 'expired', 'This link has expired')
  const sensitive = await prisma.fieldDef.findMany({ where: { sensitive: true }, select: { key: true } })
  const scope: Scope = {
    blockIds: link.blockIds, floorIds: link.floorIds, categoryIds: link.categoryIds,
    hidden: new Set([...link.hiddenFields, ...sensitive.map((f) => f.key)]),
  }
  return { link, scope }
}

export const publicRouter = Router()
publicRouter.use(limitByIp('public', 300, 60e3)) // guessing tokens is hopeless (256-bit), this just caps scraping

publicRouter.get('/:token', async (req, res) => {
  const { link, scope } = await resolve(req)
  const [settings, fields, locations, categories] = await Promise.all([
    getSettings(), getFields(), getLocationTree(scope),
    prisma.category.findMany({ where: scope.categoryIds?.length ? { id: { in: scope.categoryIds } } : undefined, orderBy: [{ order: 'asc' }, { name: 'asc' }] }),
  ])
  res.json({
    link: { name: link.name, expiresAt: link.expiresAt },
    settings,
    fields: fields.filter((f) => !scope.hidden.has(f.key)),
    locations: locations.filter((b) => b.floors.length),
    categories,
  })
})
publicRouter.get('/:token/stock', async (req, res) => { res.json(await listStock(req.query, (await resolve(req)).scope)) })
publicRouter.get('/:token/stock/summary', async (req, res) => { res.json(await summarize(req.query, (await resolve(req)).scope)) })
publicRouter.get('/:token/stock/trends', async (req, res) => { res.json(await trends(req.query, (await resolve(req)).scope)) })
