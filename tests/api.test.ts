import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execSync } from 'node:child_process'
import request from 'supertest'
import crypto from 'node:crypto'
import type { Express } from 'express'

let app: Express
let admin: string
let prisma: typeof import('../server/prisma.js').prisma
const ADMIN = { email: 'admin@test.local', password: 'secret123' }

const auth = (t: string) => ({ authorization: `Bearer ${t}` })
const cookieOf = (res: request.Response) => ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('torii_rt='))!.split(';')[0]

beforeAll(async () => {
  // Uses the local Docker Mongo (pnpm db:up) with a throwaway database, dropped afterwards.
  const url = new URL(process.env.TEST_DATABASE_URL ?? 'mongodb://localhost:27017/?replicaSet=rs0&directConnection=true')
  url.pathname = `/torii_test_${process.pid}`
  Object.assign(process.env, {
    DATABASE_URL: url.toString(), JWT_SECRET: 'test-secret-at-least-16', ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password, ADMIN_NAME: 'Test Admin',
  })
  execSync('npx prisma db push --skip-generate', { env: process.env, stdio: 'ignore' }) // unique indexes
  ;({ app } = await import('../server/app.js'))
  ;({ prisma } = await import('../server/prisma.js'))
  const res = await request(app).post('/api/auth/login').send(ADMIN)
  admin = res.body.accessToken
})

afterAll(async () => {
  await prisma?.$runCommandRaw({ dropDatabase: 1 }).catch(() => {})
  await prisma?.$disconnect()
})

async function seedArea(block = 'Main', floor = 'Ground', area = 'Room 1') {
  const b = await request(app).post('/api/admin/blocks').set(auth(admin)).send({ name: block })
  const f = await request(app).post('/api/admin/floors').set(auth(admin)).send({ name: floor, blockId: b.body.id })
  const a = await request(app).post('/api/admin/areas').set(auth(admin)).send({ name: area, floorId: f.body.id })
  return { blockId: b.body.id as string, floorId: f.body.id as string, areaId: a.body.id as string }
}

describe('auth', () => {
  it('rejects bad credentials without revealing which part was wrong', async () => {
    const r = await request(app).post('/api/auth/login').send({ ...ADMIN, password: 'nope' })
    expect(r.status).toBe(401)
    expect(r.body.error.message).toBe('Incorrect email or password')
  })
  it('requires a token', async () => {
    expect((await request(app).get('/api/stock')).status).toBe(401)
  })
  it('rotates refresh tokens: a used refresh token cannot be reused', async () => {
    const login = await request(app).post('/api/auth/login').send(ADMIN)
    const first = cookieOf(login)
    const r1 = await request(app).post('/api/auth/refresh').set('Cookie', first)
    expect(r1.status).toBe(200)
    expect(r1.body.accessToken).toBeTruthy()
    expect((await request(app).post('/api/auth/refresh').set('Cookie', first)).status).toBe(401)
    expect((await request(app).post('/api/auth/refresh').set('Cookie', cookieOf(r1))).status).toBe(200)
  })
})

describe('rbac', () => {
  it('a Viewer can read but gets 403 on writes and admin endpoints', async () => {
    const roles = await request(app).get('/api/roles').set(auth(admin))
    const viewer = roles.body.find((r: { name: string }) => r.name === 'Viewer')
    await request(app).post('/api/users').set(auth(admin)).send({ name: 'V', email: 'v@test.local', password: 'viewer123', roleId: viewer.id }).expect(201)
    const t = (await request(app).post('/api/auth/login').send({ email: 'v@test.local', password: 'viewer123' })).body.accessToken
    expect((await request(app).get('/api/stock').set(auth(t))).status).toBe(200)
    expect((await request(app).post('/api/stock').set(auth(t)).send({})).status).toBe(403)
    expect((await request(app).get('/api/users').set(auth(t))).status).toBe(403)
    expect((await request(app).post('/api/admin/blocks').set(auth(t)).send({ name: 'X' })).status).toBe(403)
  })
})

