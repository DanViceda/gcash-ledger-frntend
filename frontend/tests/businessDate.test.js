import test from 'node:test'
import assert from 'node:assert/strict'
import { businessDateChanged, manilaDayRange, millisecondsUntilManilaMidnight, nextManilaMidnight, offsetBusinessDate } from '../src/utils/businessDate.js'

test('Manila business date rolls at 16:00 UTC, independently of host timezone', () => {
  assert.equal(nextManilaMidnight(new Date('2026-12-12T15:59:59.000Z')).toISOString(), '2026-12-12T16:00:00.000Z')
  assert.equal(nextManilaMidnight(new Date('2026-12-12T16:00:00.000Z')).toISOString(), '2026-12-13T16:00:00.000Z')
})

test('midnight timer delay targets just after the Manila business-day boundary', () => {
  assert.equal(millisecondsUntilManilaMidnight(new Date('2026-12-12T15:59:30.000Z')), 31_000)
})

test('daily transaction filter uses the correct half-open Manila interval', () => {
  assert.deepEqual(manilaDayRange('2026-12-13'), {
    from: '2026-12-12T16:00:00.000Z',
    to: '2026-12-13T16:00:00.000Z',
  })
})

test('rolling seven-day dates include today and six prior Manila dates', () => {
  assert.equal(offsetBusinessDate('2026-12-13', -6), '2026-12-07')
  assert.equal(offsetBusinessDate('2026-12-13', 1), '2026-12-14')
})

test('detects business-day changes without treating the same day as a rollover', () => {
  assert.equal(businessDateChanged('2026-12-13', '2026-12-14'), true)
  assert.equal(businessDateChanged('2026-12-13', '2026-12-13'), false)
})
