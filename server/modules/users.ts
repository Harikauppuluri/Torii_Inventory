import { Router } from 'express'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import { sha256 } from './auth.js'
import { prisma } from '../prisma.js'
import { HttpError, param, parse } from '../http.js'
import { requirePermission } from '../middleware/auth.js'
import { roleSchema, userCreateSchema, userUpdateSchema } from '../../shared/schemas.js'

const select = { id: true, name: true, email: true, active: true, mustChangePassword: true, createdAt: true, role: { select: { id: true, name: true } } }

export const usersRouter = Router()
usersRouter.use(requirePermission('users.manage'))

usersRouter.get('/', async (_req, res) => {
  res.json(await prisma.user.findMany({ select, orderBy: { createdAt: 'asc' } }))
})

usersRouter.post('/', async (req, res) => {
  const { password, ...data } = parse(userCreateSchema, req.body)
  const user = await prisma.user.create({
    data: { ...data, passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true }, select,
  })
  res.status(201).json(user)
})

usersRouter.patch('/:id', async (req, res) => {
  const id = param(req, 'id')
  const { password, ...data } = parse(userUpdateSchema, req.body)
  if (id === req.user!.id && (data.active === false || data.roleId))
    throw new HttpError(400, 'self_lockout', 'You cannot disable yourself or change your own role')
  const revoke = password || data.active === false || data.roleId
  const user = await prisma.user.update({
    where: { id },
    data: {
      ...data,
      ...(password && { passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true }),
      ...(revoke && { tokenVersion: { increment: 1 } }), // force re-login on security-relevant changes
    },
    select,
  })
  if (revoke) await prisma.session.deleteMany({ where: { userId: id } })
  res.json(user)
})

// One-time link valid 24h. Shown once to the admin, who shares it; only the hash is stored.
usersRouter.post('/:id/reset-link', async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: param(req, 'id') } })
  const token = crypto.randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + 24 * 3600e3)
  await prisma.passwordReset.deleteMany({ where: { userId: user.id, usedAt: null } }) // only the newest link works
  await prisma.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt } })
  res.status(201).json({ token, expiresAt })
})

export const rolesRouter = Router()

rolesRouter.get('/', requirePermission('roles.manage'), async (_req, res) => {
  const roles = await prisma.role.findMany({ orderBy: { createdAt: 'asc' }, include: { _count: { select: { users: true } } } })
  res.json(roles.map(({ _count, ...r }) => ({ ...r, userCount: _count.users })))
})

// Users admin needs the role list for its picker without holding roles.manage.
rolesRouter.get('/options', requirePermission('users.manage'), async (_req, res) => {
  res.json(await prisma.role.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }))
})

rolesRouter.post('/', requirePermission('roles.manage'), async (req, res) => {
  res.status(201).json(await prisma.role.create({ data: parse(roleSchema, req.body) }))
})

rolesRouter.put('/:id', requirePermission('roles.manage'), async (req, res) => {
  const id = param(req, 'id')
  const role = await prisma.role.findUniqueOrThrow({ where: { id } })
  if (role.isSystem) throw new HttpError(400, 'system_role', `${role.name} is a system role and always has every permission`)
  res.json(await prisma.role.update({ where: { id }, data: parse(roleSchema, req.body) }))
})

rolesRouter.delete('/:id', requirePermission('roles.manage'), async (req, res) => {
  const id = param(req, 'id')
  const role = await prisma.role.findUniqueOrThrow({ where: { id }, include: { _count: { select: { users: true } } } })
  if (role.isSystem) throw new HttpError(400, 'system_role', 'System roles cannot be deleted')
  if (role._count.users) throw new HttpError(409, 'in_use', `Move the ${role._count.users} user(s) on this role first`)
  await prisma.role.delete({ where: { id } })
  res.status(204).end()
})
