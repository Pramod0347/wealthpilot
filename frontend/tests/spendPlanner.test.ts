import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  averageWindowFor,
  monthEnd,
  buildUpcoming,
  predictedSpends,
  suggestedUpcoming,
  upcomingTotals,
  buildPlan,
  categoryAverages,
  planMonthFor,
  salaryAverage,
  storageKey,
  summarize,
  toAmount,
  type PlanDefaults,
} from '../src/lib/spendPlanner.ts'

const entry = (month: string, entry_type: 'income' | 'expense', category: string, amount: number) => ({
  month, entry_type, category, amount,
})

// Planning on 22 Dec 2026: December is still in progress, so the window is Jun–Nov.
const TODAY = new Date(2026, 11, 22)
const WINDOW = averageWindowFor(TODAY)
const ENTRIES = [
  // Six complete months: Food every month, Whey Protein once, Salary steady.
  ...WINDOW.map((month) => entry(month, 'expense', 'Food', 6000)),
  ...WINDOW.map((month) => entry(month, 'income', 'Salary', 50000)),
  entry('2026-09', 'expense', 'Whey Protein', 3000),
  entry('2026-10', 'income', 'Freelance', 20000),
  // Outside the window: ignored for the average, but the category still exists.
  entry('2026-04', 'expense', 'Bike', 9000),
  entry('2026-12', 'expense', 'Food', 99999), // in progress: ignored
]

const defaults = (): PlanDefaults => ({
  month: '2027-01',
  averages: categoryAverages(ENTRIES, WINDOW),
  salary: salaryAverage(ENTRIES, WINDOW),
})

test('plans the month after today, rolling over the year', () => {
  assert.equal(planMonthFor(new Date(2026, 11, 22)), '2027-01')
  assert.equal(planMonthFor(new Date(2026, 5, 30)), '2026-07')
})

