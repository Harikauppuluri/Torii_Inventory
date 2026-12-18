import bcrypt from 'bcryptjs'
import { prisma } from './prisma.js'
import { env } from './env.js'
import { DEFAULT_FIELDS } from '../shared/fields.js'
import { ALL_PERMISSIONS } from '../shared/permissions.js'

export const DEFAULT_SETTINGS = {
  orgName: 'ToriiMinds',
  locale: 'en-IN',
  // Names shown for the three area types (dashboard, badges, filters). Editable in Admin → Settings.
  areaKindLabels: { ROOM: 'Room', STORE: 'Store', STAFF: 'Issued to staff' },
}

const DEFAULT_CONDITION_STATUS = { Good: 'good', Damaged: 'critical', 'Under Repair': 'warning' }

/** MongoDB TTL indexes: the database itself deletes expired sessions, reset links and rate-limit windows. */
async function ensureTtlIndexes() {
  for (const [collection, field] of [['Session', 'expiresAt'], ['PasswordReset', 'expiresAt'], ['RateLimit', 'resetAt']] as const) {
    await prisma.$runCommandRaw({ createIndexes: collection, indexes: [{ key: { [field]: 1 }, name: `ttl_${field}`, expireAfterSeconds: 0 }] })
  }
}

/** Idempotent: inserts defaults only where missing. Runs once per cold start. */
async function ensureDefaults() {
  // Create any core field the database doesn't have yet (new core fields reach existing installs); never touch edited ones.
  const have = new Set((await prisma.fieldDef.findMany({ select: { key: true } })).map((f) => f.key))
  const missing = DEFAULT_FIELDS.map((f, order) => ({ ...f, order: f.key === 'image' ? -1 : order })).filter((f) => !have.has(f.key)) // image: first column
  if (missing.length) await prisma.fieldDef.createMany({ data: missing })
  const condition = await prisma.fieldDef.findUnique({ where: { key: 'condition' } })
  if (condition && !condition.optionStatus) await prisma.fieldDef.update({ where: { key: 'condition' }, data: { optionStatus: DEFAULT_CONDITION_STATUS } })
  await ensureTtlIndexes().catch((e) => console.warn('[bootstrap] TTL indexes:', e.message))
  // Staff directory starts from everyone stock is already issued to.
  if ((await prisma.person.count()) === 0) {
    const names = (await prisma.stock.findMany({ where: { assignee: { not: '' } }, select: { assignee: true }, distinct: ['assignee'] })).map((s) => s.assignee)
    if (names.length) await prisma.person.createMany({ data: names.map((name) => ({ name, images: [], videos: [] })) })
  } else {
    // Backfill media arrays on any legacy Person documents missing images/videos.
    await prisma.$runCommandRaw({
      update: 'Person',
      updates: [
        { q: { images: { $exists: false } }, u: { $set: { images: [] } }, multi: true },
        { q: { videos: { $exists: false } }, u: { $set: { videos: [] } }, multi: true },
      ],
    }).catch((e) => console.warn('[bootstrap] Person media backfill:', e.message))
  }
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await prisma.setting.upsert({ where: { key }, create: { key, value }, update: {} })
  }
  const admin = await prisma.role.upsert({
    where: { name: 'Admin' },
    create: { name: 'Admin', description: 'Full access', permissions: ALL_PERMISSIONS, isSystem: true },
    update: { permissions: ALL_PERMISSIONS }, // new permission keys reach Admin automatically
  })
  await prisma.role.upsert({
    where: { name: 'Viewer' },
    create: { name: 'Viewer', description: 'Read-only access', permissions: ['stock.view', 'stock.export'] },
    update: {},
  })
  if ((await prisma.user.count({ where: { roleId: admin.id } })) === 0) {
    await prisma.user.create({
      data: {
        name: env.ADMIN_NAME, email: env.ADMIN_EMAIL.toLowerCase(), roleId: admin.id,
        passwordHash: await bcrypt.hash(env.ADMIN_PASSWORD, 12), mustChangePassword: true,
      },
    })
  }
}

let once: Promise<void> | undefined
export const bootstrap = () => (once ??= ensureDefaults().catch((e) => { once = undefined; throw e }))
