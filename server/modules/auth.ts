import { Router, type Response } from 'express'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import { prisma } from '../prisma.js'
import { isProd } from '../env.js'
import { HttpError, parse } from '../http.js'
import { requireAuth, signAccess } from '../middleware/auth.js'
import { changePasswordSchema, loginSchema, profileSchema, resetPasswordSchema } from '../../shared/schemas.js'
import { hit, limitByIp, resetLimit, tooMany } from '../rate-limit.js'
import { maybeCleanup } from '../maintenance.js'

const COOKIE = 'torii_rt'
const REFRESH_DAYS = 7
export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex')

async function issueSession(res: Response, userId: string, tokenVersion: number) {
  const raw = crypto.randomBytes(48).toString('base64url')
  const expiresAt = new Date(Date.now() + REFRESH_DAYS * 864e5)
  await prisma.session.create({ data: { userId, refreshHash: sha256(raw), expiresAt } })
  res.cookie(COOKIE, raw, { httpOnly: true, secure: isProd, sameSite: 'strict', path: '/api/auth', expires: expiresAt })
  return signAccess(userId, tokenVersion)
}

async function userDto(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { role: true } })
  return { id: u.id, email: u.email, name: u.name, role: u.role.name, permissions: u.role.permissions, mustChangePassword: u.mustChangePassword }
}

export const authRouter = Router()

const WINDOW = 15 * 60e3

// Two shared limits: per IP (one machine hammering) and per account (many machines guessing one password).
authRouter.post('/login', limitByIp('login', 30, WINDOW), async (req, res) => {
  const { email, password } = parse(loginSchema, req.body)
  const account = await hit(`login:user:${email}`, 8, WINDOW)
  if (!account.ok) tooMany(res, account.retryAfter, 'sign-in attempts for this account')
  const user = await prisma.user.findUnique({ where: { email } })
  // Same message and a hash compare either way, so the response does not reveal which emails exist.
  const ok = await bcrypt.compare(password, user?.passwordHash ?? '$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv')
  if (!user || !ok) throw new HttpError(401, 'invalid_credentials', 'Incorrect email or password')
  if (!user.active) throw new HttpError(403, 'inactive', 'This account is disabled')
  await resetLimit(`login:user:${email}`)
  maybeCleanup()
  const accessToken = await issueSession(res, user.id, user.tokenVersion)
  res.json({ accessToken, user: await userDto(user.id) })
})

authRouter.post('/refresh', limitByIp('refresh', 300, WINDOW), async (req, res) => {
  const raw = req.cookies?.[COOKIE]
  if (!raw) throw new HttpError(401, 'unauthenticated', 'Please sign in')
  // Rotation: the old token is deleted in the same step, so a stolen token works at most once.
  const session = await prisma.session.delete({ where: { refreshHash: sha256(raw) }, include: { user: true } }).catch(() => null)
  if (!session || session.expiresAt < new Date() || !session.user.active) {
    res.clearCookie(COOKIE, { path: '/api/auth' })
    throw new HttpError(401, 'unauthenticated', 'Session expired. Please sign in again.')
  }
  const accessToken = await issueSession(res, session.userId, session.user.tokenVersion)
  res.json({ accessToken, user: await userDto(session.userId) })
})

authRouter.post('/logout', async (req, res) => {
  const raw = req.cookies?.[COOKIE]
  if (raw) await prisma.session.deleteMany({ where: { refreshHash: sha256(raw) } })
  res.clearCookie(COOKIE, { path: '/api/auth' })
  res.status(204).end()
})

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json(await userDto(req.user!.id))
})

authRouter.patch('/me', requireAuth, async (req, res) => {
  const { name } = parse(profileSchema, req.body)
  await prisma.user.update({ where: { id: req.user!.id }, data: { name } })
  res.json(await userDto(req.user!.id))
})

// ── Password reset by one-time link. An admin creates it (POST /users/:id/reset-link) and shares it; no email service.
const resetLookup = async (token: string) => {
  const r = await prisma.passwordReset.findUnique({ where: { tokenHash: sha256(token) } })
  if (!r || r.usedAt || r.expiresAt < new Date()) throw new HttpError(410, 'expired', 'This reset link has expired or was already used. Ask an admin for a new one.')
  return r
}

authRouter.get('/reset/:token', limitByIp('reset', 30, WINDOW), async (req, res) => {
  const r = await resetLookup(String(req.params.token))
  const u = await prisma.user.findUniqueOrThrow({ where: { id: r.userId }, select: { email: true } })
  res.json({ email: u.email, expiresAt: r.expiresAt })
})

authRouter.post('/reset', limitByIp('reset', 30, WINDOW), async (req, res) => {
  const { token, newPassword } = parse(resetPasswordSchema, req.body)
  const r = await resetLookup(token)
  await prisma.$transaction([
    prisma.passwordReset.update({ where: { id: r.id }, data: { usedAt: new Date() } }),
    prisma.user.update({ where: { id: r.userId }, data: { passwordHash: await bcrypt.hash(newPassword, 12), mustChangePassword: false, tokenVersion: { increment: 1 } } }),
    prisma.session.deleteMany({ where: { userId: r.userId } }),
  ])
  res.status(204).end()
})

authRouter.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = parse(changePasswordSchema, req.body)
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } })
  if (!(await bcrypt.compare(currentPassword, user.passwordHash)))
    throw new HttpError(400, 'validation', 'Current password is incorrect', { currentPassword: ['Incorrect password'] })
  // Bumping tokenVersion signs out every other device; this device gets a fresh session.
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, 12), mustChangePassword: false, tokenVersion: { increment: 1 } },
  })
  await prisma.session.deleteMany({ where: { userId: user.id } })
  const accessToken = await issueSession(res, user.id, updated.tokenVersion)
  res.json({ accessToken, user: await userDto(user.id) })
})
