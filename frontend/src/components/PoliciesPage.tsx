import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  ApiError,
  createInsurancePolicy,
  deleteInsurancePolicy,
  updateInsurancePolicy,
  type InsurancePolicy,
  type InsurancePolicyDetail,
  type InsurancePolicyPayload,
  type InsurancePolicyStatus,
  type InsurancePolicyType,
  type PremiumFrequency,
} from '../lib/api'
import { formatINR, formatINRShort } from '../lib/format'
import { useInsurancePoliciesQuery, useInsurancePolicySummaryQuery } from '../queries/hooks'
import { queryKeys } from '../queries/queryKeys'
import { primaryButtonClass, secondaryButtonClass } from '../styles/buttonStyles'
import { Icon } from './Icon'
import PolicyDetailView from './policies/PolicyDetailView'
import PrivateValue from './ui/PrivateValue'

// ─── Design Tokens ────────────────────────────────────────────────────────────
const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500'
const CARD_CONTAINER =
  'rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-7'
const INNER_TILE =
  'rounded-2xl border border-slate-100 bg-slate-50/80 p-4 sm:p-5 transition-colors dark:border-slate-800/60 dark:bg-slate-800/40'
const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 outline-none transition-colors focus:border-teal-500 focus:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:focus:border-teal-400'

type ViewMode = 'cards' | 'table'
type StatusTab = 'all' | 'active' | 'settled' | 'inactive'
type SortOption = 'sum_desc' | 'sum_asc' | 'premium_desc' | 'due_asc' | 'name_asc'
type FormErrors = Partial<Record<keyof InsurancePolicyPayload, string>>

const emptyPolicy: InsurancePolicyPayload = {
  provider_name: '',
  policy_name: '',
  policy_type: 'term',
  policy_number: '',
  policy_number_last4: '',
  policy_term_years: null,
  premium_paying_term_years: null,
  commencement_date: '',
  premium_amount: null,
  premium_frequency: null,
  next_premium_date: '',
  sum_assured: '',
  maturity_date: '',
  vested_bonus: '',
  interim_bonus: '',
  status: 'active',
  nominee_name: '',
  notes: '',
}

