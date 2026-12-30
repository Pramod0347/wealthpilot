import assert from 'node:assert/strict'
import test from 'node:test'
import { allCategories, categoryNameProblem, categoryRows, isHidden, newCategoryKey } from '../src/lib/marriageBudget.ts'

const item = (category: string, allocated: string, spent = '0') =>
  ({ id: Math.random(), category, title: 'x', allocated_amount: allocated, spent_amount: spent }) as any
const plan = {
  custom_categories: [{ key: 'custom_a1', label: 'Mehendi', group: 'event' as const }],
  budget_items: [item('decor', '100000.00', '5000'), item('decor', '50000'), item('custom_a1', '20000'), item('gone', '7')],
}
const row = (key: string) => categoryRows(plan).find((r) => r.key === key)!

test('every category is listed and adds up its items', () => {
  assert.equal(categoryRows(plan).length, allCategories(plan).length)
  assert.deepEqual([row('decor').planned, row('decor').paid, row('decor').items.length], [150000, 5000, 2])
  assert.equal(row('custom_a1').planned, 20000)
  assert.equal(row('travel_stay').items.length, 0)
})

test('an item with an unknown category is still shown, under Other', () => {
  assert.equal(row('other').planned, 7)
})

test('only empty categories can be hidden', () => {
  assert.equal(isHidden(row('decor'), ['decor', 'car']), false)
  assert.equal(isHidden(row('car'), ['decor', 'car']), true)
})

test('category names must be new and not blank', () => {
  assert.ok(categoryNameProblem('  ', plan))
  assert.ok(categoryNameProblem('decorations', plan))
  assert.ok(categoryNameProblem('MEHENDI', plan))
  assert.equal(categoryNameProblem('Mehendi', plan, 'custom_a1'), null)
  assert.equal(categoryNameProblem('Haldi', plan), null)
  assert.match(newCategoryKey(plan), /^custom_[a-z0-9]{1,24}$/)
})
