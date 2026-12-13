import test from 'node:test'
import assert from 'node:assert/strict'
import { manilaBusinessDayBounds } from '../src/utils/business-date.js'

test('Manila business date uses an inclusive UTC+8 start and exclusive next-day end', () => {
  const { start, end } = manilaBusinessDayBounds('2026-12-13')
  assert.equal(start.toISOString(), '2026-12-12T16:00:00.000Z')
  assert.equal(end.toISOString(), '2026-12-13T16:00:00.000Z')
})

test('adjacent Manila business days have no gap or overlap', () => {
  const first = manilaBusinessDayBounds('2026-12-13')
  const next = manilaBusinessDayBounds('2026-12-14')
  assert.equal(first.end.toISOString(), next.start.toISOString())
})

test('rejects invalid business dates', () => {
  assert.throws(() => manilaBusinessDayBounds('2026-02-30'), /valid calendar date/)
  assert.throws(() => manilaBusinessDayBounds('2026-2-03'), /YYYY-MM-DD/)
})
