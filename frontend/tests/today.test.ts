import assert from 'node:assert/strict'
import test from 'node:test'
import { todayISO } from '../src/lib/today.ts'

test('today follows the local clock, even just after midnight', () => {
  assert.equal(todayISO(new Date(2026, 0, 5, 0, 30)), '2026-01-05')
  assert.equal(todayISO(new Date(2026, 11, 31, 23, 59)), '2026-12-31')
})