test('averages over the 6 complete months before today, whichever month is planned', () => {
  assert.deepEqual(WINDOW, ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'])
  assert.deepEqual(averageWindowFor(new Date(2027, 0, 3)), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
})

test('month end handles short months and leap years', () => {
  assert.equal(monthEnd('2027-02'), '2027-02-28')
  assert.equal(monthEnd('2028-02'), '2028-02-29')
  assert.equal(monthEnd('2027-01'), '2027-01-31')
  assert.equal(monthEnd('2026-12'), '2026-12-31')
})

test('months without a spend count as zero, and every known category is listed', () => {
  const averages = Object.fromEntries(categoryAverages(ENTRIES, WINDOW).map((a) => [a.category, a.average]))
  assert.equal(averages.Food, 6000)
  assert.equal(averages['Whey Protein'], 500)
  assert.equal(averages.Bike, 0)
})

test('income starts from salary only, not freelance', () => {
  assert.equal(salaryAverage(ENTRIES, WINDOW), 50000)
})

test('a fresh plan switches every category on at its average', () => {
  const plan = buildPlan(null, defaults())
  assert.deepEqual(plan.categories.Food, { enabled: true, amount: 6000 })
  assert.equal(plan.categories['Whey Protein'].enabled, true)
})

test('saved edits win, and a category first seen later starts on at its average', () => {
  const saved = { version: 1, month: '2027-01', categories: { Food: { enabled: false, amount: 4000 } } }
  const plan = buildPlan(JSON.parse(JSON.stringify(saved)), defaults())
  assert.deepEqual(plan.categories.Food, { enabled: false, amount: 4000 })
  assert.deepEqual(plan.categories['Whey Protein'], { enabled: true, amount: 500 })
})

test('corrupt or other-month storage falls back to defaults', () => {
  for (const saved of ['not json', 42, { version: 1, month: '2026-12' }, { categories: 'x' }]) {
    assert.deepEqual(buildPlan(saved, defaults()), buildPlan(null, defaults()))
  }
})

test('amounts that are not numbers or are negative count as zero', () => {
  for (const value of ['abc', '', -5, null, undefined, Number.NaN]) assert.equal(toAmount(value), 0)
  assert.equal(toAmount('1250.5'), 1250.5)
})

test('predicted spends list only ticked categories with an amount, largest first', () => {
  const plan = buildPlan(null, defaults())
  plan.categories['Whey Protein'].enabled = false
  plan.extraCategories.push({ id: 'x', name: 'Gift', amount: 9000 }, { id: 'y', name: 'Empty', amount: 0 })
  assert.deepEqual(predictedSpends(plan), [{ name: 'Gift', amount: 9000 }, { name: 'Food', amount: 6000 }])
})

test('left is salary minus the month\'s category spends only', () => {
  const plan = buildPlan(null, defaults())
  assert.deepEqual(summarize(plan), { total: 6500, left: 43500 })
})

const item = (id: string, kind: 'income' | 'spend', amount: number, done = false) => ({ id, name: id, amount, kind, done })

test('upcoming: big income minus big spends, leaving out done items', () => {
  const items = [item('bonus', 'income', 30000), item('gym', 'spend', 15500), item('paid', 'spend', 999, true)]
  assert.deepEqual(upcomingTotals(items), { income: 30000, spends: 15500, left: 14500 })
  assert.equal(upcomingTotals([item('tv', 'spend', 500)]).left, -500)
})

const LEGACY = [{
  version: 1,
  month: '2027-01',
  billsDecision: 'shown',
  bigItems: [
    { id: 'a', date: '2027-01-05', name: 'Insurance', kind: 'outflow', amount: 12000 },
    { id: 'b', date: '2027-01-15', name: 'Freelance', kind: 'income', amount: 20000 },
    { id: 'c', date: '', name: 'Trip', kind: 'outflow', amount: 500 },
  ],
}]

test('big items saved inside a month move to the upcoming list, income included', () => {
  const upcoming = buildUpcoming(null, LEGACY)
  assert.deepEqual(upcoming.items, [
    { id: 'a', name: 'Insurance', amount: 12000, kind: 'spend', done: false },
    { id: 'b', name: 'Freelance', amount: 20000, kind: 'income', done: false },
    { id: 'c', name: 'Trip', amount: 500, kind: 'spend', done: false },
  ])
  assert.equal(upcoming.billsDecision, 'shown')
})

test('a list saved with months keeps its items as spends, without the month', () => {
  const saved = { version: 1, billsDecision: 'shown', items: [{ id: 'a', name: 'Gym', amount: 15500, month: '2027-01', done: false }] }
  assert.deepEqual(buildUpcoming(saved, []).items, [{ id: 'a', name: 'Gym', amount: 15500, kind: 'spend', done: false }])
})

test('once the upcoming list is saved, old month data is never brought back', () => {
  assert.deepEqual(buildUpcoming({ version: 1, items: [], billsDecision: 'dismissed' }, LEGACY), {
    version: 1, items: [], billsDecision: 'dismissed',
  })
})

test('corrupt upcoming storage and corrupt legacy plans do not break', () => {
  assert.deepEqual(buildUpcoming('junk', [null, 5, { version: 1, month: '2027-01', bigItems: 'x' }]), {
    version: 1, items: [], billsDecision: 'unanswered',
  })
})

test('bills and EMIs: unpaid part of bills due from this month, one entry per active EMI', () => {
  const bills = [
    { id: 1, credit_card_id: 7, due_date: '2027-01-20', bill_amount: '15000', paid_amount: '5000', status: 'partial' },
    { id: 2, credit_card_id: 7, due_date: '2027-01-21', bill_amount: '8000', paid_amount: '8000', status: 'paid' },
    { id: 3, credit_card_id: 7, due_date: '2026-11-02', bill_amount: '9000', paid_amount: null, status: 'generated' },
  ] as const
  const goals = [
    { id: 4, name: 'Phone EMI', status: 'active', is_emi: true, emi_monthly_amount: '2500' },
    { id: 5, name: 'Old EMI', status: 'achieved', is_emi: true, emi_monthly_amount: '1000' },
  ] as const
  const items = suggestedUpcoming(bills, goals, '2026-12', { 7: 'HDFC' })
  assert.deepEqual(items.map((i) => [i.id, i.name, i.amount, i.kind]), [
    ['bill-1', 'HDFC bill', 10000, 'spend'],
    ['emi-4', 'Phone EMI', 2500, 'spend'],
  ])
})

test('each month is stored under its own key', () => {
  assert.equal(storageKey('2027-01'), 'wealthpilot.spendPlan.v1.2027-01')
})