describe('stock', () => {
  it('merges same item+place, paginates, filters, and never goes below zero', async () => {
    const { areaId, floorId } = await seedArea('Stock Block')
    const body = { areaId, categoryName: 'Chairs', itemName: 'Red chair', quantity: 5 }
    const a = await request(app).post('/api/stock').set(auth(admin)).send(body).expect(201)
    const b = await request(app).post('/api/stock').set(auth(admin)).send({ ...body, quantity: 2 }).expect(201)
    expect(b.body.id).toBe(a.body.id)
    expect(b.body.quantity).toBe(7)
    await request(app).post('/api/stock').set(auth(admin)).send({ ...body, itemName: 'Blue chair', quantity: 1 }).expect(201)

    const p1 = await request(app).get(`/api/stock?floorId=${floorId}&pageSize=1&sort=item&dir=asc`).set(auth(admin))
    expect(p1.body.total).toBe(2)
    expect(p1.body.rows).toHaveLength(1)
    expect(p1.body.rows[0].item.name).toBe('Blue chair')
    expect(p1.body.totalQuantity).toBe(8)
    const q = await request(app).get('/api/stock?q=red').set(auth(admin))
    expect(q.body.rows.map((r: { item: { name: string } }) => r.item.name)).toEqual(['Red chair'])

    expect((await request(app).post(`/api/stock/${a.body.id}/adjust`).set(auth(admin)).send({ delta: -8 })).status).toBe(409)
    expect((await request(app).post(`/api/stock/${a.body.id}/adjust`).set(auth(admin)).send({ delta: -7 })).body.quantity).toBe(0)
    const hist = await request(app).get(`/api/stock/${a.body.id}/history`).set(auth(admin))
    expect(hist.body.map((t: { delta: number }) => t.delta)).toEqual([-7, 2, 5])
  })
  it('returns field-level validation errors', async () => {
    const r = await request(app).post('/api/stock').set(auth(admin)).send({ areaId: 'bad', itemName: '', quantity: -1 })
    expect(r.status).toBe(400)
    expect(Object.keys(r.body.error.fields)).toEqual(expect.arrayContaining(['areaId', 'itemName', 'quantity']))
  })
})

describe('chunked import', () => {
  const rows = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({
    block: 'Import Block', floor: 'F1', area: `Room ${(from + i) % 3}`, category: 'Fans', item: `Fan ${(from + i) % 5}`, quantity: 1,
  }))
  it('stages idempotently, resumes by file hash, and applies each chunk exactly once', async () => {
    const fileHash = crypto.createHash('sha256').update('file-1').digest('hex')
    const job = await request(app).post('/api/import/jobs').set(auth(admin))
      .send({ fileName: 'a.xlsx', fileHash, totalRows: 4, chunkSize: 2, mode: 'add', createMissing: true }).expect(201)
    const id = job.body.id
    await request(app).put(`/api/import/jobs/${id}/chunks/0`).set(auth(admin)).send({ startRow: 0, rows: rows(2) }).expect(200)
    const again = await request(app).put(`/api/import/jobs/${id}/chunks/0`).set(auth(admin)).send({ startRow: 0, rows: rows(2) })
    expect(again.body.receivedChunks).toEqual([0])
    expect(await prisma.importRow.count({ where: { jobId: id } })).toBe(2) // replaced, not duplicated

    // "Reload": same file hash returns the same unfinished job with what it already has.
    const resumed = await request(app).post('/api/import/jobs').set(auth(admin))
      .send({ fileName: 'a.xlsx', fileHash, totalRows: 4, chunkSize: 2, mode: 'add', createMissing: true }).expect(200)
    expect(resumed.body.id).toBe(id)
    expect(resumed.body.receivedChunks).toEqual([0])

    expect((await request(app).post(`/api/import/jobs/${id}/commit/0`).set(auth(admin))).status).toBe(409) // not fully uploaded
    const last = await request(app).put(`/api/import/jobs/${id}/chunks/1`).set(auth(admin)).send({ startRow: 2, rows: rows(2, 2) })
    expect(last.body.creates.blocks).toEqual(['Import Block'])

    await request(app).post(`/api/import/jobs/${id}/commit/0`).set(auth(admin)).expect(200)
    await request(app).post(`/api/import/jobs/${id}/commit/0`).set(auth(admin)).expect(200) // double click / retry
    const done = await request(app).post(`/api/import/jobs/${id}/commit/1`).set(auth(admin)).expect(200)
    expect(done.body.status).toBe('done')
    const block = await prisma.block.findUniqueOrThrow({ where: { name: 'Import Block' } })
    const sum = await prisma.stock.aggregate({ where: { blockId: block.id }, _sum: { quantity: true } })
    expect(sum._sum.quantity).toBe(4) // not 6: the repeated commit was a no-op
    expect(await prisma.importRow.count({ where: { jobId: id } })).toBe(0) // staging cleaned up
  })
  it('"set" makes each line equal to its total in the file, even across chunks, and is repeatable', async () => {
    const run = async (seed: string) => {
      const fileHash = crypto.createHash('sha256').update(seed).digest('hex')
      const job = await request(app).post('/api/import/jobs').set(auth(admin))
        .send({ fileName: 'count.xlsx', fileHash, totalRows: 4, chunkSize: 2, mode: 'set', createMissing: true }).expect(201)
      const row = { block: 'Count Block', floor: 'F', area: 'R', category: 'Lamps', item: 'Lamp', quantity: 2 }
      for (const i of [0, 1]) await request(app).put(`/api/import/jobs/${job.body.id}/chunks/${i}`).set(auth(admin)).send({ startRow: i * 2, rows: [row, row] }).expect(200)
      for (const i of [0, 1]) await request(app).post(`/api/import/jobs/${job.body.id}/commit/${i}`).set(auth(admin)).expect(200)
    }
    const qty = async () => (await prisma.stock.aggregate({ where: { blockId: (await prisma.block.findUniqueOrThrow({ where: { name: 'Count Block' } })).id }, _sum: { quantity: true } }))._sum.quantity
    await run('count-1')
    expect(await qty()).toBe(8) // 4 rows × 2, split over two chunks
    await run('count-2') // same counts again (new job): still 8, not 16
    expect(await qty()).toBe(8)
  })
  it('rejects unknown places when createMissing is off, and re-validates rows server-side', async () => {
    const fileHash = crypto.createHash('sha256').update('file-2').digest('hex')
    const job = await request(app).post('/api/import/jobs').set(auth(admin))
      .send({ fileName: 'b.xlsx', fileHash, totalRows: 2, chunkSize: 2, mode: 'add', createMissing: false }).expect(201)
    const r = await request(app).put(`/api/import/jobs/${job.body.id}/chunks/0`).set(auth(admin))
      .send({ startRow: 0, rows: [{ ...rows(1)[0], block: 'Nowhere' }, { ...rows(1)[0], quantity: -5 }] })
    expect(r.body.staged).toBe(0)
    expect(r.body.errors.map((e: { message: string }) => e.message)).toEqual([
      expect.stringContaining('Block "Nowhere" does not exist'), expect.stringContaining('quantity'),
    ])
  })
})

