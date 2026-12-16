import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CalendarClock, CircleDollarSign, Sparkles, WalletCards } from 'lucide-react'
import {
  ApiError,
  createPremiumPayment,
  createSurvivalBenefit,
  deletePremiumPayment,
  deleteSurvivalBenefit,
  updatePremiumPayment,
  updateSurvivalBenefit,
  type InsurancePolicyDetail,
  type InsurancePolicyStatus,
  type InsurancePolicyType,
  type PremiumFrequency,
  type PremiumPayment,
  type PremiumPaymentPayload,
  type SurvivalBenefit,
  type SurvivalBenefitPayload,
  type SurvivalBenefitStatus,
} from '../../lib/api'
import { formatINR } from '../../lib/format'
import { useInsurancePolicyDetailQuery } from '../../queries/hooks'
import { queryKeys } from '../../queries/queryKeys'
import { primaryButtonClass, secondaryButtonClass } from '../../styles/buttonStyles'
import { Icon } from '../Icon'
import PrivateValue from '../ui/PrivateValue'

const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500'
const CARD_CONTAINER =
  'rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-7'
const INNER_TILE =
  'rounded-2xl border border-slate-100 bg-slate-50/80 p-4 sm:p-5 transition-colors dark:border-slate-800/60 dark:bg-slate-800/40'
const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 outline-none transition-colors focus:border-teal-500 focus:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:focus:border-teal-400'

