// Usage: pnpm db:seed [--force]   (--force wipes stock, items, categories, locations, imports and share links first)
import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { prisma } from '../prisma.js'
import { bootstrap } from '../bootstrap.js'
import { addToLine, resolveItem } from '../modules/stock.js'
import { parseLegacyWorkbook } from './legacy.js'

const file = new URL('../../seed/legacy.xlsx', import.meta.url)
const force = process.argv.includes('--force')

await bootstrap()
if ((await prisma.stock.count()) && !force) {
  console.log('Stock already present. Re-run with --force to wipe and re-seed.')
  process.exit(0)
}
if (force) {
  for (const m of ['shareLink', 'importRow', 'importJob', 'stockTxn', 'stock', 'item', 'category', 'area', 'floor', 'block'] as const)
    await (prisma[m] as unknown as { deleteMany: () => Promise<unknown> }).deleteMany()
}

const { rows, sum, grandTotal, unknownSections } = parseLegacyWorkbook(readFileSync(file))
// Undated rows are the opening balance: date them to the first day of the earliest month the workbook mentions.
const dated = rows.flatMap((r) => (r.issuedAt ? [r.issuedAt.getTime()] : []))
const opening = dated.length ? new Date(new Date(Math.min(...dated)).setUTCDate(1)) : new Date()
if (unknownSections.length) console.warn('Skipped unknown sections:', unknownSections)

const ids = new Map<string, string>()
const memo = async (k: string, make: () => Promise<{ id: string }>) => ids.get(k) ?? (ids.set(k, (await make()).id), ids.get(k)!)
let order = 0
for (const r of rows) {
  const blockId = await memo(`b:${r.block}`, () => prisma.block.create({ data: { name: r.block, order: order++ } }))
  const floorId = await memo(`f:${blockId}:${r.floor}`, () => prisma.floor.create({ data: { name: r.floor, blockId, order: order++ } }))
  const areaId = await memo(`a:${floorId}:${r.area}`, () => prisma.area.create({ data: { name: r.area, floorId, kind: r.areaKind, order: order++ } }))
  const categoryId = await memo(`c:${r.category.toLowerCase()}`, () => prisma.category.create({ data: { name: r.category } }))
  await prisma.$transaction(async (tx) => {
    const item = await resolveItem(tx, categoryId, r.item, r.specification)
    await addToLine(tx, { ...r, itemId: item.id, categoryId, areaId }, r.issuedAt ? 'Issued (legacy workbook)' : 'Opening balance (legacy workbook)', undefined, r.issuedAt ?? opening)
  })
}

const db = (await prisma.stock.aggregate({ _sum: { quantity: true } }))._sum.quantity
console.log(`Seeded ${rows.length} rows · ${sum} units (workbook grand total: ${grandTotal}, database: ${db})`)
if (grandTotal !== null && grandTotal !== sum) console.warn(`⚠ Row sum ${sum} ≠ workbook GRAND TOTAL ${grandTotal}. Check the source sheet.`)
await prisma.$disconnect()
