import assert from 'node:assert/strict'
import test from 'node:test'
import {
  biggestSpendRise, checkBuffer, checkGoalPace, coverPhrase, daysBetween, formatSignal, goalStatus, joinNames,
  latestTimestamp, portfolioPoints, rankGoals, splitWealth, spreadTicks,
} from '../src/lib/dashboard.ts'

test('wealth split adds up to 100 and ignores liabilities', () => {
  const split = splitWealth([
    { key: 'banks', value: 10 }, { key: 'ind_stocks', value: 40 }, { key: 'mutual_funds', value: 20 },
    { key: 'epf', value: 20 }, { key: 'other', value: 10 }, { key: 'liabilities', value: 500 },
  ])
  assert.deepEqual(split, { liquid: 10, invested: 60, locked: 20, other: 10 })
  assert.equal(splitWealth([]), null)
})

test('buffer is flagged under three months, urgent under two', () => {
  const low = checkBuffer(49_499, 37_303)
  assert.equal(low?.months.toFixed(1), '1.3')
  assert.equal(low?.target, 111_909)
  assert.equal(low?.urgent, true)
  assert.equal(checkBuffer(25, 10)?.urgent, false)
  assert.equal(checkBuffer(30, 10), null)
  assert.equal(checkBuffer(30, 0), null)
})

test('goal pace shows the monthly gap', () => {
  const pace = checkGoalPace(62_618, 129_000)
  assert.equal(pace?.gap, 66_382)
  assert.equal(coverPhrase(pace!.coverPct), 'about half')
  assert.equal(checkGoalPace(200, 100)?.gap, 0)
  assert.equal(checkGoalPace(-50, 100)?.coverPct, 0)
  assert.equal(checkGoalPace(100, 0), null)
})

test('goals: undated ones say so, behind come first, achieved are left out', () => {
  const goal = (name: string, progress_status: string, target_date: string | null, status = 'active') =>
    ({ name, progress_status, target_date, status, required_monthly_saving: null }) as never
  assert.equal(goalStatus(goal('a', 'unknown', null)), 'no_date')
  assert.equal(goalStatus(goal('a', 'completed', null)), 'completed')
  const ranked = rankGoals([
    goal('bike', 'completed', '2027-04-02'), goal('sofa', 'unknown', null),
    goal('car', 'behind', '2028-02-17'), goal('old', 'completed', null, 'achieved'),
  ])
  assert.deepEqual(ranked.map((g) => g.name), ['car', 'sofa', 'bike'])
})

test('spend note picks the biggest real rise and skips tiny or new categories', () => {
  const average = [{ category: 'Rent', average_amount: 100 }, { category: 'Home', average_amount: '40' }, { category: 'Tea', average_amount: 1 }]
  const current = [
    { category: 'Rent', average_amount: 100 }, { category: 'Home', average_amount: 60 },
    { category: 'Tea', average_amount: 4 }, { category: 'New', average_amount: 36 },
  ]
  assert.deepEqual(biggestSpendRise(current, average), { category: 'Home', changePct: 50, shareOfSpend: 30 })
  assert.equal(biggestSpendRise([], average), null)
  assert.equal(biggestSpendRise([{ category: 'Rent', average_amount: 90 }], average), null)
})

test('the estimate starts at the last real value', () => {
  const data = {
    snapshots: [{ date: '2026-12-30', total_value: '110' }, { date: '2026-12-20', total_value: '100' }],
    prediction: { available: true, points: [{ date: '2026-12-30', estimated_value: '1' }, { date: '2027-01-09', estimated_value: '120' }] },
  } as never
  const points = portfolioPoints(data)
  assert.deepEqual(points.map((p) => [p.actual, p.estimate]), [[100, null], [110, 110], [null, 120]])
  assert.equal(daysBetween(points), 10)
  const ticks = spreadTicks(points)
  assert.equal(ticks.length, 4)
  assert.equal(ticks[0], points[0].x)
  assert.equal(ticks[3], points[2].x)
  assert.deepEqual(portfolioPoints(null), [])
  assert.deepEqual(spreadTicks([]), [])
})

test('small text helpers', () => {
  assert.equal(joinNames(['A']), 'A')
  assert.equal(joinNames(['A', 'B', 'C']), 'A, B and C')
  assert.equal(formatSignal('price_vs_sma200_pct', -21.4), '-21.4% vs 200-day avg')
  assert.equal(formatSignal('roe', null), null)
  assert.equal(latestTimestamp([null, 'nope']), null)
  assert.equal(latestTimestamp(['2026-12-01T00:00:00Z', '2026-12-30T00:00:00Z'])?.toISOString(), '2026-12-30T00:00:00.000Z')
})
