import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Link2, MapPin, PieChart, Sparkles, Users, WalletCards } from 'lucide-react'
import {
  ApiError,
  createGoalForMarriageBudgetItem,
  createMarriageBudgetItem,
  createMarriagePlan,
  deleteMarriageBudgetItem,
  updateMarriageBudgetItem,
  updateMarriagePlan,
  type MarriageBudgetCategory,
  type MarriageBudgetItem,
  type MarriageBudgetItemPayload,
  type MarriageBudgetStatus,
  type MarriagePlan,
  type MarriagePlanPayload,
  type MarriagePlanStatus,
} from '../lib/api'
import { formatINR } from '../lib/format'
import { useFinancialGoalsQuery, useLiveHoldingPrices, useMarriagePlanQuery } from '../queries/hooks'
import { queryKeys } from '../queries/queryKeys'
import { primaryButtonClass, secondaryButtonClass } from '../styles/buttonStyles'
import { Icon } from './Icon'
import PrivateValue from './ui/PrivateValue'
import FundingSourcesPicker from './marriage/FundingSourcesPicker'

// ─── Design Tokens ────────────────────────────────────────────────────────────
const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500'
const CARD_CONTAINER =
  'rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-7'
const INNER_TILE =
  'rounded-2xl border border-slate-100 bg-slate-50/80 p-4 sm:p-5 transition-colors dark:border-slate-800/60 dark:bg-slate-800/40'
const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 outline-none transition-colors focus:border-teal-500 focus:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:focus:border-teal-400'

type ViewMode = 'cards' | 'table'
type ItemFilter = 'all' | 'planned' | 'in_progress' | 'paid'

const emptyPlanForm: MarriagePlanPayload = {
  name: 'Our Marriage',
  wedding_date: '',
  target_budget: '',
  father_contribution: '',
  funding_sources: [],
  guest_count: null,
  venue_name: '',
  city: '',
  status: 'planning',
  notes: '',
}

const emptyItemForm: MarriageBudgetItemPayload = {
  category: 'venue',
  title: '',
  allocated_amount: '',
  spent_amount: '0',
  status: 'planned',
  linked_goal_id: null,
  notes: '',
}

const statusMeta: Record<MarriagePlanStatus, { label: string; badgeClass: string }> = {
  planning: {
    label: 'Planning',
    badgeClass: 'bg-sky-500/10 text-sky-600 border border-sky-500/25 dark:text-sky-300',
  },
  confirmed: {
    label: 'Confirmed',
    badgeClass: 'bg-teal-500/10 text-teal-600 border border-teal-500/25 dark:text-teal-300',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/25 dark:text-emerald-300',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-slate-500/10 text-slate-600 border border-slate-500/25 dark:text-slate-400',
  },
}

