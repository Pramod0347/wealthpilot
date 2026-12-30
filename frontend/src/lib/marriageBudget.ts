import type { MarriageBudgetItem, MarriageCustomCategory, MarriagePlan } from './api'

export type CategoryGroup = MarriageCustomCategory['group']
export type BudgetCategory = { key: string; label: string; color: string; group: CategoryGroup; hint: string; own: boolean }
export type CategoryRow = BudgetCategory & { items: MarriageBudgetItem[]; planned: number; paid: number }

export const CATEGORY_GROUPS: Array<{ key: CategoryGroup; label: string }> = [
  { key: 'event', label: 'Wedding event' },
  { key: 'after', label: 'Things to buy & after' },
]

const builtIn = (key: string, label: string, color: string, group: CategoryGroup, hint: string): BudgetCategory =>
  ({ key, label, color, group, hint, own: false })

export const BUILT_IN_CATEGORIES: BudgetCategory[] = [
  builtIn('venue', 'Venue & hall', '#0d9488', 'event', 'Hall rent, Advance'),
  builtIn('catering', 'Food & catering', '#0284c7', 'event', 'Lunch, Dinner, Sweets'),
  builtIn('decor', 'Decorations', '#10b981', 'event', 'Stage, Flowers, Lighting'),
  builtIn('travel_stay', 'Guest stay', '#06b6d4', 'event', "Hotel rooms, Relatives' rooms"),
  builtIn('guest_travel', 'Guest travel', '#3b82f6', 'event', 'Buses, Cars, Tickets'),
  builtIn('photography', 'Photos & video', '#8b5cf6', 'event', 'Photographer, Album'),
  builtIn('outfits', 'Outfits & makeup', '#ec4899', 'event', 'Sarees, Suit, Makeup'),
  builtIn('entertainment', 'Music & entertainment', '#6366f1', 'event', 'DJ, Band'),
  builtIn('rituals', 'Rituals & priest', '#84cc16', 'event', 'Priest, Pooja items'),
  builtIn('gifts_favors', 'Invites & gifts', '#f97316', 'event', 'Cards, Return gifts'),
  builtIn('gold_jewelry', 'Gold & jewellery', '#f59e0b', 'after', 'Necklace, Rings'),
  builtIn('car', 'Car', '#ef4444', 'after', 'Down payment'),
  builtIn('furniture', 'Furniture', '#a16207', 'after', 'Bed, Sofa, Wardrobe'),
  builtIn('honeymoon', 'Honeymoon', '#a855f7', 'after', 'Flights, Hotel'),
  builtIn('other', 'Other', '#64748b', 'after', 'Extra buffer'),
]

const OWN_COLORS = ['#14b8a6', '#e11d48', '#7c3aed', '#ca8a04', '#0891b2', '#db2777']

type PlanCategories = Pick<MarriagePlan, 'custom_categories'> | null | undefined

export function allCategories(plan: PlanCategories): BudgetCategory[] {
  const own = (plan?.custom_categories ?? []).map((category, index) => ({
    ...category,
    color: OWN_COLORS[index % OWN_COLORS.length],
    hint: 'What is it for?',
    own: true,
  }))
  return [...BUILT_IN_CATEGORIES, ...own]
}

const amount = (value: string | number) => Number(value) || 0

/** Every category with its items. An item whose category is gone is shown under Other. */
export function categoryRows(plan: Pick<MarriagePlan, 'custom_categories' | 'budget_items'>): CategoryRow[] {
  const rows = allCategories(plan).map((category): CategoryRow => ({ ...category, items: [], planned: 0, paid: 0 }))
  const byKey = new Map(rows.map((row) => [row.key, row]))
  for (const item of plan.budget_items) {
    const row = byKey.get(item.category) ?? byKey.get('other')!
    row.items.push(item)
    row.planned += amount(item.allocated_amount)
    row.paid += amount(item.spent_amount)
  }
  return rows
}

/** A category that holds items is always shown, even if it was hidden while empty. */
export function isHidden(row: CategoryRow, hidden: string[]): boolean {
  return row.items.length === 0 && hidden.includes(row.key)
}

/** The reason a category name can't be used, or null when it is fine. */
export function categoryNameProblem(name: string, plan: PlanCategories, ownKey?: string): string | null {
  const wanted = name.trim().toLowerCase()
  if (!wanted) return 'Enter a category name.'
  if (allCategories(plan).some((category) => category.key !== ownKey && category.label.toLowerCase() === wanted)) {
    return 'You already have a category with this name.'
  }
  return null
}

export function newCategoryKey(plan: PlanCategories): string {
  const used = new Set((plan?.custom_categories ?? []).map((category) => category.key))
  let key = ''
  do key = `custom_${Math.random().toString(36).slice(2, 10) || 'a'}`
  while (used.has(key))
  return key
}