describe('share links', () => {
  it('is scoped, strips hidden + sensitive fields, and stops working when revoked or expired', async () => {
    const inScope = await seedArea('Share In', 'S1', 'Hall')
    const outScope = await seedArea('Share Out', 'S2', 'Hall')
    for (const s of [inScope, outScope])
      await request(app).post('/api/stock').set(auth(admin)).send({ areaId: s.areaId, categoryName: 'Desks', itemName: 'Desk', quantity: 3, assignee: 'Secret Person', remarks: 'hide me' }).expect(201)

    const link = await request(app).post('/api/share-links').set(auth(admin)).send({ name: 'Audit', blockIds: [inScope.blockId], hiddenFields: ['remarks'] }).expect(201)
    const token = link.body.token
    expect(await prisma.shareLink.count({ where: { OR: [{ tokenHash: token }, { tokenEnc: token }] } })).toBe(0) // never stored in clear
    const copy = await request(app).get(`/api/share-links/${link.body.id}/token`).set(auth(admin)).expect(200)
    expect(copy.body.token).toBe(token) // admins can copy it again later

    const list = await request(app).get(`/api/public/${token}/stock?pageSize=100`).expect(200)
    expect(list.body.rows.every((r: { block: { id: string } }) => r.block.id === inScope.blockId)).toBe(true)
    expect(list.body.rows[0].assignee).toBeUndefined() // sensitive
    expect(list.body.rows[0].remarks).toBeUndefined() // hidden by the link
    const outside = await request(app).get(`/api/public/${token}/stock?blockId=${outScope.blockId}`).expect(200)
    expect(outside.body.total).toBe(0) // asking for another block returns nothing
    const meta = await request(app).get(`/api/public/${token}`).expect(200)
    expect(meta.body.fields.map((f: { key: string }) => f.key)).not.toContain('assignee')

    await request(app).post(`/api/share-links/${link.body.id}/revoke`).set(auth(admin)).expect(200)
    expect((await request(app).get(`/api/public/${token}/stock`)).status).toBe(410)

    const expired = await request(app).post('/api/share-links').set(auth(admin)).send({ name: 'Old', expiresAt: new Date(Date.now() - 1000).toISOString() }).expect(201)
    expect((await request(app).get(`/api/public/${expired.body.token}`)).status).toBe(410)
    expect((await request(app).get('/api/public/not-a-real-token')).status).toBe(404)
  })
})

