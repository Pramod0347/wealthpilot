/**
 * Next-month spend planner: the maths behind the Planner tab.
 *
 * Kept free of React and of runtime imports so it can be tested directly with
 * `node --test`. Nothing here talks to the backend: the plan lives only in the
 * browser, one saved copy per month.
 */

export type PlannerEntry = {
  month: string
  entry_type: 'income' | 'expense'
  category: string
  amount: string | number
}

export type PlannerBill = {
  id: number
  credit_card_id: number
  due_date: string | null
  bill_amount: string | number
  paid_amount: string | number | null
  status: string
}

export type PlannerGoal = {
  id: number
  name: string
  status: string
  is_emi: boolean
  emi_monthly_amount: string | number | null
}

export type CategoryAverage = { category: string; average: number }

export type CategoryPlan = { enabled: boolean; amount: number }

export type ExtraCategory = { id: string; name: string; amount: number }

export type SpendPlan = {
  version: 1
  month: string
  /** Salary expected that month; starts at the salary average. */
  salary: number
  categories: Record<string, CategoryPlan>
  extraCategories: ExtraCategory[]
}

/** Big money coming in or going out. It belongs to no month. */
export type UpcomingSpend = {
  id: string
  name: string
  amount: number
  kind: 'income' | 'spend'
  done: boolean
}

export type Upcoming = {
  version: 1
  items: UpcomingSpend[]
  /** Card bills and EMIs are only added after the user asks for them. */
  billsDecision: 'unanswered' | 'shown' | 'dismissed'
}

export type PlanDefaults = {
  month: string
  averages: CategoryAverage[]
  salary: number
}

export type PlanSummary = { total: number; left: number }

export const AVERAGE_MONTHS = 6
export const UPCOMING_SLIDER_MAX = 100_000
export const UPCOMING_SLIDER_STEP = 500
export const CATEGORY_STEP = 100
export const UPCOMING_STORAGE_KEY = 'wealthpilot.upcomingSpends.v1'
export const PLAN_KEY_PREFIX = 'wealthpilot.spendPlan.v1.'

/** A non-negative finite number; anything else (text, negative, NaN) counts as 0. */
export function toAmount(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) && parsed > 0 && value !== '' && value !== null ? parsed : 0
}

export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const index = year * 12 + (monthNumber - 1) + delta
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

function monthOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** The month being planned: the one after today. */
export function planMonthFor(today: Date): string {
  return shiftMonth(monthOf(today), 1)
}

/**
 * The complete months the averages are taken over, oldest first: the months before
 * today's, since the current month is still in progress. The same window is used
 * whichever month is being planned.
 */
export function averageWindowFor(today: Date, count = AVERAGE_MONTHS): string[] {
  const current = monthOf(today)
  return Array.from({ length: count }, (_, i) => shiftMonth(current, i - count))
}

/** Last day of the month as YYYY-MM-DD. */
export function monthEnd(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const lastDay = new Date(year, monthNumber, 0).getDate()
  return `${month}-${String(lastDay).padStart(2, '0')}`
}

function monthlyAverage(entries: PlannerEntry[], window: string[], match: (entry: PlannerEntry) => boolean) {
  const months = new Set(window)
  const total = entries
    .filter((entry) => months.has(entry.month) && match(entry))
    .reduce((sum, entry) => sum + toAmount(entry.amount), 0)
  // Months with nothing recorded count as zero, so a one-off doesn't look monthly.
  return Math.round(total / window.length)
}

/** Every expense category ever used, with its average over the window (0 if unused there). */
export function categoryAverages(entries: PlannerEntry[], window: string[]): CategoryAverage[] {
  const categories = [...new Set(entries.filter((e) => e.entry_type === 'expense').map((e) => e.category.trim()))]
  return categories
    .filter(Boolean)
    .map((category) => ({
      category,
      average: monthlyAverage(entries, window, (e) => e.entry_type === 'expense' && e.category.trim() === category),
    }))
    .sort((a, b) => b.average - a.average || a.category.localeCompare(b.category))
}

/** Salary only: big one-off income goes in the upcoming list. */
export function salaryAverage(entries: PlannerEntry[], window: string[]): number {
  return monthlyAverage(entries, window, (e) => e.entry_type === 'income' && e.category.trim().toLowerCase() === 'salary')
}

/**
 * Unpaid card bills due from `fromMonth` onwards, and one entry per active EMI.
 */
