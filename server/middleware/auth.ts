import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../env.js'
import { prisma } from '../prisma.js'
import { HttpError, forbidden } from '../http.js'
import type { Permission } from '../../shared/permissions.js'

export interface AuthUser { id: string; email: string; name: string; role: string; permissions: Set<string>; mustChangePassword: boolean }
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { user?: AuthUser } }
}

export const ACCESS_TTL = '15m'
export const signAccess = (userId: string, tokenVersion: number) =>
  jwt.sign({ sub: userId, tv: tokenVersion }, env.JWT_SECRET, { expiresIn: ACCESS_TTL })

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'unauthenticated', 'Please sign in')
  let payload: { sub: string; tv: number }
  try {
    payload = jwt.verify(header.slice(7), env.JWT_SECRET) as typeof payload
  } catch {
    throw new HttpError(401, 'token_expired', 'Session expired')
  }
  // ponytail: one indexed lookup per request so role/permission changes and deactivation apply immediately.
  const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: { role: true } })
  if (!user || !user.active || user.tokenVersion !== payload.tv) throw new HttpError(401, 'unauthenticated', 'Please sign in')
  req.user = {
    id: user.id, email: user.email, name: user.name, role: user.role.name,
    permissions: new Set(user.role.permissions), mustChangePassword: user.mustChangePassword,
  }
  next()
}

export const can = (req: Request, p: Permission) => !!req.user?.permissions.has(p)

export const requirePermission = (...perms: Permission[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!perms.every((p) => can(req, p))) throw forbidden()
  next()
}
