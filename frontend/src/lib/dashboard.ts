import type { FinancialGoal, PortfolioPerformanceData, StockVerdict } from './api'

type Num = string | number | null | undefined
export const num = (value: Num): number => {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

// ── Wealth split ──

const LIQUID = ['banks']
const LOCKED = ['epf', 'deposits']
const INVESTED = ['ind_stocks', 'us_stocks', 'mutual_funds']

export type WealthSplit = { liquid: number; invested: number; locked: number; other: number }

/** Share of total assets that is cash, market-linked, or locked away. */
export function splitWealth(buckets: Array<{ key: string; value: number }>): WealthSplit | null {
  const assets = buckets.filter((bucket) => bucket.key !== 'liabilities' && bucket.value > 0)
  const total = assets.reduce((sum, bucket) => sum + bucket.value, 0)
  if (total <= 0) return null
  const share = (match: (key: string) => boolean) =>
    (assets.filter((bucket) => match(bucket.key)).reduce((sum, bucket) => sum + bucket.value, 0) / total) * 100
  return {
    liquid: share((key) => LIQUID.includes(key)),
    invested: share((key) => INVESTED.includes(key)),
    locked: share((key) => LOCKED.includes(key)),
    other: share((key) => ![...LIQUID, ...INVESTED, ...LOCKED].includes(key)),
  }
}

// ── Emergency buffer ──

export const BUFFER_TARGET_MONTHS = 3
const BUFFER_URGENT_MONTHS = 2

export type BufferCheck = { months: number; target: number; urgent: boolean }

/** Null when the buffer is healthy or there is no spending to measure against. */
export function checkBuffer(cash: number, averageSpend: number): BufferCheck | null {
  if (averageSpend <= 0) return null
  const months = Math.max(0, cash) / averageSpend
  if (months >= BUFFER_TARGET_MONTHS) return null
  return { months, target: averageSpend * BUFFER_TARGET_MONTHS, urgent: months < BUFFER_URGENT_MONTHS }
}

// ── Goals ──

export type GoalStatusKey = 'completed' | 'on_track' | 'watch' | 'behind' | 'no_date'

export function goalStatus(goal: Pick<FinancialGoal, 'progress_status' | 'target_date'>): GoalStatusKey {
  if (goal.progress_status === 'completed') return 'completed'
  if (!goal.target_date) return 'no_date'
  return goal.progress_status === 'unknown' ? 'watch' : goal.progress_status
}

const GOAL_ORDER: Record<GoalStatusKey, number> = { behind: 0, watch: 1, on_track: 2, no_date: 3, completed: 4 }

/** Goals still in play, the ones needing attention first. */
export function rankGoals(goals: FinancialGoal[]): FinancialGoal[] {
  return goals
    .filter((goal) => goal.status === 'active' || goal.status === 'paused')
    .sort((a, b) =>
      GOAL_ORDER[goalStatus(a)] - GOAL_ORDER[goalStatus(b)] ||
      num(b.required_monthly_saving) - num(a.required_monthly_saving))
}

export type RealityCheck = { saved: number; needed: number; coverPct: number; gap: number }

/** Null when no dated goal needs a monthly amount. */
export function checkGoalPace(saved: number, needed: number): RealityCheck | null {
  if (needed <= 0) return null
  return {
    saved,
    needed,
    coverPct: Math.min(100, Math.max(0, (saved / needed) * 100)),
    gap: Math.max(0, needed - saved),
  }
}

export function coverPhrase(coverPct: number): string {
  if (coverPct >= 100) return 'all'
  if (coverPct >= 90) return 'almost all'
  if (coverPct >= 70) return 'about three quarters'
  if (coverPct >= 58) return 'about two thirds'
  if (coverPct >= 42) return 'about half'
  if (coverPct >= 29) return 'about a third'
  if (coverPct >= 18) return 'about a quarter'
  if (coverPct > 0) return 'only a small part'
  return 'none'
}

// ── Spending ──

export type SpendShift = { category: string; changePct: number; shareOfSpend: number }

/** The category furthest above its own average this month, ignoring tiny ones. */
export function biggestSpendRise(
  current: Array<{ category: string; average_amount: Num }>,
  average: Array<{ category: string; average_amount: Num }>,
): SpendShift | null {
  const total = current.reduce((sum, item) => sum + num(item.average_amount), 0)
  if (total <= 0) return null
  const averages = new Map(average.map((item) => [item.category, num(item.average_amount)]))
  let best: (SpendShift & { rise: number }) | null = null
  for (const item of current) {
    const amount = num(item.average_amount)
    const usual = averages.get(item.category) ?? 0
    const shareOfSpend = (amount / total) * 100
    if (usual <= 0 || shareOfSpend < 5) continue
    const rise = amount - usual
    const changePct = (rise / usual) * 100
    if (changePct >= 5 && (!best || rise > best.rise)) best = { category: item.category, changePct, shareOfSpend, rise }
  }
  return best && { category: best.category, changePct: best.changePct, shareOfSpend: best.shareOfSpend }
}

// ── Portfolio chart ──

export type PortfolioPoint = { x: number; actual: number | null; estimate: number | null }

const dayStart = (date: string) => new Date(`${date.slice(0, 10)}T00:00:00`).getTime()

export function portfolioPoints(data: PortfolioPerformanceData | null | undefined): PortfolioPoint[] {
  if (!data) return []
  const actual: PortfolioPoint[] = data.snapshots
    .map((snapshot) => ({ x: dayStart(snapshot.date), actual: num(snapshot.total_value), estimate: null }))
    .sort((a, b) => a.x - b.x)
  const last = actual.at(-1)
  if (!last || !data.prediction.available) return actual
  const estimate = data.prediction.points
    .map((point) => ({ x: dayStart(point.date), actual: null, estimate: num(point.estimated_value) }))
    .filter((point) => point.x > last.x)
    .sort((a, b) => a.x - b.x)
  // The dashed line starts where the real one stops.
  if (estimate.length > 0) last.estimate = last.actual
  return [...actual, ...estimate]
}

/** Up to `count` evenly spread dates, always including both ends. */
export function spreadTicks(points: PortfolioPoint[], count = 4): number[] {
  if (points.length === 0) return []
  const start = points[0].x
  const end = points[points.length - 1].x
  if (start === end) return [start]
  return Array.from({ length: count }, (_, i) => Math.round(start + ((end - start) * i) / (count - 1)))
}

export function daysBetween(points: PortfolioPoint[]): number {
  const lastActual = points.filter((point) => point.actual !== null).at(-1)
  const end = points.at(-1)
  if (!lastActual || !end) return 0
  return Math.round((end.x - lastActual.x) / 86_400_000)
}

// ── Stocks in the red ──

export type RedStock = {
  symbol: string
  name: string
  returnPct: number
  weightPct: number | null
  verdict: StockVerdict | null
  reason: string | null
  signals: string[]
}

/** Real numbers from WealthPilot's own data; the AI only picks which ones matter. */
export function formatSignal(key: string, value: number | string | null | undefined): string | null {
  if (typeof value !== 'number') return null
  const signed = `${value > 0 ? '+' : ''}${value}%`
  switch (key) {
    case 'pe_trailing': return `P/E ${value}`
    case 'pe_forward': return `Fwd P/E ${value}`
    case 'roe': return `ROE ${value}%`
    case 'revenue_growth_yoy': return `Revenue ${signed} YoY`
    case 'earnings_growth_yoy': return `Earnings ${signed} YoY`
    case 'profit_margin': return `Margin ${value}%`
    case 'debt_to_equity': return `D/E ${value}×`
    case 'price_vs_sma200_pct': return `${signed} vs 200-day avg`
    case 'rsi_14': return `RSI ${value}`
    case 'from_52w_high_pct': return `${value}% from 52W high`
    default: return null
  }
}

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  if (names.length < 2) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** Newest of a set of timestamps, or null. */
export function latestTimestamp(values: Array<string | null | undefined>): Date | null {
  const times = values.map((value) => (value ? new Date(value).getTime() : NaN)).filter((time) => !Number.isNaN(time))
  return times.length > 0 ? new Date(Math.max(...times)) : null
}
