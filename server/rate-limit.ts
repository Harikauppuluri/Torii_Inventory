import type { NextFunction, Request, Response } from 'express'
import { prisma } from './prisma.js'
import { HttpError } from './http.js'

/**
 * Fixed-window counter in MongoDB, so the limit holds across every Vercel instance
 * (an in-memory limiter would give an attacker a fresh budget on each instance).
 * Expired windows are removed by a TTL index on resetAt.
 */
export async function hit(key: string, limit: number, windowMs: number) {
  const now = new Date()
  const bumped = await prisma.rateLimit.updateMany({ where: { key, resetAt: { gt: now } }, data: { count: { increment: 1 } } })
  if (!bumped.count) {
    const resetAt = new Date(now.getTime() + windowMs)
    await prisma.rateLimit.upsert({ where: { key }, create: { key, count: 1, resetAt }, update: { count: 1, resetAt } })
    return { ok: true, retryAfter: 0 }
  }
  const doc = await prisma.rateLimit.findUnique({ where: { key } })
  const retryAfter = doc ? Math.max(1, Math.ceil((doc.resetAt.getTime() - now.getTime()) / 1000)) : 0
  return { ok: !doc || doc.count <= limit, retryAfter }
}

export const resetLimit = (key: string) => prisma.rateLimit.deleteMany({ where: { key } })

export function tooMany(res: Response, retryAfter: number, what = 'requests'): never {
  res.setHeader('Retry-After', String(retryAfter))
  throw new HttpError(429, 'rate_limited', `Too many ${what}. Try again in ${Math.ceil(retryAfter / 60)} minute(s).`)
}

/** Per-IP limiter middleware. req.ip is the real client IP because app sets `trust proxy` (Vercel's proxy). */
export const limitByIp = (name: string, limit: number, windowMs: number) => async (req: Request, res: Response, next: NextFunction) => {
  const r = await hit(`${name}:ip:${req.ip}`, limit, windowMs)
  if (!r.ok) tooMany(res, r.retryAfter)
  next()
}