export function suggestedUpcoming(
  bills: readonly PlannerBill[],
  goals: readonly PlannerGoal[],
  fromMonth: string,
  cardNames: Record<number, string> = {},
): UpcomingSpend[] {
  const billItems = bills
    .filter((bill) => bill.status !== 'paid' && bill.status !== 'waived' && (bill.due_date ?? '').slice(0, 7) >= fromMonth)
    .map((bill) => ({
      id: `bill-${bill.id}`,
      name: `${cardNames[bill.credit_card_id] ?? 'Credit card'} bill`,
      amount: Math.max(toAmount(bill.bill_amount) - toAmount(bill.paid_amount), 0),
      kind: 'spend' as const,
      done: false,
    }))
    .filter((item) => item.amount > 0)
  const emiItems = goals
    .filter((goal) => goal.is_emi && goal.status === 'active' && toAmount(goal.emi_monthly_amount) > 0)
    .map((goal) => ({
      id: `emi-${goal.id}`,
      name: goal.name,
      amount: toAmount(goal.emi_monthly_amount),
      kind: 'spend' as const,
      done: false,
    }))
  return [...billItems, ...emiItems]
}

export function storageKey(month: string): string {
  return `${PLAN_KEY_PREFIX}${month}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const records = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : [])

const readDecision = (value: unknown): Upcoming['billsDecision'] =>
  value === 'shown' || value === 'dismissed' ? value : 'unanswered'

/**
 * The plan to show: the saved copy for this month where it is usable, otherwise the
 * defaults (every category on at its average, salary at its average).
 */
export function buildPlan(saved: unknown, defaults: PlanDefaults): SpendPlan {
  const usable = isRecord(saved) && saved.version === 1 && saved.month === defaults.month
  const stored = usable ? saved : {}
  const storedCategories = isRecord(stored.categories) ? stored.categories : {}

  const categories: Record<string, CategoryPlan> = {}
  for (const { category, average } of defaults.averages) {
    const kept = storedCategories[category]
    categories[category] = isRecord(kept)
      ? { enabled: kept.enabled !== false, amount: toAmount(kept.amount) }
      : { enabled: true, amount: average }
  }

  const extraCategories = records(stored.extraCategories)
    .filter((item) => typeof item.id === 'string' && typeof item.name === 'string')
    .map((item) => ({ id: item.id as string, name: item.name as string, amount: toAmount(item.amount) }))

  return {
    version: 1,
    month: defaults.month,
    salary: 'salary' in stored ? toAmount(stored.salary) : defaults.salary,
    categories,
    extraCategories,
  }
}

/**
 * The upcoming list. Before it has ever been saved, it is filled from the big items
 * that the first version of the planner kept inside each month's plan.
 */
export function buildUpcoming(saved: unknown, legacyPlans: unknown[]): Upcoming {
  if (isRecord(saved) && saved.version === 1) {
    const items = records(saved.items)
      .filter((item) => typeof item.id === 'string' && typeof item.name === 'string')
      .map((item) => ({
        id: item.id as string,
        name: item.name as string,
        amount: toAmount(item.amount),
        kind: item.kind === 'income' ? ('income' as const) : ('spend' as const),
        done: item.done === true,
      }))
    return { version: 1, items, billsDecision: readDecision(saved.billsDecision) }
  }

  const items = new Map<string, UpcomingSpend>()
  let billsDecision: Upcoming['billsDecision'] = 'unanswered'
  for (const plan of legacyPlans.filter(isRecord)) {
    if (billsDecision !== 'shown') billsDecision = readDecision(plan.billsDecision)
    for (const item of records(plan.bigItems)) {
      if (typeof item.id !== 'string' || typeof item.name !== 'string') continue
      items.set(item.id, {
        id: item.id,
        name: item.name,
        amount: toAmount(item.amount),
        kind: item.kind === 'income' ? 'income' : 'spend',
        done: false,
      })
    }
  }
  return { version: 1, items: [...items.values()], billsDecision }
}

/** What is still to come: big income, big spends, and what that leaves. */
export function upcomingTotals(items: UpcomingSpend[]): { income: number; spends: number; left: number } {
  const sum = (kind: UpcomingSpend['kind']) =>
    items.filter((item) => !item.done && item.kind === kind).reduce((total, item) => total + toAmount(item.amount), 0)
  const income = sum('income')
  const spends = sum('spend')
  return { income, spends, left: income - spends }
}

/** The month's reference list: ticked categories with an amount, largest first. */
export function predictedSpends(plan: SpendPlan): { name: string; amount: number }[] {
  return [
    ...Object.entries(plan.categories)
      .filter(([, item]) => item.enabled)
      .map(([name, item]) => ({ name, amount: toAmount(item.amount) })),
    ...plan.extraCategories.map((extra) => ({ name: extra.name || 'Other', amount: toAmount(extra.amount) })),
  ]
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
}

export function summarize(plan: SpendPlan): PlanSummary {
  const total = predictedSpends(plan).reduce((sum, item) => sum + item.amount, 0)
  return { total, left: toAmount(plan.salary) - total }
}
