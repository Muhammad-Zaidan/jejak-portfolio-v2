import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allRows } from '../src/lib/rows.ts'

// a stand-in for a database query over `n` rows that hands out at most 1000 per request
const table = (n, fail) => () => ({
  range: async (from, to) => (fail && from >= 1000 ? { data: null, error: { message: 'boom' } } : { data: Array.from({ length: Math.max(0, Math.min(n, to + 1, from + 1000) - from) }, (_, i) => from + i), error: null }),
})

test('allRows reads past the 1000-row cap, without gaps or repeats', async () => {
  for (const n of [0, 5, 1000, 1001, 2500]) {
    const { data } = await allRows(table(n))
    assert.equal(data.length, n)
    assert.deepEqual(data, Array.from({ length: n }, (_, i) => i))
  }
})

test('allRows reports an error from any page instead of returning part of the rows', async () => {
  const r = await allRows(table(2500, true))
  assert.equal(r.data, null)
  assert.equal(r.error.message, 'boom')
})