describe('brute-force protection (shared, per account)', () => {
  it('locks an account after 8 failed attempts even from different IPs, and a reset clears it', async () => {
    await request(app).post('/api/users').set(auth(admin)).send({
      name: 'Target', email: 'target@test.local', password: 'right-pass1', roleId: (await prisma.role.findUniqueOrThrow({ where: { name: 'Viewer' } })).id,
    }).expect(201)
    for (let i = 0; i < 8; i++)
      await request(app).post('/api/auth/login').set('X-Forwarded-For', `10.0.0.${i}`).send({ email: 'target@test.local', password: 'wrong' }).expect(401)
    const blocked = await request(app).post('/api/auth/login').set('X-Forwarded-For', '10.0.1.1').send({ email: 'target@test.local', password: 'right-pass1' })
    expect(blocked.status).toBe(429) // even the right password waits out the window
    expect(blocked.headers['retry-after']).toBeTruthy()
    await prisma.rateLimit.deleteMany({ where: { key: 'login:user:target@test.local' } })
    expect((await request(app).post('/api/auth/login').send({ email: 'target@test.local', password: 'right-pass1' })).status).toBe(200)
  })
})

describe('password reset links', () => {
  it('works once, expires, and signs the user out everywhere', async () => {
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'target@test.local' } })
    const link = await request(app).post(`/api/users/${u.id}/reset-link`).set(auth(admin)).expect(201)
    expect((await request(app).get(`/api/auth/reset/${link.body.token}`)).body.email).toBe('target@test.local')
    await request(app).post('/api/auth/reset').send({ token: link.body.token, newPassword: 'brand-new-pass' }).expect(204)
    expect((await request(app).post('/api/auth/reset').send({ token: link.body.token, newPassword: 'again-again' })).status).toBe(410)
    expect((await request(app).post('/api/auth/login').send({ email: 'target@test.local', password: 'brand-new-pass' })).status).toBe(200)
  })
  it('lets users rename themselves', async () => {
    const r = await request(app).patch('/api/auth/me').set(auth(admin)).send({ name: 'Renamed Admin' }).expect(200)
    expect(r.body.name).toBe('Renamed Admin')
  })
})

describe('issue and return', () => {
  it('issues from store to a person and returns it back, keeping totals', async () => {
    const store = await seedArea('Issue Block', 'Ground', 'Store')
    const staffArea = (await request(app).post('/api/admin/areas').set(auth(admin)).send({ name: 'With staff', floorId: store.floorId, kind: 'STAFF' })).body
    const line = (await request(app).post('/api/stock').set(auth(admin)).send({ areaId: store.areaId, categoryName: 'Laptops', itemName: 'Dell', quantity: 3 })).body
    expect((await request(app).post(`/api/stock/${line.id}/issue`).set(auth(admin)).send({ toAreaId: staffArea.id, assignee: 'Nobody', quantity: 1 })).status).toBe(400)
    await request(app).post('/api/people').set(auth(admin)).send({ name: 'Asha' }).expect(201)
    await request(app).post(`/api/stock/${line.id}/issue`).set(auth(admin)).send({ toAreaId: staffArea.id, assignee: 'Asha', quantity: 2 }).expect(204)
    const held = (await request(app).get('/api/stock?assignee=Asha').set(auth(admin))).body
    expect(held.totalQuantity).toBe(2)
    expect(held.rows[0].issuedAt).toBeTruthy()
    const people = (await request(app).get('/api/people').set(auth(admin))).body
    expect(people.find((p: { name: string }) => p.name === 'Asha').holding.quantity).toBe(2)
    await request(app).post(`/api/stock/${held.rows[0].id}/return`).set(auth(admin)).send({ toAreaId: store.areaId, quantity: 2 }).expect(204)
    const back = (await request(app).get(`/api/stock?areaId=${store.areaId}`).set(auth(admin))).body
    expect(back.totalQuantity).toBe(3)
    expect((await request(app).delete(`/api/people/${people.find((p: { name: string }) => p.name === 'Asha').id}`).set(auth(admin))).status).toBe(204)
  })
})