const budgetCategoryOptions: Array<{
  value: MarriageBudgetCategory
  label: string
  color: string
  badgeClass: string
}> = [
  { value: 'venue', label: 'Venue & Hall', color: '#0d9488', badgeClass: 'bg-teal-500/10 text-teal-600 border border-teal-500/25 dark:text-teal-300' },
  { value: 'catering', label: 'Catering & Food', color: '#0284c7', badgeClass: 'bg-sky-500/10 text-sky-600 border border-sky-500/25 dark:text-sky-300' },
  { value: 'gold_jewelry', label: 'Gold & Jewelry', color: '#f59e0b', badgeClass: 'bg-amber-500/10 text-amber-600 border border-amber-500/25 dark:text-amber-300' },
  { value: 'outfits', label: 'Outfits & Makeup', color: '#ec4899', badgeClass: 'bg-pink-500/10 text-pink-600 border border-pink-500/25 dark:text-pink-300' },
  { value: 'photography', label: 'Photography & Video', color: '#8b5cf6', badgeClass: 'bg-violet-500/10 text-violet-600 border border-violet-500/25 dark:text-violet-300' },
  { value: 'decor', label: 'Decor & Lighting', color: '#10b981', badgeClass: 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/25 dark:text-emerald-300' },
  { value: 'entertainment', label: 'Music & Entertainment', color: '#6366f1', badgeClass: 'bg-indigo-500/10 text-indigo-600 border border-indigo-500/25 dark:text-indigo-300' },
  { value: 'gifts_favors', label: 'Gifts & Invites', color: '#f97316', badgeClass: 'bg-orange-500/10 text-orange-600 border border-orange-500/25 dark:text-orange-300' },
  { value: 'travel_stay', label: 'Travel & Stay', color: '#06b6d4', badgeClass: 'bg-cyan-500/10 text-cyan-600 border border-cyan-500/25 dark:text-cyan-300' },
  { value: 'honeymoon', label: 'Honeymoon', color: '#a855f7', badgeClass: 'bg-purple-500/10 text-purple-600 border border-purple-500/25 dark:text-purple-300' },
  { value: 'rituals', label: 'Rituals & Priest', color: '#84cc16', badgeClass: 'bg-lime-500/10 text-lime-600 border border-lime-500/25 dark:text-lime-300' },
  { value: 'other', label: 'Contingency / Other', color: '#64748b', badgeClass: 'bg-slate-500/10 text-slate-600 border border-slate-500/25 dark:text-slate-300' },
]

const budgetStatusMeta: Record<MarriageBudgetStatus, { label: string; badgeClass: string }> = {
  planned: { label: 'Planned', badgeClass: 'bg-slate-500/10 text-slate-600 border border-slate-500/25 dark:text-slate-300' },
  booked: { label: 'Booked', badgeClass: 'bg-sky-500/10 text-sky-600 border border-sky-500/25 dark:text-sky-300' },
  partial: { label: 'Partially Paid', badgeClass: 'bg-amber-500/10 text-amber-600 border border-amber-500/25 dark:text-amber-300' },
  paid: { label: 'Paid', badgeClass: 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/25 dark:text-emerald-300' },
}

const STARTER_SPLIT: Array<{ category: MarriageBudgetCategory; title: string; pct: number }> = [
  { category: 'catering', title: 'Catering & Dining', pct: 25 },
  { category: 'venue', title: 'Wedding Venue & Hall', pct: 20 },
  { category: 'gold_jewelry', title: 'Gold & Jewelry', pct: 20 },
  { category: 'outfits', title: 'Bridal & Groom Outfits', pct: 10 },
  { category: 'decor', title: 'Mandap & Floral Decor', pct: 8 },
  { category: 'photography', title: 'Photography & Cinematography', pct: 7 },
  { category: 'gifts_favors', title: 'Invites, Gifts & Rituals', pct: 5 },
  { category: 'honeymoon', title: 'Honeymoon & Travel', pct: 5 },
]

function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function formatMoney(amount: number): string {
  const abs = Math.abs(amount)
  if (abs >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(2)} Cr`
  if (abs >= 100_000) return `₹${(amount / 100_000).toFixed(2)} L`
  if (abs >= 1_000) return `₹${(amount / 1_000).toFixed(1)} K`
  return formatINR(amount)
}

function formatDate(value: string | null | undefined, emptyLabel = 'Date not set'): string {
  if (!value) return emptyLabel
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

function formatCompactTimestamp(value: string | null | undefined): string {
  if (!value) return 'Not updated'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Not updated'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(parsed)
}

function getDaysUntil(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null
  const target = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(target.getTime())) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
}

function getCategoryMeta(category: MarriageBudgetCategory) {
  return budgetCategoryOptions.find((o) => o.value === category) ?? budgetCategoryOptions[budgetCategoryOptions.length - 1]
}

function FormField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</div>
      {children}
    </label>
  )
}

function FundingCard({ plan }: { plan: MarriagePlan }) {
  const father = toNumber(plan.father_contribution)
  const mine = toNumber(plan.my_contribution)
  return (
    <div className={CARD_CONTAINER}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className={LABEL}>Funding · who pays</div>
        <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">
          <PrivateValue value={formatMoney(father + mine)} mask="••••" hideColor />
          <span className="ml-1 font-sans text-xs font-normal text-slate-400">
            of <PrivateValue value={formatMoney(toNumber(plan.target_budget))} mask="••••" hideColor />
          </span>
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className={INNER_TILE}>
          <div className={LABEL}>Father</div>
          <div className="mt-2 font-mono text-xl font-bold text-slate-900 dark:text-white">
            <PrivateValue value={formatMoney(father)} mask="••••" hideColor />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Entered by you</p>
        </div>
        <div className={INNER_TILE}>
          <div className="flex items-center justify-between">
            <div className={LABEL}>Me</div>
            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">Live</span>
          </div>
          <div className="mt-2 font-mono text-xl font-bold text-slate-900 dark:text-white">
            <PrivateValue value={formatMoney(mine)} mask="••••" hideColor />
          </div>
          {plan.funding_sources.length === 0 ? (
            <p className="mt-1 text-[11px] text-slate-400">No accounts linked yet. Edit the plan to pick them.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {plan.funding_sources.map((source) => {
                const counted = toNumber(source.counted_amount)
                const live = toNumber(source.live_value)
                return (
                  <li key={source.id} className="text-xs">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={source.missing ? 'text-rose-500' : 'truncate text-slate-600 dark:text-slate-300'}>
                        {source.label}
                      </span>
                      <span className="shrink-0 font-mono font-semibold text-slate-900 dark:text-white">
                        <PrivateValue value={formatMoney(counted)} mask="••••" hideColor />
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {source.missing ? (
                        'This account no longer exists, so it counts as ₹0.'
                      ) : source.mode === 'fixed' || counted < live ? (
                        <>
                          Part: <PrivateValue value={formatMoney(counted)} mask="••••" hideColor /> of{' '}
                          <PrivateValue value={formatMoney(live)} mask="••••" hideColor />
                        </>
                      ) : (
                        'Full balance'
                      )}
                    </div>
                    {source.shared_with_goals.length > 0 ? (
                      <div className="text-[11px] text-amber-600 dark:text-amber-400">
                        Also counted in goal: {source.shared_with_goals.join(', ')}
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

export default function MarriagePlanPage() {
  const queryClient = useQueryClient()
  // Stock-backed funding sources follow live prices.
  useLiveHoldingPrices()
  const { data: plan, isLoading, error: loadError } = useMarriagePlanQuery()
  const { data: goals = [] } = useFinancialGoalsQuery()

  // Plan edit state
  const [form, setForm] = useState<MarriagePlanPayload>(emptyPlanForm)
  const [isEditing, setIsEditing] = useState(false)
  const [isPlanDrawerMounted, setIsPlanDrawerMounted] = useState(false)
  const [isPlanDrawerVisible, setIsPlanDrawerVisible] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [bannerTone, setBannerTone] = useState<'emerald' | 'rose' | 'amber'>('emerald')

  // Budget items explorer & drawer state
  const [itemFilter, setItemFilter] = useState<ItemFilter>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('cards')
  const [isItemDrawerOpen, setIsItemDrawerOpen] = useState(false)
  const [isItemDrawerMounted, setIsItemDrawerMounted] = useState(false)
  const [isItemDrawerVisible, setIsItemDrawerVisible] = useState(false)
  const [editingItemId, setEditingItemId] = useState<number | null>(null)
  const [itemForm, setItemForm] = useState<MarriageBudgetItemPayload>(emptyItemForm)
  const [itemError, setItemError] = useState<string | null>(null)
  const [isSavingItem, setIsSavingItem] = useState(false)
  const [isApplyingTemplate, setIsApplyingTemplate] = useState(false)
  const [createGoalToo, setCreateGoalToo] = useState(false)
  const [goalPriority, setGoalPriority] = useState<'low' | 'medium' | 'high'>('medium')
  const [mappingGoalItemId, setMappingGoalItemId] = useState<number | null>(null)

  useEffect(() => {
    if (plan) {
      setForm({
        name: plan.name,
        wedding_date: plan.wedding_date ?? '',
        target_budget: String(plan.target_budget),
        father_contribution: String(plan.father_contribution),
        funding_sources: plan.funding_sources.map((source) => ({
          source_type: source.source_type,
          source_id: source.source_id,
          mode: source.mode,
          fixed_amount: source.fixed_amount === null ? null : String(source.fixed_amount),
        })),
        guest_count: plan.guest_count,
        venue_name: plan.venue_name ?? '',
        city: plan.city ?? '',
        status: plan.status,
        notes: plan.notes ?? '',
      })
    }
  }, [plan])

  useEffect(() => {
    if (isEditing && plan) {
      setIsPlanDrawerMounted(true)
      const frame = window.requestAnimationFrame(() => setIsPlanDrawerVisible(true))
      return () => window.cancelAnimationFrame(frame)
    }
    setIsPlanDrawerVisible(false)
    const timeout = window.setTimeout(() => setIsPlanDrawerMounted(false), 250)
    return () => window.clearTimeout(timeout)
  }, [isEditing, plan])

  useEffect(() => {
    if (isItemDrawerOpen) {
      setIsItemDrawerMounted(true)
      const frame = window.requestAnimationFrame(() => setIsItemDrawerVisible(true))
      return () => window.cancelAnimationFrame(frame)
    }
    setIsItemDrawerVisible(false)
    const timeout = window.setTimeout(() => setIsItemDrawerMounted(false), 250)
    return () => window.clearTimeout(timeout)
  }, [isItemDrawerOpen])

  useEffect(() => {
    if (!isPlanDrawerMounted && !isItemDrawerMounted) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsEditing(false)
        setIsItemDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isPlanDrawerMounted, isItemDrawerMounted])

  const budgetItems = plan?.budget_items ?? []
  const targetBudget = toNumber(plan?.target_budget)
  const savedAmount = toNumber(plan?.saved_amount)
  const remainingAmount = Math.max(targetBudget - savedAmount, 0)
  const progress = targetBudget > 0 ? Math.min((savedAmount / targetBudget) * 100, 100) : 0
  const allocatedTotal = plan ? toNumber(plan.allocated_total) : 0
  const unallocatedBudget = plan ? toNumber(plan.unallocated_budget) : 0
  const allocationPct = targetBudget > 0 ? (allocatedTotal / targetBudget) * 100 : 0
  const spentTotal = plan ? toNumber(plan.spent_total) : 0

  const categoryBreakdown = useMemo(() => {
    const map = new Map<MarriageBudgetCategory, { amount: number; spent: number; count: number }>()
    for (const item of budgetItems) {
      const cur = map.get(item.category) ?? { amount: 0, spent: 0, count: 0 }
      cur.amount += toNumber(item.allocated_amount)
      cur.spent += toNumber(item.spent_amount)
      cur.count += 1
      map.set(item.category, cur)
    }
    return budgetCategoryOptions
      .map((opt) => {
        const entry = map.get(opt.value)
        if (!entry) return null
        return {
          category: opt.value,
          label: opt.label,
          color: opt.color,
          amount: entry.amount,
          spent: entry.spent,
          count: entry.count,
          percentage: targetBudget > 0 ? (entry.amount / targetBudget) * 100 : 0,
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.amount - a.amount)
  }, [budgetItems, targetBudget])

  const itemCounts = useMemo(() => {
    const planned = budgetItems.filter((i) => i.status === 'planned').length
    const inProgress = budgetItems.filter((i) => i.status === 'booked' || i.status === 'partial').length
    const paid = budgetItems.filter((i) => i.status === 'paid').length
    return { all: budgetItems.length, planned, inProgress, paid }
  }, [budgetItems])

  const filteredItems = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    return budgetItems.filter((item) => {
      const catLabel = getCategoryMeta(item.category).label.toLowerCase()
      const matchesSearch =
        !query ||
        item.title.toLowerCase().includes(query) ||
        catLabel.includes(query) ||
        (item.linked_goal_name ?? '').toLowerCase().includes(query) ||
        (item.notes ?? '').toLowerCase().includes(query)

      const matchesFilter =
        itemFilter === 'all' ||
        (itemFilter === 'planned' && item.status === 'planned') ||
        (itemFilter === 'in_progress' && (item.status === 'booked' || item.status === 'partial')) ||
        (itemFilter === 'paid' && item.status === 'paid')

      return matchesSearch && matchesFilter
    })
  }, [budgetItems, itemFilter, searchTerm])

  const refreshData = async () => {
    setIsRefreshing(true)
    try {
      await queryClient.invalidateQueries({ queryKey: queryKeys.marriagePlan })
    } finally {
      setIsRefreshing(false)
    }
  }

  const savePlan = async (event: FormEvent) => {
    event.preventDefault()
    setIsSaving(true)
    setError(null)
    try {
      const payload: MarriagePlanPayload = {
        ...form,
        name: form.name.trim(),
        wedding_date: form.wedding_date || null,
        target_budget: form.target_budget.trim() || '0',
        father_contribution: form.father_contribution.trim() || '0',
        // Accounts deleted since the plan was saved can't be saved again.
        funding_sources: (form.funding_sources ?? []).filter(
          (source) =>
            !plan?.funding_sources.some(
              (saved) => saved.missing && saved.source_type === source.source_type && saved.source_id === source.source_id,
            ),
        ),
        guest_count: form.guest_count ? Number(form.guest_count) : null,
        venue_name: form.venue_name?.trim() || null,
        city: form.city?.trim() || null,
        notes: form.notes?.trim() || null,
      }
      if (plan) {
        await updateMarriagePlan(payload)
        setBannerTone('emerald')
        setStatusMessage(`Updated "${payload.name}" successfully.`)
      } else {
        await createMarriagePlan(payload)
        setBannerTone('emerald')
        setStatusMessage(`Created "${payload.name}" successfully.`)
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.marriagePlan })
      setIsEditing(false)
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not save the marriage plan.')
    } finally {
      setIsSaving(false)
    }
  }

  const invalidateMarriageAndGoals = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.marriagePlan }),
      queryClient.invalidateQueries({ queryKey: ['goals'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.financialGoalsSummary }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary }),
      queryClient.invalidateQueries({ queryKey: queryKeys.analyticsSummary }),
    ])
  }

  const openAddItem = () => {
    setEditingItemId(null)
    setItemForm(emptyItemForm)
    setCreateGoalToo(false)
    setGoalPriority('medium')
    setItemError(null)
    setIsItemDrawerOpen(true)
  }

  const openEditItem = (item: MarriageBudgetItem) => {
    setEditingItemId(item.id)
    setItemForm({
      category: item.category,
      title: item.title,
      allocated_amount: String(item.allocated_amount),
      spent_amount: String(item.spent_amount),
      status: item.status,
      linked_goal_id: item.linked_goal_id,
      notes: item.notes ?? '',
    })
    setCreateGoalToo(false)
    setGoalPriority('medium')
    setItemError(null)
    setIsItemDrawerOpen(true)
  }

  const saveItem = async (event: FormEvent) => {
    event.preventDefault()
    setIsSavingItem(true)
    setItemError(null)
    try {
      const payload: MarriageBudgetItemPayload = {
        category: itemForm.category,
        title: itemForm.title.trim(),
        allocated_amount: itemForm.allocated_amount.trim() || '0',
        spent_amount: itemForm.spent_amount.trim() || '0',
        status: itemForm.status,
        linked_goal_id: itemForm.linked_goal_id,
        notes: itemForm.notes?.trim() || null,
        create_financial_goal: !itemForm.linked_goal_id && createGoalToo,
        goal_priority: goalPriority,
      }
      if (editingItemId) {
        await updateMarriageBudgetItem(editingItemId, payload)
        setBannerTone('emerald')
        setStatusMessage(
          payload.create_financial_goal
            ? `Updated "${payload.title}" and mapped to Financial Goals.`
            : `Updated "${payload.title}" allocation.`,
        )
      } else {
        await createMarriageBudgetItem(payload)
        setBannerTone('emerald')
        setStatusMessage(
          payload.create_financial_goal
            ? `Added "${payload.title}" and mapped to Financial Goals.`
            : `Added "${payload.title}" to wedding budget.`,
        )
      }
      await invalidateMarriageAndGoals()
      setIsItemDrawerOpen(false)
      setEditingItemId(null)
    } catch (requestError) {
      setItemError(requestError instanceof ApiError ? requestError.message : 'Could not save budget item.')
    } finally {
      setIsSavingItem(false)
    }
  }

  const mapItemToNewGoal = async (item: MarriageBudgetItem) => {
    setMappingGoalItemId(item.id)
    try {
      await createGoalForMarriageBudgetItem(item.id)
      setBannerTone('emerald')
      setStatusMessage(`Mapped "${item.title}" to Financial Goals.`)
      await invalidateMarriageAndGoals()
    } catch (requestError) {
      setBannerTone('rose')
      setStatusMessage(requestError instanceof ApiError ? requestError.message : 'Could not map item to Financial Goals.')
    } finally {
      setMappingGoalItemId(null)
    }
  }

  const removeItem = async (item: MarriageBudgetItem) => {
    if (!window.confirm(`Remove "${item.title}" from the wedding budget?`)) return
    try {
      await deleteMarriageBudgetItem(item.id)
      setBannerTone('amber')
      setStatusMessage(`Removed "${item.title}".`)
      await invalidateMarriageAndGoals()
    } catch (requestError) {
      setBannerTone('rose')
      setStatusMessage(requestError instanceof ApiError ? requestError.message : 'Could not remove budget item.')
    }
  }

  const applyStarterSplit = async () => {
    if (!plan || targetBudget <= 0) return
    setIsApplyingTemplate(true)
    try {
      await Promise.all(
        STARTER_SPLIT.map((entry) =>
          createMarriageBudgetItem({
            category: entry.category,
            title: entry.title,
            allocated_amount: String(Math.round((targetBudget * entry.pct) / 100)),
            spent_amount: '0',
            status: 'planned',
            linked_goal_id: null,
            notes: `${entry.pct}% suggested allocation`,
          }),
        ),
      )
      setBannerTone('emerald')
      setStatusMessage(`Segregated ${formatMoney(targetBudget)} across ${STARTER_SPLIT.length} wedding categories.`)
      await queryClient.invalidateQueries({ queryKey: queryKeys.marriagePlan })
    } catch (requestError) {
      setBannerTone('rose')
      setStatusMessage(requestError instanceof ApiError ? requestError.message : 'Could not apply starter budget split.')
    } finally {
      setIsApplyingTemplate(false)
    }
  }

  if (isLoading) {
    return (
      <div className={CARD_CONTAINER}>
        <div className="py-16 text-center">
          <Icon name="refresh" className="mx-auto h-6 w-6 animate-spin text-teal-500" />
          <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Loading marriage plan…</div>
          <div className="mt-1 text-xs text-slate-400">Retrieving budget, segregation, and event details</div>
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className={CARD_CONTAINER}>
        <div className="py-12 text-center">
          <Icon name="warning" className="mx-auto h-6 w-6 text-rose-500" />
          <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            Could not load your marriage plan
          </div>
          <div className="mt-1 text-xs text-rose-500">
            {loadError instanceof ApiError ? loadError.message : loadError instanceof Error ? loadError.message : 'Server request failed'}
          </div>
          <button
            type="button"
            onClick={() => void refreshData()}
            className={['mt-4', secondaryButtonClass].join(' ')}
          >
            <Icon name="refresh" className="h-4 w-4" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    )
  }

  const daysUntil = getDaysUntil(plan?.wedding_date)
  const currentStatusMeta = plan ? statusMeta[plan.status] : statusMeta.planning
  const perGuestBudget = plan?.guest_count && plan.guest_count > 0 && targetBudget > 0 ? targetBudget / plan.guest_count : null
  const isOverAllocated = unallocatedBudget < 0
  const itemPctPreview =
    targetBudget > 0 && itemForm.allocated_amount ? ((toNumber(itemForm.allocated_amount) / targetBudget) * 100).toFixed(1) : '0.0'

  return (
    <div className="mx-auto min-w-0 w-full max-w-[1600px] space-y-6 lg:space-y-8 pb-12">
      {/* Toast Alert Banner */}
      {statusMessage ? (
        <div
          className={[
            'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-sm transition-all',
            bannerTone === 'emerald'
              ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : bannerTone === 'rose'
                ? 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200'
                : 'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-100',
          ].join(' ')}
        >
          <div className="flex items-center gap-2">
            <Icon
              name={bannerTone === 'emerald' ? 'paid' : bannerTone === 'rose' ? 'warning' : 'alert'}
              className="h-4 w-4 shrink-0"
            />
            <span className="font-medium">{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="shrink-0 p-1 opacity-70 hover:opacity-100"
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* ── TOP COMMAND & PULSE BAR ── */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 lg:flex-row lg:items-center lg:justify-between lg:px-6 lg:py-3.5">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-teal-500" />
            </span>
            <span className={LABEL}>Marriage &amp; Event Planning</span>
          </div>
          <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">|</span>
          <span className="text-xs text-slate-600 dark:text-slate-300">
            {plan?.updated_at ? `Synced ${formatCompactTimestamp(plan.updated_at)}` : 'Ready to configure'}
          </span>
          {plan ? (
            <span className={['inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold', currentStatusMeta.badgeClass].join(' ')}>
              {currentStatusMeta.label}
            </span>
          ) : null}
        </div>

        {plan ? (
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800/60">
              <PieChart className="h-3.5 w-3.5 text-teal-500" />
              <span className="font-semibold text-slate-900 dark:text-white">{allocationPct.toFixed(0)}%</span>
              <span className="text-slate-400">Segregated</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800/60">
              <CalendarDays className="h-3.5 w-3.5 text-sky-500" />
              <span className="font-semibold text-slate-900 dark:text-white">
                {daysUntil === null ? 'No date' : daysUntil > 0 ? `${daysUntil}d left` : daysUntil === 0 ? 'Today' : 'Past'}
              </span>
            </div>
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800/60">
              <Users className="h-3.5 w-3.5 text-amber-500" />
              <span className="font-semibold text-slate-900 dark:text-white">{plan.guest_count ?? '—'}</span>
              <span className="text-slate-400">Guests</span>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={refreshData}
            disabled={isRefreshing}
            className={['inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-sm transition-all', secondaryButtonClass].join(' ')}
          >
            <Icon name="refresh" className={['h-3.5 w-3.5', isRefreshing ? 'animate-spin' : ''].join(' ')} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          {plan ? (
            <>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className={['inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-sm transition-all', secondaryButtonClass].join(' ')}
              >
                <Icon name="edit" className="h-3.5 w-3.5" />
                <span>Edit Plan</span>
              </button>
              <button
                type="button"
                onClick={openAddItem}
                className={['inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-all', primaryButtonClass].join(' ')}
              >
                <Icon name="add" className="h-3.5 w-3.5" />
                <span>Add Budget Item</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      {plan ? (
        <>
          {/* ── ROW 1: HERO BUDGET & SEGREGATION DECK ── */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <div className={CARD_CONTAINER}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5 dark:border-slate-800">
                <div>
                  <div className={LABEL}>{plan.name} · Target Wedding Budget</div>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="font-mono text-3xl font-bold tabular-nums tracking-[-0.02em] text-slate-900 dark:text-white sm:text-4xl">
                      <PrivateValue value={formatMoney(targetBudget)} mask="••••••" hideColor />
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-teal-600 dark:bg-teal-500/15 dark:text-teal-400">
                      {progress.toFixed(1)}% Funded
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-1.5 text-xs dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <span className="text-emerald-600 dark:text-emerald-400">Saved: </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      <PrivateValue value={formatMoney(savedAmount)} mask="••••" hideColor />
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                    <span className="text-slate-400">Remaining: </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      <PrivateValue value={formatMoney(remainingAmount)} mask="••••" hideColor />
                    </span>
                  </div>
                </div>
              </div>

              {/* Dual Progress Bars: 1) Corpus Saved, 2) Budget Segregated */}
              <div className="mt-5 grid gap-5 md:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-500 dark:text-slate-400">Savings Progress</span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {progress.toFixed(1)}% Saved
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div style={{ width: `${progress}%` }} className="bg-emerald-500 transition-all duration-500" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Saved: <strong className="font-mono text-slate-700 dark:text-slate-200"><PrivateValue value={formatMoney(savedAmount)} mask="••••" hideColor /></strong>
                    </span>
                    <span>
                      Gap: <strong className="font-mono text-slate-700 dark:text-slate-200"><PrivateValue value={formatMoney(remainingAmount)} mask="••••" hideColor /></strong>
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-500 dark:text-slate-400">Budget Segregation</span>
                    <span
                      className={[
                        'font-mono font-semibold',
                        isOverAllocated ? 'text-rose-600 dark:text-rose-400' : 'text-teal-600 dark:text-teal-400',
                      ].join(' ')}
                    >
                      {allocationPct.toFixed(1)}% Allocated
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    {categoryBreakdown.map((cat) => (
                      <div
                        key={cat.category}
                        style={{
                          width: `${Math.min(100, allocationPct > 100 ? (cat.percentage / allocationPct) * 100 : cat.percentage)}%`,
                          backgroundColor: cat.color,
                        }}
                        className="transition-all duration-500"
                        title={`${cat.label}: ${cat.percentage.toFixed(1)}%`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Segregated: <strong className="font-mono text-slate-700 dark:text-slate-200"><PrivateValue value={formatMoney(allocatedTotal)} mask="••••" hideColor /></strong>
                    </span>
                    <span className={isOverAllocated ? 'font-semibold text-rose-500' : ''}>
                      {isOverAllocated ? 'Over by ' : 'Buffer: '}
                      <strong className="font-mono">
                        <PrivateValue value={formatMoney(Math.abs(unallocatedBudget))} mask="••••" hideColor />
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* 4 Metric Summary Banner */}
              <div className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                <div className={INNER_TILE}>
                  <div className={LABEL}>Total Budget</div>
                  <div className="mt-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white sm:text-base">
                    <PrivateValue value={formatINR(targetBudget)} mask="••••" hideColor />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">Entered target</div>
                </div>

                <div className={INNER_TILE}>
                  <div className={LABEL}>Segregated</div>
                  <div className="mt-2 font-mono text-sm font-semibold tabular-nums text-teal-600 dark:text-teal-400 sm:text-base">
                    <PrivateValue value={formatINR(allocatedTotal)} mask="••••" hideColor />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">{budgetItems.length} {budgetItems.length === 1 ? 'item' : 'items'}</div>
                </div>

                <div className={INNER_TILE}>
                  <div className={LABEL}>{isOverAllocated ? 'Over Budget' : 'Unallocated'}</div>
                  <div
                    className={[
                      'mt-2 font-mono text-sm font-semibold tabular-nums sm:text-base',
                      isOverAllocated ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400',
                    ].join(' ')}
                  >
                    <PrivateValue value={formatINR(Math.abs(unallocatedBudget))} mask="••••" hideColor />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {isOverAllocated ? 'Exceeds target budget' : 'Available to assign'}
                  </div>
                </div>

                <div className={INNER_TILE}>
                  <div className={LABEL}>Spent / Paid</div>
                  <div className="mt-2 font-mono text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-base">
                    <PrivateValue value={formatINR(spentTotal)} mask="••••" hideColor />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">Across booked items</div>
                </div>
              </div>
            </div>

            {/* Right Card: Category Breakdown & Event Logistics */}
            <div className={CARD_CONTAINER}>
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
                  <PieChart className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                    Segregation by Category
                  </h2>
                  <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                    Share of {formatMoney(targetBudget)} budget per category
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {categoryBreakdown.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No budget allocations added yet. Add items or load a quick split below.
                  </div>
                ) : (
                  categoryBreakdown.slice(0, 6).map((cat) => (
                    <div key={cat.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: cat.color }} />
                          <span className="truncate font-semibold text-slate-800 dark:text-slate-200">{cat.label}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">
                            <PrivateValue value={formatMoney(cat.amount)} mask="••••" hideColor />
                          </span>
                          <span className="w-11 text-right font-mono text-[11px] text-slate-400">
                            {cat.percentage.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(100, cat.percentage)}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Compact Event Logistics Strip */}
              <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                <div className="rounded-xl bg-slate-50/80 px-3 py-2.5 dark:bg-slate-800/40">
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <CalendarDays className="h-3.5 w-3.5 text-teal-500" />
                    <span className={LABEL}>Wedding Date</span>
                  </div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-white">{formatDate(plan.wedding_date)}</div>
                </div>
                <div className="rounded-xl bg-slate-50/80 px-3 py-2.5 dark:bg-slate-800/40">
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <MapPin className="h-3.5 w-3.5 text-amber-500" />
                    <span className={LABEL}>Venue &amp; Guests</span>
                  </div>
                  <div className="mt-1 truncate font-semibold text-slate-900 dark:text-white">
                    {[plan.venue_name, plan.city].filter(Boolean).join(', ') || (perGuestBudget ? `~${formatINR(perGuestBudget)}/guest` : 'Not finalized')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── FUNDING: WHO PAYS ── */}
          <FundingCard plan={plan} />

          {/* ── ROW 2: BUDGET SEGREGATION EXPLORER ── */}
          <div className={CARD_CONTAINER}>
            <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'all', label: `All (${itemCounts.all})` },
                    { key: 'planned', label: `Planned (${itemCounts.planned})` },
                    { key: 'in_progress', label: `Booked / Partial (${itemCounts.inProgress})` },
                    { key: 'paid', label: `Paid (${itemCounts.paid})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setItemFilter(tab.key)}
                    className={[
                      'rounded-xl px-3 py-1.5 text-xs font-semibold transition-all',
                      itemFilter === tab.key
                        ? 'bg-teal-500 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                    ].join(' ')}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-48 sm:min-w-60">
                  <Icon name="search" className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search category, item, linked goal..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-1.5 pl-9 pr-7 text-xs text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:border-slate-800 dark:bg-slate-800/60 dark:text-white dark:focus:border-teal-400 dark:focus:bg-slate-900"
                  />
                  {searchTerm ? (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <Icon name="close" className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>

                {budgetItems.length === 0 && targetBudget > 0 ? (
                  <button
                    type="button"
                    onClick={() => void applyStarterSplit()}
                    disabled={isApplyingTemplate}
                    className={['inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs', secondaryButtonClass].join(' ')}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-teal-500" />
                    <span>{isApplyingTemplate ? 'Splitting…' : `Quick Split ${formatMoney(targetBudget)}`}</span>
                  </button>
                ) : null}

                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={[
                      'rounded-lg p-1.5 transition-all',
                      viewMode === 'cards'
                        ? 'bg-white text-teal-600 shadow-sm dark:bg-slate-900 dark:text-teal-400'
                        : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200',
                    ].join(' ')}
                    title="Cards View"
                  >
                    <Icon name="dashboard" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={[
                      'rounded-lg p-1.5 transition-all',
                      viewMode === 'table'
                        ? 'bg-white text-teal-600 shadow-sm dark:bg-slate-900 dark:text-teal-400'
                        : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200',
                    ].join(' ')}
                    title="Table View"
                  >
                    <Icon name="reports" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-6">
              {budgetItems.length === 0 ? (
                <div className="py-16 text-center">
                  <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                    <PieChart className="h-6 w-6" />
                  </div>
                  <div className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                    Segregate your {formatMoney(targetBudget)} wedding budget
                  </div>
                  <div className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                    Allocate amounts to Venue, Catering, Gold &amp; Jewelry, Outfits, Photography, and Honeymoon — or link items directly to your Financial Goals.
                  </div>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    {targetBudget > 0 ? (
                      <button
                        type="button"
                        onClick={() => void applyStarterSplit()}
                        disabled={isApplyingTemplate}
                        className={secondaryButtonClass}
                      >
                        <Sparkles className="h-4 w-4 text-teal-500" />
                        <span>{isApplyingTemplate ? 'Creating Split…' : `Auto-Split ${formatMoney(targetBudget)}`}</span>
                      </button>
                    ) : null}
                    <button type="button" onClick={openAddItem} className={primaryButtonClass}>
                      <Icon name="add" className="h-4 w-4" />
                      <span>Add Custom Item</span>
                    </button>
                  </div>
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No budget items match {searchTerm ? <>&ldquo;{searchTerm}&rdquo; under </> : ''}the selected filter.
                </div>
              ) : viewMode === 'cards' ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {filteredItems.map((item) => {
                    const catMeta = getCategoryMeta(item.category)
                    const stMeta = budgetStatusMeta[item.status]
                    const allocated = toNumber(item.allocated_amount)
                    const spent = toNumber(item.spent_amount)
                    const remaining = toNumber(item.remaining_amount)
                    const sharePct = toNumber(item.budget_share_pct)
                    const paidPct = allocated > 0 ? Math.min(100, (spent / allocated) * 100) : 0

                    return (
                      <article
                        key={item.id}
                        className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700/80"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className="h-10 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: catMeta.color }}
                              />
                              <div className="min-w-0">
                                <h3 className="truncate text-base font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                                  {item.title}
                                </h3>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <span className={['inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold', catMeta.badgeClass].join(' ')}>
                                    {catMeta.label}
                                  </span>
                                  <span className={['inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold', stMeta.badgeClass].join(' ')}>
                                    {stMeta.label}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <div className={LABEL}>Share</div>
                              <div className="mt-0.5 font-mono text-sm font-bold text-teal-600 dark:text-teal-400">
                                {sharePct.toFixed(1)}%
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800/60 dark:bg-slate-800/40">
                            <div className="flex items-center justify-between text-xs">
                              <span className={LABEL}>Allocated Budget</span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {paidPct.toFixed(0)}% paid
                              </span>
                            </div>
                            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                              <PrivateValue value={formatINR(allocated)} mask="••••••" hideColor />
                            </div>
                            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                              <div
                                style={{ width: `${paidPct}%`, backgroundColor: catMeta.color }}
                                className="h-full rounded-full transition-all duration-500"
                              />
                            </div>
                            <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                              <span>
                                Paid:{' '}
                                <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                                  <PrivateValue value={formatINR(spent)} mask="••••" hideColor />
                                </strong>
                              </span>
                              <span>
                                Left:{' '}
                                <strong className="font-mono text-slate-800 dark:text-slate-200">
                                  <PrivateValue value={formatINR(remaining)} mask="••••" hideColor />
                                </strong>
                              </span>
                            </div>
                          </div>

                          {item.linked_goal_name ? (
                            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-teal-100 bg-teal-50/60 px-3 py-2 text-xs dark:border-teal-500/20 dark:bg-teal-500/10">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-teal-800 dark:text-teal-200 truncate">
                                <Link2 className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                                Goal: {item.linked_goal_name}
                              </span>
                              {item.linked_goal_current_amount !== null && item.linked_goal_target_amount !== null ? (
                                <span className="shrink-0 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                                  <PrivateValue value={formatMoney(toNumber(item.linked_goal_current_amount))} mask="•••" hideColor /> /{' '}
                                  <PrivateValue value={formatMoney(toNumber(item.linked_goal_target_amount))} mask="•••" hideColor />
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5 text-xs text-slate-400 dark:border-slate-800">
                          <span className="truncate">{item.notes || 'No notes'}</span>
                          <div className="flex shrink-0 items-center gap-2">
                            {!item.linked_goal_id ? (
                              <button
                                type="button"
                                onClick={() => void mapItemToNewGoal(item)}
                                disabled={mappingGoalItemId === item.id}
                                className="inline-flex h-8 items-center gap-1 rounded-xl border border-teal-500/25 bg-teal-500/10 px-2.5 text-[11px] font-semibold text-teal-700 transition-colors hover:bg-teal-500/20 disabled:opacity-50 dark:text-teal-300"
                                title={`Create & map "${item.title}" in Financial Goals`}
                              >
                                <Link2 className="h-3 w-3" />
                                <span>{mappingGoalItemId === item.id ? 'Mapping…' : 'Map to Goal'}</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => openEditItem(item)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              title={`Edit ${item.title}`}
                            >
                              <Icon name="edit" className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeItem(item)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 text-rose-500 transition-colors hover:bg-rose-50 dark:border-rose-500/20 dark:text-rose-400 dark:hover:bg-rose-500/10"
                              title={`Remove ${item.title}`}
                            >
                              <Icon name="remove" className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3.5">Item &amp; Category</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-4 py-3.5 text-right font-mono">Allocated</th>
                        <th className="px-4 py-3.5 text-right font-mono">Share</th>
                        <th className="px-4 py-3.5 text-right font-mono">Paid</th>
                        <th className="px-4 py-3.5 text-right font-mono">Remaining</th>
                        <th className="px-4 py-3.5">Linked Goal</th>
                        <th className="px-4 py-3.5 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {filteredItems.map((item) => {
                        const catMeta = getCategoryMeta(item.category)
                        const stMeta = budgetStatusMeta[item.status]
                        return (
                          <tr key={item.id} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2">
                                <span className={['inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold', catMeta.badgeClass].join(' ')}>
                                  {catMeta.label}
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-white">{item.title}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className={['inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold', stMeta.badgeClass].join(' ')}>
                                {stMeta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                              <PrivateValue value={formatINR(toNumber(item.allocated_amount))} mask="••••" hideColor />
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-semibold text-teal-600 dark:text-teal-400">
                              {toNumber(item.budget_share_pct).toFixed(1)}%
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                              <PrivateValue value={formatINR(toNumber(item.spent_amount))} mask="••••" hideColor />
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              <PrivateValue value={formatINR(toNumber(item.remaining_amount))} mask="••••" hideColor />
                            </td>
                            <td className="px-4 py-3.5 text-slate-500 dark:text-slate-400">
                              {item.linked_goal_name ? (
                                <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-medium">
                                  <Link2 className="h-3 w-3" />
                                  {item.linked_goal_name}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void mapItemToNewGoal(item)}
                                  disabled={mappingGoalItemId === item.id}
                                  className="inline-flex items-center gap-1 rounded-lg border border-teal-500/25 bg-teal-500/10 px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-500/20 disabled:opacity-50 dark:text-teal-300"
                                >
                                  <Link2 className="h-3 w-3" />
                                  <span>{mappingGoalItemId === item.id ? 'Mapping…' : 'Map to Goal'}</span>
                                </button>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditItem(item)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  title="Edit"
                                >
                                  <Icon name="edit" className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void removeItem(item)}
                                  className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                                  title="Delete"
                                >
                                  <Icon name="remove" className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        /* ── VIEW: INITIAL SETUP FORM (NO PLAN YET) ── */
        <form onSubmit={savePlan} className={CARD_CONTAINER}>
          <div className="flex items-center gap-3 border-b border-slate-100 pb-5 dark:border-slate-800">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
              <WalletCards className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Create Marriage Plan</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Set your total budget, wedding date, and savings target, then segregate amounts by category
              </p>
            </div>
          </div>

          {error ? (
            <div className="mt-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          ) : null}

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <FormField label="Plan Name">
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT_CLASS} required />
            </FormField>
            <FormField label="Wedding Date">
              <input type="date" value={form.wedding_date ?? ''} onChange={(e) => setForm({ ...form, wedding_date: e.target.value })} className={INPUT_CLASS} />
            </FormField>
            <FormField label="Target Budget (₹)">
              <input type="number" min="0" step="0.01" value={form.target_budget} onChange={(e) => setForm({ ...form, target_budget: e.target.value })} className={INPUT_CLASS} required />
            </FormField>
            <FormField label="Father's contribution (₹)">
              <input type="number" min="0" step="0.01" value={form.father_contribution} onChange={(e) => setForm({ ...form, father_contribution: e.target.value })} className={INPUT_CLASS} />
            </FormField>
            <FormField label="Guest Count">
              <input type="number" min="0" value={form.guest_count ?? ''} onChange={(e) => setForm({ ...form, guest_count: e.target.value ? Number(e.target.value) : null })} className={INPUT_CLASS} />
            </FormField>
            <FormField label="Status">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as MarriagePlanStatus })} className={INPUT_CLASS}>
                <option value="planning">Planning</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </FormField>
            <FormField label="Venue">
              <input value={form.venue_name ?? ''} onChange={(e) => setForm({ ...form, venue_name: e.target.value })} className={INPUT_CLASS} />
            </FormField>
            <FormField label="City">
              <input value={form.city ?? ''} onChange={(e) => setForm({ ...form, city: e.target.value })} className={INPUT_CLASS} />
            </FormField>
            <div className="sm:col-span-2">
              <div className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-300">My money for the wedding</div>
              <p className="mb-3 text-[11px] text-slate-400">Pick your accounts. Their live value is added to your father's contribution.</p>
              <FundingSourcesPicker
                value={form.funding_sources ?? []}
                onChange={(funding_sources) => setForm({ ...form, funding_sources })}
              />
            </div>
            <div className="sm:col-span-2">
              <FormField label="Notes">
                <textarea rows={3} value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={INPUT_CLASS} />
              </FormField>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button type="submit" disabled={isSaving} className={primaryButtonClass}>
              <Icon name="add" className="h-4 w-4" />
              <span>{isSaving ? 'Saving…' : 'Create Marriage Plan'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ── DRAWER 1: EDIT MARRIAGE PLAN ── */}
      {isPlanDrawerMounted ? (
        <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close drawer"
            onClick={() => setIsEditing(false)}
            className={[
              'absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-200',
              isPlanDrawerVisible ? 'opacity-100' : 'pointer-events-none opacity-0',
            ].join(' ')}
          />

          <div
            className={[
              'absolute inset-y-0 right-0 flex w-full max-w-xl transform flex-col border-l border-slate-200 bg-white shadow-2xl transition-all duration-250 ease-out dark:border-slate-800 dark:bg-slate-950',
              isPlanDrawerVisible ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0',
            ].join(' ')}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
                  <Icon name="marriage" className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                    Edit Marriage Plan
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-slate-400 dark:text-slate-500">
                    Update total budget, savings corpus, guest count, and event details
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={savePlan} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-6">
                {error ? (
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
                    {error}
                  </div>
                ) : null}

                <div className="space-y-4">
                  <div className={LABEL}>1. Plan &amp; Event Timeline</div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Plan Name">
                      <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT_CLASS} required />
                    </FormField>
                    <FormField label="Status">
                      <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as MarriagePlanStatus })} className={INPUT_CLASS}>
                        <option value="planning">Planning</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </FormField>
                    <FormField label="Wedding Date">
                      <input type="date" value={form.wedding_date ?? ''} onChange={(e) => setForm({ ...form, wedding_date: e.target.value })} className={INPUT_CLASS} />
                    </FormField>
                    <FormField label="Guest Count">
                      <input type="number" min="0" value={form.guest_count ?? ''} onChange={(e) => setForm({ ...form, guest_count: e.target.value ? Number(e.target.value) : null })} className={INPUT_CLASS} />
                    </FormField>
                  </div>
                </div>

                <div className="space-y-4 pt-2">
                  <div className={LABEL}>2. Budget &amp; Savings</div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Target Budget (₹)">
                      <input type="number" min="0" step="0.01" value={form.target_budget} onChange={(e) => setForm({ ...form, target_budget: e.target.value })} className={[INPUT_CLASS, 'font-semibold'].join(' ')} required />
                    </FormField>
                    <FormField label="Father's contribution (₹)">
                      <input type="number" min="0" step="0.01" value={form.father_contribution} onChange={(e) => setForm({ ...form, father_contribution: e.target.value })} className={INPUT_CLASS} />
                    </FormField>
                  </div>
                  <div>
                    <div className="mb-1 text-xs font-semibold text-slate-700 dark:text-slate-300">My money for the wedding</div>
                    <p className="mb-3 text-[11px] text-slate-400">Pick your accounts. Their live value is added to your father's contribution.</p>
                    <FundingSourcesPicker
                      value={form.funding_sources ?? []}
                      onChange={(funding_sources) => setForm({ ...form, funding_sources })}
                saved={plan?.funding_sources}
                    />
                  </div>
                </div>

                <div className="space-y-4 pt-2">
                  <div className={LABEL}>3. Venue &amp; Notes</div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Venue">
                      <input value={form.venue_name ?? ''} onChange={(e) => setForm({ ...form, venue_name: e.target.value })} className={INPUT_CLASS} />
                    </FormField>
                    <FormField label="City">
                      <input value={form.city ?? ''} onChange={(e) => setForm({ ...form, city: e.target.value })} className={INPUT_CLASS} />
                    </FormField>
                  </div>
                  <FormField label="Planning Notes">
                    <textarea rows={3} value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={INPUT_CLASS} />
                  </FormField>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
                <button type="button" onClick={() => setIsEditing(false)} className={secondaryButtonClass}>
                  Cancel
                </button>
                <button type="submit" disabled={isSaving} className={primaryButtonClass}>
                  <Icon name="add" className="h-4 w-4" />
                  <span>{isSaving ? 'Saving…' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* ── DRAWER 2: ADD / EDIT BUDGET SEGREGATION ITEM ── */}
      {isItemDrawerMounted ? (
        <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close drawer"
            onClick={() => setIsItemDrawerOpen(false)}
            className={[
              'absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-200',
              isItemDrawerVisible ? 'opacity-100' : 'pointer-events-none opacity-0',
            ].join(' ')}
          />

          <div
            className={[
              'absolute inset-y-0 right-0 flex w-full max-w-xl transform flex-col border-l border-slate-200 bg-white shadow-2xl transition-all duration-250 ease-out dark:border-slate-800 dark:bg-slate-950',
              isItemDrawerVisible ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0',
            ].join(' ')}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
                  <PieChart className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                    {editingItemId ? 'Edit Budget Allocation' : 'Add Budget Allocation'}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-slate-400 dark:text-slate-500">
                    Segregate part of your {formatMoney(targetBudget)} wedding budget
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsItemDrawerOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={saveItem} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-6">
                {itemError ? (
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
                    {itemError}
                  </div>
                ) : null}

                <div className="space-y-4">
                  <div className={LABEL}>1. Category &amp; Item</div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Category">
                      <select
                        value={itemForm.category}
                        onChange={(e) => setItemForm({ ...itemForm, category: e.target.value as MarriageBudgetCategory })}
                        className={INPUT_CLASS}
                      >
                        {budgetCategoryOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </FormField>

                    <FormField label="Status">
                      <select
                        value={itemForm.status}
                        onChange={(e) => setItemForm({ ...itemForm, status: e.target.value as MarriageBudgetStatus })}
                        className={INPUT_CLASS}
                      >
                        <option value="planned">Planned</option>
                        <option value="booked">Booked</option>
                        <option value="partial">Partially Paid</option>
                        <option value="paid">Paid</option>
                      </select>
                    </FormField>

                    <div className="sm:col-span-2">
                      <FormField label="Item Title *">
                        <input
                          required
                          placeholder="e.g. Bridal Gold Set, Mandap & Catering, Photographer"
                          value={itemForm.title}
                          onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })}
                          className={INPUT_CLASS}
                        />
                      </FormField>
                    </div>
                  </div>
                </div>

                <div className="space-y-4 pt-2">
                  <div className="flex items-center justify-between">
                    <span className={LABEL}>2. Segregated Amount</span>
                    <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400">
                      {itemPctPreview}% of {formatMoney(targetBudget)}
                    </span>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Allocated Amount (₹) *">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        placeholder="e.g. 600000"
                        value={itemForm.allocated_amount}
                        onChange={(e) => setItemForm({ ...itemForm, allocated_amount: e.target.value })}
                        className={[INPUT_CLASS, 'font-mono font-semibold'].join(' ')}
                      />
                    </FormField>

                    <FormField label="Paid / Spent So Far (₹)">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0"
                        value={itemForm.spent_amount}
                        onChange={(e) => setItemForm({ ...itemForm, spent_amount: e.target.value })}
                        className={[INPUT_CLASS, 'font-mono'].join(' ')}
                      />
                    </FormField>
                  </div>

                  {targetBudget > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-400 mr-1">Quick %:</span>
                      {[5, 10, 15, 20, 25].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() =>
                            setItemForm({
                              ...itemForm,
                              allocated_amount: String(Math.round((targetBudget * pct) / 100)),
                            })
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-600 transition-colors hover:border-teal-500/40 hover:text-teal-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-teal-400"
                        >
                          {pct}%
                        </button>
                      ))}
                      {unallocatedBudget > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setItemForm({
                              ...itemForm,
                              allocated_amount: String(Math.round(unallocatedBudget)),
                            })
                          }
                          className="rounded-lg border border-teal-500/30 bg-teal-500/10 px-2.5 py-1 text-[11px] font-semibold text-teal-700 transition-colors hover:bg-teal-500/20 dark:text-teal-300"
                        >
                          Remaining ({formatMoney(unallocatedBudget)})
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-4 pt-2">
                  <div className={LABEL}>3. Map to Financial Goals &amp; Notes</div>
                  <FormField label="Link to Existing Financial Goal (Optional)">
                    <select
                      value={itemForm.linked_goal_id ?? ''}
                      onChange={(e) => {
                        const nextId = e.target.value ? Number(e.target.value) : null
                        setItemForm({ ...itemForm, linked_goal_id: nextId })
                        if (nextId !== null) setCreateGoalToo(false)
                      }}
                      className={INPUT_CLASS}
                    >
                      <option value="">No linked goal (standalone item)</option>
                      {goals.map((goal) => (
                        <option key={goal.id} value={goal.id}>
                          {goal.name} ({formatMoney(toNumber(goal.resolved_current_amount))} / {formatMoney(toNumber(goal.target_amount))})
                        </option>
                      ))}
                    </select>
                  </FormField>

                  {!itemForm.linked_goal_id ? (
                    <div className="space-y-3 rounded-2xl border border-teal-500/20 bg-teal-500/5 p-3.5">
                      <label className="flex cursor-pointer items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">
                            Also create &amp; track in Financial Goals
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Creates a Marriage Goal in your Financial Goals module linked to this item
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={createGoalToo}
                          onChange={(e) => setCreateGoalToo(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                      </label>
                      {createGoalToo ? (
                        <FormField label="Goal Priority">
                          <select
                            value={goalPriority}
                            onChange={(e) => setGoalPriority(e.target.value as 'low' | 'medium' | 'high')}
                            className={INPUT_CLASS}
                          >
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        </FormField>
                      ) : null}
                    </div>
                  ) : null}

                  <FormField label="Notes / Vendor Details">
                    <textarea
                      rows={3}
                      placeholder="Vendor quote, advance paid, or payment milestone notes"
                      value={itemForm.notes ?? ''}
                      onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
                <button type="button" onClick={() => setIsItemDrawerOpen(false)} className={secondaryButtonClass}>
                  Cancel
                </button>
                <button type="submit" disabled={isSavingItem} className={primaryButtonClass}>
                  <Icon name="add" className="h-4 w-4" />
                  <span>{isSavingItem ? 'Saving…' : editingItemId ? 'Save Allocation' : 'Add Item'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
