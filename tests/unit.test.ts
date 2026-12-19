import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { buildRowSchema, DEFAULT_FIELDS, mapHeaders } from '../shared/fields.js'
import { fmtBytes } from '../shared/format.js'
import { normaliseCondition, parseLegacyDate, parseLegacyWorkbook } from '../server/scripts/legacy.js'

const fields = DEFAULT_FIELDS.map((f, order) => ({ ...f, order }))
const schema = buildRowSchema(fields)
const good = { block: 'Torii', floor: '1st', area: 'Cabin 1', category: 'Chairs', item: 'Red chair', quantity: '3', condition: 'good' }

describe('buildRowSchema', () => {
  it('accepts a good row and normalises values', () => {
    const r = schema.parse(good)
    expect(r.quantity).toBe(3)
    expect(r.condition).toBe('Good') // case-insensitive match to the configured option
  })
  it('rejects a missing required field', () => {
    const r = schema.safeParse({ ...good, item: '  ' })
    expect(r.success).toBe(false)
    expect(r.error!.issues[0].path).toEqual(['item'])
  })
  it('rejects a bad number and an unknown option', () => {
    const r = schema.safeParse({ ...good, quantity: 'abc', condition: 'Shiny' })
    expect(r.error!.issues.map((i) => i.path[0]).sort()).toEqual(['condition', 'quantity'])
  })
  it('rejects negative and fractional quantities', () => {
    expect(schema.safeParse({ ...good, quantity: -1 }).success).toBe(false)
    expect(schema.safeParse({ ...good, quantity: 1.5 }).success).toBe(false)
  })
  it('reads Excel serial dates', () => {
    expect((schema.parse({ ...good, issuedAt: 46323 }).issuedAt as Date).toISOString().slice(0, 10)).toBe('2026-10-28')
  })
  it('maps headers by label or key, ignoring case and spaces', () => {
    expect(mapHeaders(['BLOCK', 'issued to', 'Issued Date', 'nope'], fields)).toEqual(['block', 'assignee', 'issuedAt', null])
  })
})

describe('legacy workbook', () => {
  it('parses every row and reconciles with the workbook grand total', () => {
    const { rows, sum, grandTotal, unknownSections } = parseLegacyWorkbook(readFileSync('seed/legacy.xlsx'))
    expect(unknownSections).toEqual([])
    expect(grandTotal).toBe(1389)
    expect(sum).toBe(grandTotal)
    expect(rows.filter((r) => r.areaKind === 'STAFF').reduce((a, r) => a + r.quantity, 0)).toBe(20)
    expect(rows.every((r) => r.item && r.category && r.quantity >= 0)).toBe(true)
  })
  it('normalises free-text conditions and typo dates', () => {
    expect(normaliseCondition('Damage')).toEqual({ condition: 'Damaged', remarks: '' })
    expect(normaliseCondition('The laptop was damaged near the touchpad').condition).toBe('Damaged')
    expect(parseLegacyDate('7th Ocober 2026')?.toISOString().slice(0, 10)).toBe('2026-10-07')
  })
})

describe('fmtBytes', () => {
  it('formats byte values cleanly across units', () => {
    expect(fmtBytes(0)).toBe('0 B')
    expect(fmtBytes(512)).toBe('512 B')
    expect(fmtBytes(1536)).toBe('1.5 KB')
    expect(fmtBytes(512 * 1024 * 1024)).toBe('512 MB')
    expect(fmtBytes(1024 * 1024 * 1024)).toBe('1 GB')
    expect(fmtBytes(null)).toBe('—')
  })
})