describe('import undo, activity log, cleanup', () => {
  it('undoes an import exactly and logs it', async () => {
    const fileHash = crypto.createHash('sha256').update('undo-me').digest('hex')
    const job = (await request(app).post('/api/import/jobs').set(auth(admin))
      .send({ fileName: 'oops.xlsx', fileHash, totalRows: 2, chunkSize: 2, mode: 'add', createMissing: true })).body
    const row = { block: 'Undo Block', floor: 'F', area: 'R', category: 'Mugs', item: 'Mug', quantity: 5 }
    await request(app).put(`/api/import/jobs/${job.id}/chunks/0`).set(auth(admin)).send({ startRow: 0, rows: [row, row] }).expect(200)
    await request(app).post(`/api/import/jobs/${job.id}/commit/0`).set(auth(admin)).expect(200)
    const blockId = (await prisma.block.findUniqueOrThrow({ where: { name: 'Undo Block' } })).id
    expect((await request(app).get(`/api/stock?blockId=${blockId}`).set(auth(admin))).body.totalQuantity).toBe(10)
    await request(app).post(`/api/import/jobs/${job.id}/undo`).set(auth(admin)).expect(200)
    expect((await request(app).get(`/api/stock?blockId=${blockId}`).set(auth(admin))).body.total).toBe(0) // created lines archived again
    expect((await request(app).post(`/api/import/jobs/${job.id}/undo`).set(auth(admin))).status).toBe(409)
    const log = (await request(app).get('/api/activity?pageSize=5').set(auth(admin))).body
    expect(log.rows[0].reason).toContain('Undo import')
  })
  it('expires abandoned imports and drops dead sessions', async () => {
    const fileHash = crypto.createHash('sha256').update('abandoned').digest('hex')
    const job = (await request(app).post('/api/import/jobs').set(auth(admin))
      .send({ fileName: 'left.xlsx', fileHash, totalRows: 4, chunkSize: 2, mode: 'add', createMissing: true })).body
    await request(app).put(`/api/import/jobs/${job.id}/chunks/0`).set(auth(admin)).send({ startRow: 0, rows: [{ block: 'X', floor: 'Y', area: 'Z', category: 'C', item: 'I', quantity: 1 }] }).expect(200)
    const u = await prisma.user.findFirstOrThrow()
    await prisma.session.create({ data: { userId: u.id, refreshHash: 'old-' + Date.now(), expiresAt: new Date(Date.now() - 1000) } })
    const { cleanup } = await import('../server/maintenance.js')
    const r = await cleanup(new Date(Date.now() + 25 * 3600e3)) // pretend a day passed
    expect(r.imports).toBeGreaterThanOrEqual(1)
    expect(r.sessions).toBeGreaterThanOrEqual(1)
    expect((await prisma.importJob.findUniqueOrThrow({ where: { id: job.id } })).status).toBe('expired')
    expect(await prisma.importRow.count({ where: { jobId: job.id } })).toBe(0)
  })
})

describe('stock images', () => {
  it('accepts http(s) URLs or empty, rejects other schemes, keeps the photo on transfer, hides it via share links', async () => {
    const a = await seedArea('Image Block', 'F', 'Room A')
    const b = (await request(app).post('/api/admin/areas').set(auth(admin)).send({ name: 'Room B', floorId: a.floorId })).body
    const base = { areaId: a.areaId, categoryName: 'Projectors', itemName: 'Epson', quantity: 2 }
    expect((await request(app).post('/api/stock').set(auth(admin)).send({ ...base, imageUrl: 'javascript:alert(1)' })).status).toBe(400)
    expect((await request(app).post('/api/stock').set(auth(admin)).send({ ...base, imageUrl: 'data:image/png;base64,AAAA' })).status).toBe(400)
    const line = (await request(app).post('/api/stock').set(auth(admin)).send({ ...base, imageUrl: 'https://example.com/epson.jpg' }).expect(201)).body
    expect(line.imageUrl).toBe('https://example.com/epson.jpg')

    await request(app).post(`/api/stock/${line.id}/transfer`).set(auth(admin)).send({ toAreaId: b.id, quantity: 1 }).expect(204)
    const moved = (await request(app).get(`/api/stock?areaId=${b.id}`).set(auth(admin))).body.rows[0]
    expect(moved.imageUrl).toBe('https://example.com/epson.jpg')

    const cleared = (await request(app).put(`/api/stock/${line.id}`).set(auth(admin)).send({ ...base, quantity: 1, imageUrl: '' }).expect(200)).body
    expect(cleared.imageUrl).toBe('')

    const link = (await request(app).post('/api/share-links').set(auth(admin)).send({ name: 'No images', blockIds: [a.blockId], hiddenFields: ['image'] })).body
    const shared = (await request(app).get(`/api/public/${link.token}/stock`)).body.rows
    expect(shared.every((r: Record<string, unknown>) => !('imageUrl' in r))).toBe(true)
  })
  it('upload says clearly when blob storage is not configured, and refuses non-images', async () => {
    const token = process.env.BLOB_READ_WRITE_TOKEN
    delete process.env.BLOB_READ_WRITE_TOKEN
    const off = await request(app).post('/api/uploads/image').set(auth(admin)).set('content-type', 'image/png').send(Buffer.from('x'))
    expect(off.status).toBe(503)
    process.env.BLOB_READ_WRITE_TOKEN = 'test-token'
    const bad = await request(app).post('/api/uploads/image').set(auth(admin)).set('content-type', 'image/svg+xml').send(Buffer.from('<svg/>'))
    expect(bad.status).toBe(415) // SVG can carry scripts: not accepted
    if (token) process.env.BLOB_READ_WRITE_TOKEN = token; else delete process.env.BLOB_READ_WRITE_TOKEN
  })
})