const policyTypeMeta: Record<InsurancePolicyType, { label: string; badgeClass: string }> = {
  term: { label: 'Term Life', badgeClass: 'bg-teal-500/10 text-teal-600 border border-teal-500/25 dark:text-teal-300' },
  endowment: { label: 'Endowment', badgeClass: 'bg-sky-500/10 text-sky-600 border border-sky-500/25 dark:text-sky-300' },
  money_back: { label: 'Money Back', badgeClass: 'bg-violet-500/10 text-violet-600 border border-violet-500/25 dark:text-violet-300' },
  ulip: { label: 'ULIP', badgeClass: 'bg-indigo-500/10 text-indigo-600 border border-indigo-500/25 dark:text-indigo-300' },
  whole_life: { label: 'Whole Life', badgeClass: 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/25 dark:text-emerald-300' },
  health: { label: 'Health', badgeClass: 'bg-amber-500/10 text-amber-600 border border-amber-500/25 dark:text-amber-300' },
  general: { label: 'General Insurance', badgeClass: 'bg-orange-500/10 text-orange-600 border border-orange-500/25 dark:text-orange-300' },
  other: { label: 'Other', badgeClass: 'bg-slate-500/10 text-slate-600 border border-slate-500/25 dark:text-slate-300' },
}

const policyStatusMeta: Record<InsurancePolicyStatus, { label: string; badgeClass: string }> = {
  active: { label: 'Active', badgeClass: 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/25 dark:text-emerald-300' },
  paid_up: { label: 'Paid Up', badgeClass: 'bg-sky-500/10 text-sky-600 border border-sky-500/25 dark:text-sky-300' },
  matured: { label: 'Matured', badgeClass: 'bg-teal-500/10 text-teal-600 border border-teal-500/25 dark:text-teal-300' },
  lapsed: { label: 'Lapsed', badgeClass: 'bg-amber-500/10 text-amber-600 border border-amber-500/25 dark:text-amber-300' },
  closed: { label: 'Closed', badgeClass: 'bg-slate-500/10 text-slate-600 border border-slate-500/25 dark:text-slate-400' },
}

const survivalBenefitStatusMeta: Record<SurvivalBenefitStatus, { label: string; badgeClass: string }> = {
  upcoming: { label: 'Upcoming', badgeClass: 'bg-sky-500/10 text-sky-600 border border-sky-500/25 dark:text-sky-300' },
  received: { label: 'Received', badgeClass: 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/25 dark:text-emerald-300' },
  overdue: { label: 'Overdue', badgeClass: 'bg-rose-500/10 text-rose-600 border border-rose-500/25 dark:text-rose-300' },
}

function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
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

function formatApiError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message || fallback
  if (error instanceof Error) return error.message
  return fallback
}

export default function PolicyDetailView({
  policyId,
  onBack,
  onEditPolicy,
}: {
  policyId: number
  onBack: () => void
  onEditPolicy: (policy: InsurancePolicyDetail) => void
}) {
  const queryClient = useQueryClient()
  const { data: policy, isLoading, error: loadError } = useInsurancePolicyDetailQuery(policyId)
  const [error, setError] = useState<string | null>(null)
  const [isSavingPayment, setIsSavingPayment] = useState(false)
  const [isSavingBenefit, setIsSavingBenefit] = useState(false)

  const [paymentForm, setPaymentForm] = useState<PremiumPaymentPayload>({
    payment_date: '',
    amount: '',
    notes: '',
  })
  const [editingPaymentId, setEditingPaymentId] = useState<number | null>(null)
  const [paymentFormOpen, setPaymentFormOpen] = useState(false)

  const [benefitForm, setBenefitForm] = useState<SurvivalBenefitPayload>({
    expected_date: '',
    expected_amount: '',
    actual_received_date: null,
    actual_received_amount: null,
    status: 'upcoming',
    notes: '',
  })
  const [editingBenefitId, setEditingBenefitId] = useState<number | null>(null)
  const [benefitFormOpen, setBenefitFormOpen] = useState(false)

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.insurancePolicyDetail(policyId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.insurancePolicies }),
      queryClient.invalidateQueries({ queryKey: queryKeys.insurancePoliciesSummary }),
    ])
  }

  const savePayment = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setIsSavingPayment(true)
    try {
      const payload: PremiumPaymentPayload = {
        payment_date: paymentForm.payment_date,
        amount: paymentForm.amount.trim(),
        notes: paymentForm.notes?.trim() || null,
      }
      if (editingPaymentId) {
        await updatePremiumPayment(policyId, editingPaymentId, payload)
      } else {
        await createPremiumPayment(policyId, payload)
      }
      setPaymentFormOpen(false)
      setEditingPaymentId(null)
      await refresh()
    } catch (requestError) {
      setError(formatApiError(requestError, 'Could not save the premium payment.'))
    } finally {
      setIsSavingPayment(false)
    }
  }

  const saveBenefit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setIsSavingBenefit(true)
    try {
      const payload: SurvivalBenefitPayload = {
        expected_date: benefitForm.expected_date,
        expected_amount: benefitForm.expected_amount.trim(),
        actual_received_date: benefitForm.actual_received_date || null,
        actual_received_amount: benefitForm.actual_received_amount?.trim() || null,
        status: benefitForm.status,
        notes: benefitForm.notes?.trim() || null,
      }
      if (editingBenefitId) {
        await updateSurvivalBenefit(policyId, editingBenefitId, payload)
      } else {
        await createSurvivalBenefit(policyId, payload)
      }
      setBenefitFormOpen(false)
      setEditingBenefitId(null)
      await refresh()
    } catch (requestError) {
      setError(formatApiError(requestError, 'Could not save the survival benefit.'))
    } finally {
      setIsSavingBenefit(false)
    }
  }

  const editPayment = (payment: PremiumPayment) => {
    setEditingPaymentId(payment.id)
    setPaymentForm({
      payment_date: payment.payment_date,
      amount: String(payment.amount),
      notes: payment.notes ?? '',
    })
    setPaymentFormOpen(true)
  }

  const editBenefit = (benefit: SurvivalBenefit) => {
    setEditingBenefitId(benefit.id)
    setBenefitForm({
      expected_date: benefit.expected_date,
      expected_amount: String(benefit.expected_amount),
      actual_received_date: benefit.actual_received_date,
      actual_received_amount:
        benefit.actual_received_amount === null ? null : String(benefit.actual_received_amount),
      status: benefit.status,
      notes: benefit.notes ?? '',
    })
    setBenefitFormOpen(true)
  }

  const removePayment = async (paymentId: number) => {
    if (!window.confirm('Delete this premium payment?')) return
    setError(null)
    try {
      await deletePremiumPayment(policyId, paymentId)
      await refresh()
    } catch (requestError) {
      setError(formatApiError(requestError, 'Could not delete the premium payment.'))
    }
  }

  const removeBenefit = async (benefitId: number) => {
    if (!window.confirm('Delete this survival benefit?')) return
    setError(null)
    try {
      await deleteSurvivalBenefit(policyId, benefitId)
      await refresh()
    } catch (requestError) {
      setError(formatApiError(requestError, 'Could not delete the survival benefit.'))
    }
  }

  if (isLoading) {
    return (
      <div className={CARD_CONTAINER}>
        <div className="py-16 text-center">
          <Icon name="refresh" className="mx-auto h-6 w-6 animate-spin text-teal-500" />
          <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Loading policy details…</div>
          <div className="mt-1 text-xs text-slate-400">Fetching payments, survival benefits, and bonuses</div>
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className={['inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold', secondaryButtonClass].join(' ')}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to policies
        </button>
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-6 text-center text-sm text-rose-400">
          {formatApiError(loadError, 'Could not load policy details.')}
        </div>
      </div>
    )
  }

  if (!policy) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className={['inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold', secondaryButtonClass].join(' ')}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to policies
        </button>
        <div className={CARD_CONTAINER}>
          <div className="py-12 text-center text-sm text-slate-500">Policy not found.</div>
        </div>
      </div>
    )
  }

  const typeMeta = policyTypeMeta[policy.policy_type] ?? policyTypeMeta.other
  const statusMeta = policyStatusMeta[policy.status] ?? policyStatusMeta.active
  const basicMaturity = toNumber(policy.basic_maturity_benefit)
  const vestedBonus = toNumber(policy.vested_bonus)
  const interimBonus = toNumber(policy.interim_bonus)
  const estMaturity = toNumber(policy.estimated_maturity_amount)
  const basicShare = estMaturity > 0 ? Math.min(100, (basicMaturity / estMaturity) * 100) : 0
  const vestedShare = estMaturity > 0 ? Math.min(100, (vestedBonus / estMaturity) * 100) : 0
  const interimShare = estMaturity > 0 ? Math.min(100, (interimBonus / estMaturity) * 100) : 0

  const policyRef = policy.policy_number
    ? policy.policy_number
    : policy.policy_number_last4
      ? `•••• ${policy.policy_number_last4}`
      : 'No policy number'

  return (
    <div className="mx-auto min-w-0 w-full max-w-[1600px] space-y-6 lg:space-y-8 pb-12">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:flex-row sm:items-center sm:justify-between lg:px-6 lg:py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className={[
              'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-sm transition-all',
              secondaryButtonClass,
            ].join(' ')}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Policies</span>
          </button>
          <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">|</span>
          <span className={['inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold', typeMeta.badgeClass].join(' ')}>
            {typeMeta.label}
          </span>
          <span className={['inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold', statusMeta.badgeClass].join(' ')}>
            {statusMeta.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onEditPolicy(policy)}
          className={[
            'inline-flex items-center gap-1.5 self-start rounded-xl px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-all sm:self-auto',
            primaryButtonClass,
          ].join(' ')}
        >
          <Icon name="edit" className="h-3.5 w-3.5" />
          <span>Edit Policy</span>
        </button>
      </div>

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="shrink-0 p-1 opacity-70 hover:opacity-100">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <section className={CARD_CONTAINER}>
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 dark:border-slate-800 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-500/15 font-mono text-sm font-bold uppercase text-teal-600 dark:text-teal-400">
              {(policy.provider_name || policy.policy_name).slice(0, 3)}
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-600 dark:text-teal-400">
                {policy.provider_name}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white sm:text-2xl">
                {policy.policy_name}
              </h2>
              <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">Policy #{policyRef}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3 dark:border-slate-800/60 dark:bg-slate-800/40 sm:text-right">
            <div className={LABEL}>Basic Sum Assured</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              <PrivateValue value={formatINR(toNumber(policy.sum_assured))} mask="••••••" hideColor />
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className={INNER_TILE}>
            <div className={LABEL}>Policy Term</div>
            <div className="mt-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {policy.policy_term_years ? `${policy.policy_term_years} years` : 'Not set'}
            </div>
          </div>
          <div className={INNER_TILE}>
            <div className={LABEL}>Premium Paying Term</div>
            <div className="mt-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {policy.premium_paying_term_years ? `${policy.premium_paying_term_years} years` : 'Not set'}
            </div>
          </div>
          <div className={INNER_TILE}>
            <div className={LABEL}>Commencement Date</div>
            <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              {formatDate(policy.commencement_date)}
            </div>
          </div>
          <div className={INNER_TILE}>
            <div className={LABEL}>Maturity Date</div>
            <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              {formatDate(policy.maturity_date)}
            </div>
          </div>
          <div className={INNER_TILE}>
            <div className={LABEL}>Installment Premium</div>
            <div className="mt-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-white">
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
          <div className={INNER_TILE}>
            <div className={LABEL}>Annualized Premium</div>
            <div className="mt-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {policy.annual_premium === null ? (
                'Not set'
              ) : (
                <PrivateValue value={formatINR(toNumber(policy.annual_premium))} mask="••••" hideColor />
              )}
            </div>
          </div>
          <div className={INNER_TILE}>
            <div className={LABEL}>Next Premium Due</div>
            <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              {formatDate(policy.next_premium_date)}
            </div>
          </div>
          <div className={INNER_TILE}>
            <div className={LABEL}>Nominee</div>
            <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
              {policy.nominee_name ?? '—'}
            </div>
          </div>
        </div>

        {policy.notes ? (
          <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 dark:border-slate-800/60 dark:bg-slate-800/30 dark:text-slate-300">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Policy Notes: </span>
            {policy.notes}
          </div>
        ) : null}
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Total Premiums Paid',
            value: <PrivateValue value={formatINR(toNumber(policy.total_premiums_paid))} mask="••••" hideColor />,
            sub: `${policy.premium_payments.length} recorded ${policy.premium_payments.length === 1 ? 'payment' : 'payments'}`,
            icon: WalletCards,
            tone: 'bg-teal-500/15 text-teal-600 dark:text-teal-400',
          },
          {
            label: 'Benefits Received',
            value: <PrivateValue value={formatINR(toNumber(policy.total_benefits_received))} mask="••••" hideColor />,
            sub: 'Confirmed survival payouts',
            icon: CircleDollarSign,
            tone: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
          },
          {
            label: 'Upcoming Payout',
            value: policy.upcoming_payout ? formatDate(policy.upcoming_payout.expected_date) : 'None',
            sub: policy.upcoming_payout ? (
              <PrivateValue value={formatINR(toNumber(policy.upcoming_payout.expected_amount))} mask="••••" hideColor />
            ) : (
              'No scheduled survival benefit'
            ),
            icon: CalendarClock,
            tone: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
          },
          {
            label: 'Estimated Maturity',
            value: <PrivateValue value={formatINR(estMaturity)} mask="••••" hideColor />,
            sub: 'Basic benefit + accrued bonuses',
            icon: Sparkles,
            tone: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
          },
        ].map(({ label, value, sub, icon: KpiIcon, tone }) => (
          <div key={label} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex items-center justify-between gap-2">
              <span className={LABEL}>{label}</span>
              <span className={['grid h-8 w-8 place-items-center rounded-xl', tone].join(' ')}>
                <KpiIcon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">{value}</p>
            <p className="mt-1 text-xs text-slate-400">{sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className={CARD_CONTAINER}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
                <WalletCards className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                  Premium Payments
                </h3>
                <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                  Actual payments recorded against this policy
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingPaymentId(null)
                setPaymentForm({
                  payment_date: '',
                  amount: policy.premium_amount !== null ? String(policy.premium_amount) : '',
                  notes: '',
                })
                setPaymentFormOpen(true)
              }}
              className={['inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-sm transition-all', primaryButtonClass].join(' ')}
            >
              <Icon name="add" className="h-3.5 w-3.5" />
              <span>Record Payment</span>
            </button>
          </div>

          {paymentFormOpen ? (
            <form onSubmit={savePayment} className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className={LABEL}>{editingPaymentId ? 'Edit Premium Payment' : 'Record New Payment'}</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Payment Date</span>
                  <input
                    type="date"
                    value={paymentForm.payment_date}
                    onChange={(event) => setPaymentForm({ ...paymentForm, payment_date: event.target.value })}
                    required
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Amount (₹)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={paymentForm.amount}
                    onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })}
                    required
                    placeholder="e.g. 25000"
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Notes</span>
                  <input
                    value={paymentForm.notes ?? ''}
                    onChange={(event) => setPaymentForm({ ...paymentForm, notes: event.target.value })}
                    placeholder="Receipt number or payment mode"
                    className={INPUT_CLASS}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentFormOpen(false)
                    setEditingPaymentId(null)
                  }}
                  className={['rounded-xl px-3 py-1.5 text-xs', secondaryButtonClass].join(' ')}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSavingPayment} className={['rounded-xl px-3.5 py-1.5 text-xs', primaryButtonClass].join(' ')}>
                  {isSavingPayment ? 'Saving...' : 'Save Payment'}
                </button>
              </div>
            </form>
          ) : null}

          {policy.premium_payments.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">No premium payments recorded yet.</div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/60">
              {policy.premium_payments.map((payment) => (
                <div key={payment.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      <PrivateValue value={formatINR(toNumber(payment.amount))} mask="••••" hideColor />
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(payment.payment_date)} · {payment.notes ?? 'No notes'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => editPayment(payment)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      title="Edit payment"
                    >
                      <Icon name="edit" className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void removePayment(payment.id)}
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-500 transition-colors hover:bg-rose-50 dark:border-rose-500/20 dark:text-rose-400 dark:hover:bg-rose-500/10"
                      title="Delete payment"
                    >
                      <Icon name="remove" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={CARD_CONTAINER}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <CalendarClock className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                  Survival Benefit Timeline
                </h3>
                <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                  Expected payouts provisional until confirmed against policy bond
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingBenefitId(null)
                setBenefitForm({
                  expected_date: '',
                  expected_amount: '',
                  actual_received_date: null,
                  actual_received_amount: null,
                  status: 'upcoming',
                  notes: '',
                })
                setBenefitFormOpen(true)
              }}
              className={['inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-sm transition-all', secondaryButtonClass].join(' ')}
            >
              <Icon name="add" className="h-3.5 w-3.5" />
              <span>Add Benefit</span>
            </button>
          </div>

          {benefitFormOpen ? (
            <form onSubmit={saveBenefit} className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className={LABEL}>{editingBenefitId ? 'Edit Survival Benefit' : 'Add Survival Benefit'}</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Expected Date</span>
                  <input
                    type="date"
                    value={benefitForm.expected_date}
                    onChange={(event) => setBenefitForm({ ...benefitForm, expected_date: event.target.value })}
                    required
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Expected Amount (₹)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={benefitForm.expected_amount}
                    onChange={(event) => setBenefitForm({ ...benefitForm, expected_amount: event.target.value })}
                    required
                    placeholder="e.g. 50000"
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Actual Received Date</span>
                  <input
                    type="date"
                    value={benefitForm.actual_received_date ?? ''}
                    onChange={(event) => setBenefitForm({ ...benefitForm, actual_received_date: event.target.value || null })}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Actual Received Amount (₹)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={benefitForm.actual_received_amount ?? ''}
                    onChange={(event) => setBenefitForm({ ...benefitForm, actual_received_amount: event.target.value || null })}
                    placeholder="Leave blank if unpaid"
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Status</span>
                  <select
                    value={benefitForm.status}
                    onChange={(event) => setBenefitForm({ ...benefitForm, status: event.target.value as SurvivalBenefitStatus })}
                    className={INPUT_CLASS}
                  >
                    <option value="upcoming">Upcoming</option>
                    <option value="received">Received</option>
                    <option value="overdue">Overdue</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">Notes</span>
                  <input
                    value={benefitForm.notes ?? ''}
                    onChange={(event) => setBenefitForm({ ...benefitForm, notes: event.target.value })}
                    placeholder="Payout milestone or remarks"
                    className={INPUT_CLASS}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setBenefitFormOpen(false)
                    setEditingBenefitId(null)
                  }}
                  className={['rounded-xl px-3 py-1.5 text-xs', secondaryButtonClass].join(' ')}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSavingBenefit} className={['rounded-xl px-3.5 py-1.5 text-xs', primaryButtonClass].join(' ')}>
                  {isSavingBenefit ? 'Saving...' : 'Save Benefit'}
                </button>
              </div>
            </form>
          ) : null}

          {policy.survival_benefits.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">No survival benefits scheduled for this policy.</div>
          ) : (
            <div className="mt-4 space-y-3">
              {policy.survival_benefits.map((benefit) => {
                const sbMeta = survivalBenefitStatusMeta[benefit.status]
                return (
                  <div key={benefit.id} className={INNER_TILE}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                            <PrivateValue value={formatINR(toNumber(benefit.expected_amount))} mask="••••" hideColor />
                          </span>
                          <span className={['inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold', sbMeta.badgeClass].join(' ')}>
                            {sbMeta.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Expected {formatDate(benefit.expected_date)} ·{' '}
                          {benefit.actual_received_date ? (
                            <>
                              Received {formatDate(benefit.actual_received_date)} (
                              <PrivateValue value={formatINR(toNumber(benefit.actual_received_amount))} mask="••••" hideColor />
                              )
                            </>
                          ) : (
                            'No receipt recorded'
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => editBenefit(benefit)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-white hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          title="Edit benefit"
                        >
                          <Icon name="edit" className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeBenefit(benefit.id)}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-500 transition-colors hover:bg-rose-50 dark:border-rose-500/20 dark:text-rose-400 dark:hover:bg-rose-500/10"
                          title="Delete benefit"
                        >
                          <Icon name="remove" className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {benefit.notes ? <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{benefit.notes}</p> : null}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>

      <section className={CARD_CONTAINER}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                Estimated Maturity Breakdown
              </h3>
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                Estimate only. Future reversionary bonuses and any final additional bonus are not included.
              </p>
            </div>
          </div>
          <div className="font-mono text-sm font-bold text-teal-600 dark:text-teal-400">
            <PrivateValue value={formatINR(estMaturity)} mask="••••••" hideColor />
          </div>
        </div>

        {estMaturity > 0 ? (
          <div className="mt-5 space-y-2">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div style={{ width: `${basicShare}%` }} className="bg-teal-500 transition-all duration-500" title={`Basic Maturity: ${basicShare.toFixed(1)}%`} />
              <div style={{ width: `${vestedShare}%` }} className="bg-sky-500 transition-all duration-500" title={`Vested Bonus: ${vestedShare.toFixed(1)}%`} />
              <div style={{ width: `${interimShare}%` }} className="bg-emerald-400 transition-all duration-500" title={`Interim / Loyalty: ${interimShare.toFixed(1)}%`} />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-teal-500" />Basic ({basicShare.toFixed(1)}%)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-500" />Vested Bonus ({vestedShare.toFixed(1)}%)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" />Interim / Loyalty ({interimShare.toFixed(1)}%)</span>
            </div>
          </div>
        ) : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [policy.policy_type === 'money_back' ? 'Basic maturity benefit (40%)' : 'Basic maturity benefit', policy.basic_maturity_benefit, 'text-slate-900 dark:text-white'],
            ['Vested bonus', policy.vested_bonus, 'text-sky-600 dark:text-sky-400'],
            ['Interim / loyalty addition', policy.interim_bonus, 'text-emerald-600 dark:text-emerald-400'],
            ['Estimated maturity amount', policy.estimated_maturity_amount, 'text-teal-600 dark:text-teal-400'],
          ].map(([label, value, toneClass]) => (
            <div key={String(label)} className={INNER_TILE}>
              <p className={LABEL}>{label}</p>
              <p className={['mt-2 font-mono text-base font-bold tabular-nums', toneClass].join(' ')}>
                <PrivateValue value={formatINR(toNumber(value))} mask="••••" hideColor />
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
