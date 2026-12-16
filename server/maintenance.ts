import { prisma } from './prisma.js'

const HOUR = 3600e3
export const IMPORT_STALE_MS = 24 * HOUR

/**
 * Housekeeping that would otherwise grow forever:
 *  - login sessions that expired or were revoked
 *  - imports started but never finished (staged rows are deleted; the job is marked "expired")
 *  - imports that died half-applied (staged rows deleted; marked "failed"; what was applied can still be undone)
 * TTL indexes cover sessions/rate limits/reset links too; this is the belt to their braces.
 */
export async function cleanup(now = new Date()) {
  const stale = new Date(now.getTime() - IMPORT_STALE_MS)
  const sessions = await prisma.session.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { revokedAt: { not: null } }] } })
  const abandoned = await prisma.importJob.findMany({ where: { status: { in: ['uploading', 'ready', 'committing'] }, updatedAt: { lt: stale } }, select: { id: true, status: true } })
  for (const j of abandoned) {
    await prisma.importRow.deleteMany({ where: { jobId: j.id } })
    await prisma.importJob.update({ where: { id: j.id }, data: { status: j.status === 'committing' ? 'failed' : 'expired' } })
  }
  return { sessions: sessions.count, imports: abandoned.length }
}

// ponytail: opportunistic, at most every 10 minutes per instance; a Vercel Schedule can call /api/admin/cleanup if traffic is very low.
let last = 0
export function maybeCleanup() {
  if (Date.now() - last < 10 * 60e3) return
  last = Date.now()
  cleanup().catch((e) => console.error('[cleanup]', e))
}