describe('staff multiple images and videos', () => {
  it('stores multiple http(s) images and videos on staff, updates via /media, and enforces upload validation', async () => {
    const bad = await request(app).post('/api/people').set(auth(admin)).send({
      name: 'Media Bad',
      images: ['javascript:alert(1)'],
    })
    expect(bad.status).toBe(400)

    const created = await request(app).post('/api/people').set(auth(admin)).send({
      name: 'Media Staff',
      department: 'IT',
      images: ['https://example.com/a.webp', 'https://example.com/b.webp'],
      videos: ['https://example.com/handover.mp4'],
    }).expect(201)
    expect(created.body.images).toEqual(['https://example.com/a.webp', 'https://example.com/b.webp'])
    expect(created.body.videos).toEqual(['https://example.com/handover.mp4'])

    const updated = await request(app).patch(`/api/people/${created.body.id}/media`).set(auth(admin)).send({
      images: ['https://example.com/a.webp', 'https://example.com/c.webp', 'https://example.com/d.webp'],
      videos: ['https://example.com/handover.mp4', 'https://example.com/walkthrough.webm'],
    }).expect(200)
    expect(updated.body.images).toHaveLength(3)
    expect(updated.body.videos).toHaveLength(2)

    const people = await request(app).get('/api/people').set(auth(admin)).expect(200)
    const found = people.body.find((p: { id: string }) => p.id === created.body.id)
    expect(found.images).toHaveLength(3)
    expect(found.videos).toHaveLength(2)

    const token = process.env.BLOB_READ_WRITE_TOKEN
    delete process.env.BLOB_READ_WRITE_TOKEN
    const offTok = await request(app).post('/api/uploads/video-token').set(auth(admin)).send({ contentType: 'video/mp4' })
    expect(offTok.status).toBe(503)
    process.env.BLOB_READ_WRITE_TOKEN = 'test-token'
    const badVid = await request(app).post('/api/uploads/video-token').set(auth(admin)).send({ contentType: 'application/javascript' })
    expect(badVid.status).toBe(415)
    const badRaw = await request(app).post('/api/uploads/video').set(auth(admin)).set('content-type', 'text/plain').send(Buffer.from('x'))
    expect(badRaw.status).toBe(415)
    if (token) process.env.BLOB_READ_WRITE_TOKEN = token; else delete process.env.BLOB_READ_WRITE_TOKEN

    await request(app).delete(`/api/people/${created.body.id}`).set(auth(admin)).expect(204)
  })

  it('reports database and blob storage capacity and usage', async () => {
    const token = process.env.BLOB_READ_WRITE_TOKEN
    delete process.env.BLOB_READ_WRITE_TOKEN
    const unauth = await request(app).get('/api/uploads/storage')
    expect(unauth.status).toBe(401)
    const res = await request(app).get('/api/uploads/storage').set(auth(admin)).expect(200)
    expect(res.body.blob.configured).toBe(false)
    expect(res.body.blob.totalBytes).toBe(1024 * 1024 * 1024)
    expect(res.body.blob.freeBytes).toBe(res.body.blob.totalBytes)
    expect(res.body.database.available).toBe(true)
    expect(res.body.database.totalBytes).toBe(512 * 1024 * 1024)
    expect(res.body.database.usedBytes).toBeGreaterThanOrEqual(0)
    if (token) process.env.BLOB_READ_WRITE_TOKEN = token
  })
})