const policyTypeOptions: Array<{
  value: InsurancePolicyType
  label: string
  color: string
  badgeClass: string
}> = [
  { value: 'term', label: 'Term Life', color: '#0d9488', badgeClass: 'bg-teal-500/10 text-teal-600 border border-teal-500/25 dark:text-teal-300' },
  { value: 'endowment', label: 'Endowment', color: '#0284c7', badgeClass: 'bg-sky-500/10 text-sky-600 border border-sky-500/25 dark:text-sky-300' },
  { value: 'money_back', label: 'Money Back', color: '#8b5cf6', badgeClass: 'bg-violet-500/10 text-violet-600 border border-violet-500/25 dark:text-violet-300' },
  { value: 'ulip', label: 'ULIP', color: '#6366f1', badgeClass: 'bg-indigo-500/10 text-indigo-600 border border-indigo-500/25 dark:text-indigo-300' },
  { value: 'whole_life', label: 'Whole Life', color: '#10b981', badgeClass: 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/25 dark:text-emerald-300' },
  { value: 'health', label: 'Health', color: '#f59e0b', badgeClass: 'bg-amber-500/10 text-amber-600 border border-amber-500/25 dark:text-amber-300' },
  { value: 'general', label: 'General Insurance', color: '#f97316', badgeClass: 'bg-orange-500/10 text-orange-600 border border-orange-500/25 dark:text-orange-300' },
  { value: 'other', label: 'Other', color: '#64748b', badgeClass: 'bg-slate-500/10 text-slate-600 border border-slate-500/25 dark:text-slate-300' },
]

const policyStatusOptions: Array<{
  value: InsurancePolicyStatus
  label: string
  badgeClass: string
}> = [
  { value: 'active', label: 'Active', badgeClass: 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/25 dark:text-emerald-300' },
  { value: 'paid_up', label: 'Paid Up', badgeClass: 'bg-sky-500/10 text-sky-600 border border-sky-500/25 dark:text-sky-300' },
  { value: 'matured', label: 'Matured', badgeClass: 'bg-teal-500/10 text-teal-600 border border-teal-500/25 dark:text-teal-300' },
  { value: 'lapsed', label: 'Lapsed', badgeClass: 'bg-amber-500/10 text-amber-600 border border-amber-500/25 dark:text-amber-300' },
  { value: 'closed', label: 'Closed', badgeClass: 'bg-slate-500/10 text-slate-600 border border-slate-500/25 dark:text-slate-400' },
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

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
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

function formatPremiumDisplay(
  amount: string | number | null | undefined,
  frequency: PremiumFrequency | null | undefined,
): string {
  if (amount === null || amount === undefined || frequency === null || frequency === undefined) return 'Not set'
  const shortFreq: Record<PremiumFrequency, string> = {
    monthly: 'mo',
    quarterly: 'qtr',
    half_yearly: '6 mo',
    yearly: 'yr',
    single: 'single',
  }
  return `${formatINR(toNumber(amount))} / ${shortFreq[frequency]}`
}

function formatApiError(error: unknown, fallback = 'Request failed'): string {
  if (error instanceof ApiError) {
    if (error.validationErrors.length > 0) {
      return error.validationErrors
        .map((item) => `${item.path ? `${item.path}: ` : ''}${item.message}`)
        .join('\n')
    }
    return error.message || fallback
  }
  if (error instanceof Error) return error.message
  return fallback
}

function getPolicyTypeMeta(type: InsurancePolicyType) {
  return policyTypeOptions.find((o) => o.value === type) ?? policyTypeOptions[policyTypeOptions.length - 1]
}

function getPolicyStatusMeta(status: InsurancePolicyStatus) {
  return policyStatusOptions.find((o) => o.value === status) ?? policyStatusOptions[0]
}

function FormField({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <label className="block">
      <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</div>
      {children}
      {error ? <div className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</div> : null}
    </label>
  )
}

export default function PoliciesPage() {
  const queryClient = useQueryClient()
  const policiesQuery = useInsurancePoliciesQuery()
  const summaryQuery = useInsurancePolicySummaryQuery()
  const policies = policiesQuery.data ?? []
  const summary = summaryQuery.data ?? null
  const isLoading = policiesQuery.isLoading
  const summaryLoading = summaryQuery.isLoading
  const policiesError = policiesQuery.error ? formatApiError(policiesQuery.error, 'Could not load policies.') : null

  const [selectedPolicyId, setSelectedPolicyId] = useState<number | null>(null)
  const [statusTab, setStatusTab] = useState<StatusTab>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [sortOption, setSortOption] = useState<SortOption>('sum_desc')
  const [viewMode, setViewMode] = useState<ViewMode>('cards')
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Drawer / Form state
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isDrawerMounted, setIsDrawerMounted] = useState(false)
  const [isDrawerVisible, setIsDrawerVisible] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<InsurancePolicyPayload>(emptyPolicy)
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [formErrorMessage, setFormErrorMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [bannerTone, setBannerTone] = useState<'emerald' | 'rose' | 'amber'>('emerald')

  useEffect(() => {
    if (isFormOpen) {
      setIsDrawerMounted(true)
      const frame = window.requestAnimationFrame(() => setIsDrawerVisible(true))
      return () => window.cancelAnimationFrame(frame)
    }

    setIsDrawerVisible(false)
    const timeout = window.setTimeout(() => setIsDrawerMounted(false), 250)
    return () => window.clearTimeout(timeout)
  }, [isFormOpen])

  useEffect(() => {
    if (!isDrawerMounted) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFormOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDrawerMounted])

  const latestUpdatedAt = useMemo(() => {
    const timestamps = policies
      .map((policy) => new Date(policy.updated_at).getTime())
      .filter((value) => !Number.isNaN(value))
    if (timestamps.length === 0) return null
    return new Date(Math.max(...timestamps)).toISOString()
  }, [policies])

  const totalPoliciesCount = summary?.policies_count ?? policies.length
  const activePoliciesCount =
    summary?.active_policies_count ?? policies.filter((p) => p.status === 'active').length
  const totalSumAssured = summary
    ? toNumber(summary.total_sum_assured)
    : policies.reduce((sum, p) => sum + toNumber(p.sum_assured), 0)
  const annualPremiumKnown = toNumber(summary?.total_annual_premium)
  const unknownPremiumCount = summary?.unknown_premium_policies_count ?? 0
  const upcomingPremiumsCount = summary?.upcoming_premiums_count ?? 0

  const totalEstimatedMaturity = useMemo(
    () => policies.reduce((sum, policy) => sum + toNumber(policy.estimated_maturity_amount), 0),
    [policies],
  )
  const totalAccruedBonuses = useMemo(
    () =>
      policies.reduce(
        (sum, policy) => sum + toNumber(policy.vested_bonus) + toNumber(policy.interim_bonus),
        0,
      ),
    [policies],
  )

  const nextUpcomingPolicy = useMemo(() => {
    const dated = policies
      .filter((policy) => policy.status === 'active' && policy.next_premium_date)
      .sort((a, b) => (a.next_premium_date ?? '').localeCompare(b.next_premium_date ?? ''))
    return dated[0] ?? null
  }, [policies])

  const statusCounts = useMemo(() => {
    const active = policies.filter((p) => p.status === 'active').length
    const settled = policies.filter((p) => p.status === 'paid_up' || p.status === 'matured').length
    const inactive = policies.filter((p) => p.status === 'lapsed' || p.status === 'closed').length
    return { all: policies.length, active, settled, inactive }
  }, [policies])

  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: policies.length }
    for (const policy of policies) {
      counts[policy.policy_type] = (counts[policy.policy_type] ?? 0) + 1
    }
    return counts
  }, [policies])

  const typeBreakdown = useMemo(() => {
    const map = new Map<InsurancePolicyType, { value: number; count: number }>()
    for (const policy of policies) {
      const cur = map.get(policy.policy_type) ?? { value: 0, count: 0 }
      cur.value += toNumber(policy.sum_assured)
      cur.count += 1
      map.set(policy.policy_type, cur)
    }
    const denominator = totalSumAssured > 0 ? totalSumAssured : 1
    return policyTypeOptions
      .map((option) => {
        const entry = map.get(option.value) ?? { value: 0, count: 0 }
        return {
          type: option.value,
          label: option.label,
          color: option.color,
          value: entry.value,
          count: entry.count,
          percentage: totalSumAssured > 0 ? (entry.value / denominator) * 100 : 0,
        }
      })
      .filter((item) => item.count > 0 || item.value > 0)
      .sort((a, b) => b.value - a.value)
  }, [policies, totalSumAssured])

  const filteredPolicies = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    return policies.filter((policy) => {
      const matchesSearch =
        !query ||
        policy.policy_name.toLowerCase().includes(query) ||
        policy.provider_name.toLowerCase().includes(query) ||
        (policy.policy_number ?? '').toLowerCase().includes(query) ||
        (policy.policy_number_last4 ?? '').includes(query) ||
        (policy.nominee_name ?? '').toLowerCase().includes(query) ||
        (policy.notes ?? '').toLowerCase().includes(query)

      const matchesStatus =
        statusTab === 'all' ||
        (statusTab === 'active' && policy.status === 'active') ||
        (statusTab === 'settled' && (policy.status === 'paid_up' || policy.status === 'matured')) ||
        (statusTab === 'inactive' && (policy.status === 'lapsed' || policy.status === 'closed'))

      const matchesType = typeFilter === 'all' || policy.policy_type === typeFilter

      return matchesSearch && matchesStatus && matchesType
    })
  }, [policies, searchTerm, statusTab, typeFilter])

  const sortedPolicies = useMemo(() => {
    return [...filteredPolicies].sort((a, b) => {
      if (sortOption === 'sum_desc') return toNumber(b.sum_assured) - toNumber(a.sum_assured)
      if (sortOption === 'sum_asc') return toNumber(a.sum_assured) - toNumber(b.sum_assured)
      if (sortOption === 'premium_desc') return toNumber(b.annual_premium) - toNumber(a.annual_premium)
      if (sortOption === 'due_asc') {
        const aDate = a.next_premium_date ?? '9999-12-31'
        const bDate = b.next_premium_date ?? '9999-12-31'
        return aDate.localeCompare(bDate)
      }
      if (sortOption === 'name_asc') return a.policy_name.localeCompare(b.policy_name)
      return 0
    })
  }, [filteredPolicies, sortOption])

  const invalidatePolicies = async (detailId?: number | null) => {
    const tasks: Array<Promise<unknown>> = [
      queryClient.invalidateQueries({ queryKey: queryKeys.insurancePolicies }),
      queryClient.invalidateQueries({ queryKey: queryKeys.insurancePoliciesSummary }),
    ]
    if (detailId) {
      tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.insurancePolicyDetail(detailId) }))
    }
    await Promise.all(tasks)
  }

  const refreshData = async () => {
    setIsRefreshing(true)
    try {
      await invalidatePolicies(selectedPolicyId)
    } finally {
      setIsRefreshing(false)
    }
  }

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyPolicy)
    setFormErrors({})
    setFormErrorMessage(null)
    setStatusMessage(null)
    setIsFormOpen(true)
  }

  const openEdit = (policy: InsurancePolicy | InsurancePolicyDetail) => {
    setSelectedPolicyId(null)
    setEditingId(policy.id)
    setForm({
      provider_name: policy.provider_name,
      policy_name: policy.policy_name,
      policy_type: policy.policy_type,
      policy_number: policy.policy_number ?? '',
      policy_number_last4: policy.policy_number_last4 ?? '',
      policy_term_years: policy.policy_term_years,
      premium_paying_term_years: policy.premium_paying_term_years,
      commencement_date: policy.commencement_date ?? '',
      premium_amount: policy.premium_amount === null ? null : String(policy.premium_amount),
      premium_frequency: policy.premium_frequency,
      next_premium_date: policy.next_premium_date ?? '',
      sum_assured: String(policy.sum_assured),
      maturity_date: policy.maturity_date ?? '',
      vested_bonus: String(policy.vested_bonus),
      interim_bonus: String(policy.interim_bonus),
      status: policy.status,
      nominee_name: policy.nominee_name ?? '',
      notes: policy.notes ?? '',
    })
    setFormErrors({})
    setFormErrorMessage(null)
    setStatusMessage(null)
    setIsFormOpen(true)
  }

  const validateForm = (current: InsurancePolicyPayload) => {
    const nextErrors: FormErrors = {}
    if (!current.provider_name.trim()) nextErrors.provider_name = 'Provider name is required'
    if (!current.policy_name.trim()) nextErrors.policy_name = 'Policy name is required'
    if (!current.sum_assured.trim()) nextErrors.sum_assured = 'Basic sum assured is required'
    setFormErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setFormErrorMessage(null)
    if (!validateForm(form)) return

    setIsSaving(true)
    try {
      const trimmedNumber = form.policy_number?.trim() || null
      const payload: InsurancePolicyPayload = {
        ...form,
        provider_name: form.provider_name.trim(),
        policy_name: form.policy_name.trim(),
        policy_number: trimmedNumber,
        policy_number_last4: trimmedNumber
          ? trimmedNumber.slice(-4)
          : form.policy_number_last4?.trim() || null,
        commencement_date: form.commencement_date || null,
        premium_amount: form.premium_amount?.trim() || null,
        premium_frequency: form.premium_frequency || null,
        next_premium_date: form.next_premium_date || null,
        sum_assured: form.sum_assured.trim() || '0',
        maturity_date: form.maturity_date || null,
        vested_bonus: form.vested_bonus.trim() || '0',
        interim_bonus: form.interim_bonus.trim() || '0',
        nominee_name: form.nominee_name?.trim() || null,
        notes: form.notes?.trim() || null,
      }
      if (editingId) {
        await updateInsurancePolicy(editingId, payload)
        setBannerTone('emerald')
        setStatusMessage(`Updated "${payload.policy_name}" successfully.`)
      } else {
        await createInsurancePolicy(payload)
        setBannerTone('emerald')
        setStatusMessage(`Added "${payload.policy_name}" successfully.`)
      }
      await invalidatePolicies(editingId)
      setIsFormOpen(false)
      setEditingId(null)
    } catch (requestError) {
      setFormErrorMessage(formatApiError(requestError, 'Could not save the policy.'))
    } finally {
      setIsSaving(false)
    }
  }

  const remove = async (policy: InsurancePolicy) => {
    if (!window.confirm(`Delete ${policy.policy_name}?`)) return
    try {
      await deleteInsurancePolicy(policy.id)
      setBannerTone('amber')
      setStatusMessage(`Deleted "${policy.policy_name}".`)
      await invalidatePolicies(policy.id)
    } catch (requestError) {
      setBannerTone('rose')
      setStatusMessage(formatApiError(requestError, 'Could not delete the policy.'))
    }
  }

  if (selectedPolicyId) {
    return (
      <PolicyDetailView
        policyId={selectedPolicyId}
        onBack={() => setSelectedPolicyId(null)}
        onEditPolicy={openEdit}
      />
    )
  }

  const annualPremiumShortText =
    annualPremiumKnown > 0
      ? formatMoney(annualPremiumKnown)
      : unknownPremiumCount > 0
        ? 'Not set'
        : formatINR(0)

  const annualPremiumFullText =
    annualPremiumKnown > 0
      ? formatINR(annualPremiumKnown)
      : unknownPremiumCount > 0
        ? 'Not set'
        : formatINR(0)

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
            <span className={LABEL}>Insurance & Policy Protection</span>
          </div>
          <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">|</span>
          <span className="text-xs text-slate-600 dark:text-slate-300">
            {latestUpdatedAt ? `Synced ${formatCompactTimestamp(latestUpdatedAt)}` : 'Manual tracking active'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-700 dark:border-teal-500/20 dark:bg-teal-500/10 dark:text-teal-300">
            Sec 80C / 10(10D) Tracked
          </span>
        </div>

        {/* Center: Policy Status Breadth Pills */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800/60">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="font-semibold text-slate-900 dark:text-white">{activePoliciesCount}</span>
            <span className="text-slate-400">Active</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800/60">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span className="font-semibold text-slate-900 dark:text-white">{upcomingPremiumsCount}</span>
            <span className="text-slate-400">Upcoming Due</span>
          </div>
          <div className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800/60">
            <Icon name="policies" className="h-3.5 w-3.5 text-teal-500" />
            <span className="font-semibold text-slate-900 dark:text-white">{totalPoliciesCount}</span>
            <span className="text-slate-400">Total Policies</span>
          </div>
        </div>

        {/* Right: Quick Actions */}
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={refreshData}
            disabled={isRefreshing}
            className={[
              'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-sm transition-all',
              secondaryButtonClass,
            ].join(' ')}
            title="Refresh insurance policies"
          >
            <Icon name="refresh" className={['h-3.5 w-3.5', isRefreshing ? 'animate-spin' : ''].join(' ')} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={openCreate}
            className={[
              'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-all',
              primaryButtonClass,
            ].join(' ')}
          >
            <Icon name="add" className="h-3.5 w-3.5" />
            <span>Add Policy</span>
          </button>
        </div>
      </div>

      {/* ── ROW 1: HERO VALUATION DECK & ALLOCATION ── */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className={CARD_CONTAINER}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5 dark:border-slate-800">
            <div>
              <div className={LABEL}>Total Life & Policy Coverage (Sum Assured)</div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="font-mono text-3xl font-bold tabular-nums tracking-[-0.02em] text-slate-900 dark:text-white sm:text-4xl">
                  {summaryLoading ? (
                    '—'
                  ) : (
                    <PrivateValue value={formatMoney(totalSumAssured)} mask="••••••" hideColor />
                  )}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                  {activePoliciesCount} Active {activePoliciesCount === 1 ? 'Policy' : 'Policies'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                <span className="text-slate-400">Annual Premium: </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {annualPremiumKnown > 0 ? (
                    <PrivateValue value={annualPremiumShortText} mask="••••" hideColor />
                  ) : (
                    annualPremiumShortText
                  )}
                </span>
              </div>
              <div className="rounded-xl border border-teal-100 bg-teal-50/60 px-3 py-1.5 text-xs dark:border-teal-500/20 dark:bg-teal-500/10">
                <span className="text-teal-600 dark:text-teal-400">Est. Maturity: </span>
                <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                  <PrivateValue value={formatMoney(totalEstimatedMaturity)} mask="••••" hideColor />
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500 dark:text-slate-400">Coverage Mix by Policy Category</span>
              <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                {typeBreakdown.length > 0
                  ? `${typeBreakdown.length} ${typeBreakdown.length === 1 ? 'Category' : 'Categories'} Covered`
                  : '—'}
              </span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              {typeBreakdown.map((item) => (
                <div
                  key={item.type}
                  style={{ width: `${item.percentage}%`, backgroundColor: item.color }}
                  className="transition-all duration-500"
                  title={`${item.label}: ${item.percentage.toFixed(1)}%`}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500 dark:text-slate-400">
              {typeBreakdown.slice(0, 4).map((item) => (
                <div key={item.type} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                  <span>{item.label}:</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    <PrivateValue value={formatMoney(item.value)} mask="••••" hideColor />
                  </span>
                </div>
              ))}
              {typeBreakdown.length === 0 && (
                <span className="text-xs text-slate-400">Add policies to visualize sum assured allocation.</span>
              )}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
            <div className={INNER_TILE}>
              <div className={LABEL}>Annual Premium Outflow</div>
              <div className="mt-2 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white sm:text-lg">
                {annualPremiumKnown > 0 ? (
                  <PrivateValue value={annualPremiumFullText} mask="••••" hideColor />
                ) : (
                  annualPremiumFullText
                )}
              </div>
              <div className="mt-1 text-xs font-medium text-slate-400">
                {unknownPremiumCount > 0
                  ? `${unknownPremiumCount} ${unknownPremiumCount === 1 ? 'policy' : 'policies'} with unset premium`
                  : 'Normalized yearly commitment'}
              </div>
            </div>

            <div className={INNER_TILE}>
              <div className={LABEL}>Est. Maturity Pool</div>
              <div className="mt-2 font-mono text-base font-semibold tabular-nums text-teal-600 dark:text-teal-400 sm:text-lg">
                <PrivateValue value={formatINR(totalEstimatedMaturity)} mask="••••" hideColor />
              </div>
              <div className="mt-1 text-xs font-medium text-slate-400">
                Includes <PrivateValue value={formatINRShort(totalAccruedBonuses)} mask="•••" hideColor /> accrued bonuses
              </div>
            </div>

            <div className={INNER_TILE}>
              <div className={LABEL}>Upcoming Renewals</div>
              <div className="mt-2 font-mono text-base font-semibold tabular-nums text-amber-600 dark:text-amber-400 sm:text-lg">
                {upcomingPremiumsCount} {upcomingPremiumsCount === 1 ? 'Policy' : 'Policies'}
              </div>
              <div className="mt-1 text-xs font-medium text-slate-400">
                {nextUpcomingPolicy
                  ? `Next: ${formatDate(nextUpcomingPolicy.next_premium_date)}`
                  : 'No upcoming premium dates'}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Allocation by Policy Type */}
        <div className={CARD_CONTAINER}>
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
              <Icon name="policies" className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                Allocation by Policy Type
              </h2>
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                Sum assured split across LIC, term, health & savings plans
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3.5">
            {typeBreakdown.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No policy coverage allocations yet</div>
            ) : (
              typeBreakdown.map((item) => (
                <div key={item.type} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{item.label}</span>
                      <span className="text-[11px] text-slate-400">
                        ({item.count} {item.count === 1 ? 'policy' : 'policies'})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        <PrivateValue value={formatINR(item.value)} mask="••••" hideColor />
                      </span>
                      <span className="w-12 text-right font-mono text-[11px] font-medium text-slate-400">
                        {item.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${item.percentage}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-6 rounded-2xl border border-teal-100 bg-teal-50/70 p-4 dark:border-teal-500/20 dark:bg-teal-500/10">
            <div className="flex items-start gap-2.5">
              <Icon name="shield" className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
              <div className="text-xs">
                <span className="font-semibold text-teal-900 dark:text-teal-200">
                  Protection & Tax Note:
                </span>{' '}
                <span className="text-teal-700/90 dark:text-teal-300/80">
                  Open any policy to record premium receipts, track survival benefit payouts, and inspect maturity bonus estimates.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── ROW 2: POLICIES EXPLORER & MANAGEMENT ── */}
      <div className={CARD_CONTAINER}>
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `All (${statusCounts.all})` },
                { key: 'active', label: `Active (${statusCounts.active})` },
                { key: 'settled', label: `Paid Up / Matured (${statusCounts.settled})` },
                { key: 'inactive', label: `Lapsed / Closed (${statusCounts.inactive})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusTab(tab.key)}
                className={[
                  'rounded-xl px-3 py-1.5 text-xs font-semibold transition-all',
                  statusTab === tab.key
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
                placeholder="Search policy, provider, nominee..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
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

            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              aria-label="Filter by policy type"
              className="rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none transition-all focus:border-teal-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 dark:focus:border-teal-400"
            >
              <option value="all">All Types</option>
              {policyTypeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} ({typeCounts[option.value] ?? 0})
                </option>
              ))}
            </select>

            <select
              value={sortOption}
              onChange={(event) => setSortOption(event.target.value as SortOption)}
              aria-label="Sort policies"
              className="rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none transition-all focus:border-teal-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 dark:focus:border-teal-400"
            >
              <option value="sum_desc">Highest Sum Assured</option>
              <option value="sum_asc">Lowest Sum Assured</option>
              <option value="premium_desc">Highest Annual Premium</option>
              <option value="due_asc">Nearest Due Date</option>
              <option value="name_asc">Policy Name (A-Z)</option>
            </select>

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
                title="Grid Cards View"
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
                title="Table Ledger View"
              >
                <Icon name="reports" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="pt-6">
          {isLoading ? (
            <div className="py-16 text-center">
              <Icon name="refresh" className="mx-auto h-6 w-6 animate-spin text-teal-500" />
              <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                Loading insurance policies…
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Retrieving policies, premiums, and maturity projections
              </div>
            </div>
          ) : policiesError ? (
            <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-6 text-center text-sm text-rose-400">
              {policiesError}
            </div>
          ) : policies.length === 0 ? (
            <div className="py-16 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                <Icon name="policies" className="h-6 w-6" />
              </div>
              <div className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                No insurance policies added yet
              </div>
              <div className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                Add LIC, term life, endowment, money-back, or health policies to track sum assured, premiums, survival benefits, and maturity estimates.
              </div>
              <button
                type="button"
                onClick={openCreate}
                className={['mt-5', primaryButtonClass].join(' ')}
              >
                <Icon name="add" className="h-4 w-4" />
                Add Your First Policy
              </button>
            </div>
          ) : sortedPolicies.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No policies match {searchTerm ? <>&ldquo;{searchTerm}&rdquo; under </> : ''}the selected filter.
            </div>
          ) : viewMode === 'cards' ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {sortedPolicies.map((policy) => {
                const typeMeta = getPolicyTypeMeta(policy.policy_type)
                const statusMeta = getPolicyStatusMeta(policy.status)
                const sumAssured = toNumber(policy.sum_assured)
                const estMaturity = toNumber(policy.estimated_maturity_amount)
                const totalBonus = toNumber(policy.vested_bonus) + toNumber(policy.interim_bonus)
                const policyRef = policy.policy_number
                  ? policy.policy_number
                  : policy.policy_number_last4
                    ? `•••• ${policy.policy_number_last4}`
                    : null

                return (
                  <article
                    key={policy.id}
                    className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700/80 sm:p-7"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-slate-100 font-mono text-xs font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {(policy.provider_name || policy.policy_name).slice(0, 3)}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setSelectedPolicyId(policy.id)}
                              className="block max-w-full truncate text-left text-base font-semibold tracking-[-0.01em] text-slate-900 transition-colors hover:text-teal-600 dark:text-white dark:hover:text-teal-300"
                            >
                              {policy.policy_name}
                            </button>
                            <p className="truncate text-xs font-medium text-slate-400 dark:text-slate-500">
                              {[policy.provider_name, policyRef].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className={['inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold', typeMeta.badgeClass].join(' ')}>
                            {typeMeta.label}
                          </span>
                          <span className={['inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold', statusMeta.badgeClass].join(' ')}>
                            {statusMeta.label}
                          </span>
                        </div>
                      </div>

                      <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800/60 dark:bg-slate-800/40">
                        <div className="flex items-center justify-between gap-2">
                          <span className={LABEL}>Basic Sum Assured</span>
                          {policy.policy_term_years ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-teal-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                              {policy.policy_term_years} yr term
                              {policy.premium_paying_term_years ? ` · PPT ${policy.premium_paying_term_years}y` : ''}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white sm:text-3xl">
                          <PrivateValue value={formatINR(sumAssured)} mask="••••••" hideColor />
                        </div>

                        {totalBonus > 0 || estMaturity > 0 ? (
                          <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-1.5">
                              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                              <span>Est. Maturity:</span>
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                <PrivateValue value={formatINRShort(estMaturity)} mask="•••" hideColor />
                              </span>
                            </div>
                            {totalBonus > 0 ? (
                              <div className="flex items-center gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                <span>Bonuses:</span>
                                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                  <PrivateValue value={formatINRShort(totalBonus)} mask="•••" hideColor />
                                </span>
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800/60 dark:bg-slate-800/30">
                          <div className={LABEL}>Premium</div>
                          <div className="mt-1 font-mono text-xs font-semibold text-slate-900 dark:text-white sm:text-sm">
                            {policy.premium_amount === null || policy.premium_frequency === null ? (
                              'Not set'
                            ) : (
                              <PrivateValue
                                value={formatPremiumDisplay(policy.premium_amount, policy.premium_frequency)}
                                mask="••••"
                                hideColor
                              />
                            )}
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800/60 dark:bg-slate-800/30">
                          <div className={LABEL}>Next Due</div>
                          <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                            {formatDate(policy.next_premium_date)}
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800/60 dark:bg-slate-800/30">
                          <div className={LABEL}>Annualized</div>
                          <div className="mt-1 font-mono text-xs font-semibold text-slate-900 dark:text-white sm:text-sm">
                            {policy.annual_premium === null ? (
                              'Not set'
                            ) : (
                              <PrivateValue
                                value={formatINR(toNumber(policy.annual_premium))}
                                mask="••••"
                                hideColor
                              />
                            )}
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800/60 dark:bg-slate-800/30">
                          <div className={LABEL}>Maturity Date</div>
                          <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                            {formatDate(policy.maturity_date)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate">
                          {policy.nominee_name
                            ? `Nominee: ${policy.nominee_name}`
                            : policy.commencement_date
                              ? `Started ${formatDate(policy.commencement_date)}`
                              : 'No nominee set'}
                        </span>
                        {policy.notes ? (
                          <span className="max-w-36 truncate italic text-slate-400" title={policy.notes}>
                            · {policy.notes}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedPolicyId(policy.id)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-teal-500/25 bg-teal-500/10 px-2.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-500/15 dark:text-teal-300"
                          title={`View ${policy.policy_name}`}
                        >
                          <Icon name="view" className="h-3.5 w-3.5" />
                          <span>Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(policy)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800"
                          title={`Edit ${policy.policy_name}`}
                        >
                          <Icon name="edit" className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(policy)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 text-rose-500 transition-colors hover:bg-rose-50 dark:border-rose-500/20 dark:text-rose-400 dark:hover:bg-rose-500/10"
                          title={`Delete ${policy.policy_name}`}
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
                    <th className="px-4 py-3.5">Policy & Type</th>
                    <th className="px-4 py-3.5">Provider</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right font-mono">Sum Assured</th>
                    <th className="px-4 py-3.5 text-right font-mono">Premium</th>
                    <th className="px-4 py-3.5">Next Due</th>
                    <th className="px-4 py-3.5 text-right font-mono">Est. Maturity</th>
                    <th className="px-4 py-3.5">Maturity Date</th>
                    <th className="px-4 py-3.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {sortedPolicies.map((policy) => {
                    const typeMeta = getPolicyTypeMeta(policy.policy_type)
                    const statusMeta = getPolicyStatusMeta(policy.status)

                    return (
                      <tr key={policy.id} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className={['inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold', typeMeta.badgeClass].join(' ')}>
                              {typeMeta.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedPolicyId(policy.id)}
                              className="text-left font-semibold text-slate-900 hover:text-teal-600 dark:text-white dark:hover:text-teal-300"
                            >
                              {policy.policy_name}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400">{policy.provider_name}</td>
                        <td className="px-4 py-3.5">
                          <span className={['inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold', statusMeta.badgeClass].join(' ')}>
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                          <PrivateValue value={formatINR(toNumber(policy.sum_assured))} mask="••••" hideColor />
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {policy.premium_amount === null || policy.premium_frequency === null ? (
                            'Not set'
                          ) : (
                            <PrivateValue
                              value={formatPremiumDisplay(policy.premium_amount, policy.premium_frequency)}
                              mask="••••"
                              hideColor
                            />
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400">{formatDate(policy.next_premium_date)}</td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-teal-600 dark:text-teal-400">
                          <PrivateValue value={formatINR(toNumber(policy.estimated_maturity_amount))} mask="••••" hideColor />
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400">{formatDate(policy.maturity_date)}</td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedPolicyId(policy.id)}
                              className="rounded-lg p-1.5 text-teal-600 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-500/10"
                              title="View details"
                            >
                              <Icon name="view" className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(policy)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              title="Edit"
                            >
                              <Icon name="edit" className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void remove(policy)}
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

      {/* ── CREATE / EDIT POLICY SLIDE-OVER DRAWER ── */}
      {isDrawerMounted ? (
        <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close drawer"
            onClick={() => setIsFormOpen(false)}
            className={[
              'absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-200',
              isDrawerVisible ? 'opacity-100' : 'pointer-events-none opacity-0',
            ].join(' ')}
          />

          <div
            className={[
              'absolute inset-y-0 right-0 flex w-full max-w-xl transform flex-col border-l border-slate-200 bg-white shadow-2xl transition-all duration-250 ease-out dark:border-slate-800 dark:bg-slate-950',
              isDrawerVisible ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0',
            ].join(' ')}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
                  <Icon name="policies" className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                    {editingId ? 'Edit Policy Details' : 'Add Insurance Policy'}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-slate-400 dark:text-slate-500">
                    Policy coverage, premium schedule, bonuses, and maturity timeline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-6">
                {formErrorMessage ? (
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
                    {formErrorMessage}
                  </div>
                ) : null}

                <div className="space-y-4">
                  <div className={LABEL}>1. Identity & Classification</div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Provider" error={formErrors.provider_name}>
                      <input
                        placeholder="e.g. LIC, HDFC Life, Max Life"
                        value={form.provider_name}
                        onChange={(event) => setForm({ ...form, provider_name: event.target.value })}
                        className={INPUT_CLASS}
                        required
                      />
                    </FormField>

                    <FormField label="Policy Name" error={formErrors.policy_name}>
                      <input
                        placeholder="e.g. Jeevan Anand or Term Shield"
                        value={form.policy_name}
                        onChange={(event) => setForm({ ...form, policy_name: event.target.value })}
                        className={INPUT_CLASS}
                        required
                      />
                    </FormField>

                    <FormField label="Policy Type">
                      <select
                        value={form.policy_type}
                        onChange={(event) => setForm({ ...form, policy_type: event.target.value as InsurancePolicyType })}
                        className={INPUT_CLASS}
                      >
                        {policyTypeOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </FormField>

                    <FormField label="Status">
                      <select
                        value={form.status}
                        onChange={(event) => setForm({ ...form, status: event.target.value as InsurancePolicyStatus })}
                        className={INPUT_CLASS}
                      >
                        {policyStatusOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </FormField>

                    <FormField label="Policy Number">
                      <input
                        placeholder="e.g. 987654321"
                        value={form.policy_number ?? ''}
                        onChange={(event) => setForm({ ...form, policy_number: event.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>

                    <FormField label="Nominee">
                      <input
                        placeholder="e.g. Spouse / Parent"
                        value={form.nominee_name ?? ''}
                        onChange={(event) => setForm({ ...form, nominee_name: event.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>
                  </div>
                </div>

                <div className="space-y-4 pt-2">
                  <div className={LABEL}>2. Coverage, Premium & Bonuses</div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Basic Sum Assured (₹)" error={formErrors.sum_assured}>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Total coverage amount"
                        value={form.sum_assured}
                        onChange={(event) => setForm({ ...form, sum_assured: event.target.value })}
                        className={[INPUT_CLASS, 'font-semibold'].join(' ')}
                        required
                      />
                    </FormField>

                    <FormField label="Premium Amount (₹)">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Leave unset if unknown"
                        value={form.premium_amount ?? ''}
                        onChange={(event) => setForm({ ...form, premium_amount: event.target.value || null })}
                        className={INPUT_CLASS}
                      />
                    </FormField>

                    <FormField label="Premium Frequency">
                      <select
                        value={form.premium_frequency ?? ''}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            premium_frequency: event.target.value ? (event.target.value as PremiumFrequency) : null,
                          })
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="">Unknown / unset</option>
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly</option>
                        <option value="half_yearly">Half yearly</option>
                        <option value="yearly">Yearly</option>
                        <option value="single">Single premium</option>
                      </select>
                    </FormField>

                    <FormField label="Vested Bonus (₹)">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0"
                        value={form.vested_bonus}
                        onChange={(event) => setForm({ ...form, vested_bonus: event.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>

                    <FormField label="Interim / Loyalty Bonus (₹)">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0"
                        value={form.interim_bonus}
                        onChange={(event) => setForm({ ...form, interim_bonus: event.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>
                  </div>
                </div>

                <div className="space-y-4 pt-2">
                  <div className={LABEL}>3. Terms & Key Dates</div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Policy Term (Years)">
                      <input
                        type="number"
                        min="0"
                        placeholder="e.g. 20"
                        value={form.policy_term_years ?? ''}
                        onChange={(event) =>
                          setForm({ ...form, policy_term_years: event.target.value ? Number(event.target.value) : null })
                        }
                        className={INPUT_CLASS}
                      />
                    </FormField>

                    <FormField label="Premium Paying Term (Years)">
                      <input
                        type="number"
                        min="0"
                        placeholder="e.g. 15"
                        value={form.premium_paying_term_years ?? ''}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            premium_paying_term_years: event.target.value ? Number(event.target.value) : null,
                          })
                        }
                        className={INPUT_CLASS}
                      />
                    </FormField>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <FormField label="Commencement">
                      <input
                        type="date"
                        value={form.commencement_date ?? ''}
                        onChange={(event) => setForm({ ...form, commencement_date: event.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>

                    <FormField label="Next Premium">
                      <input
                        type="date"
                        value={form.next_premium_date ?? ''}
                        onChange={(event) => setForm({ ...form, next_premium_date: event.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>

                    <FormField label="Maturity Date">
                      <input
                        type="date"
                        value={form.maturity_date ?? ''}
                        onChange={(event) => setForm({ ...form, maturity_date: event.target.value })}
                        className={INPUT_CLASS}
                      />
                    </FormField>
                  </div>
                </div>

                <div className="pt-2">
                  <FormField label="Notes & Policy Remarks">
                    <textarea
                      rows={3}
                      placeholder="e.g. Survival benefit intervals, agent details, or tax deduction notes"
                      value={form.notes ?? ''}
                      onChange={(event) => setForm({ ...form, notes: event.target.value })}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
                <button type="button" onClick={() => setIsFormOpen(false)} className={secondaryButtonClass}>
                  Cancel
                </button>
                <button type="submit" disabled={isSaving} className={primaryButtonClass}>
                  <Icon name="add" className="h-4 w-4" />
                  {isSaving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Policy'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
