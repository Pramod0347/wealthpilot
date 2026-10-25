import { useState, useMemo } from 'react'
import {
  Users,
  Plus,
  Search,
  Calendar,
  Phone,
  CheckCircle2,
  Clock,
  AlertCircle,
  Trash2,
  Edit3,
  History,
  X,
  ArrowUpRight,
  ArrowDownLeft,
  DollarSign,
  TrendingUp,
  Percent,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import {
  useFriendLoansQuery,
  useFriendLoansSummaryQuery,
} from '../queries/hooks'
import {
  createFriendLoan,
  updateFriendLoan,
  deleteFriendLoan,
  createFriendLoanRepayment,
  deleteFriendLoanRepayment,
  type FriendLoan,
  type FriendLoanPayload,
  type FriendLoanRepaymentPayload,
} from '../lib/api'
import { formatINR, formatINRShort } from '../lib/format'
import PrivateValue from './ui/PrivateValue'

type FilterStatus = 'ALL' | 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED' | 'OVERDUE'

export default function FriendLoansSection() {
  const queryClient = useQueryClient()

  // Queries
  const { data: summary, isLoading: isSummaryLoading } = useFriendLoansSummaryQuery()
  const { data: loans = [], isLoading: isLoansLoading } = useFriendLoansQuery()

  // State
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('ALL')

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingLoan, setEditingLoan] = useState<FriendLoan | null>(null)
  const [repaymentLoan, setRepaymentLoan] = useState<FriendLoan | null>(null)
  const [ledgerLoan, setLedgerLoan] = useState<FriendLoan | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null)

  // Form states
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  // Loan Form State (Create / Edit)
  const [loanForm, setLoanForm] = useState<FriendLoanPayload>({
    person_name: '',
    loan_type: 'LENT',
    amount: '',
    loan_date: new Date().toISOString().split('T')[0],
    due_date: '',
    reason: '',
    notes: '',
    phone: '',
  })

  // Repayment Form State
  const [repaymentForm, setRepaymentForm] = useState<FriendLoanRepaymentPayload>({
    amount: '',
    payment_date: new Date().toISOString().split('T')[0],
    notes: '',
  })

  const refreshData = () => {
    queryClient.invalidateQueries({ queryKey: ['friendLoans'] })
  }

  // Filter and search logic
  const filteredLoans = useMemo(() => {
    const today = new Date().toISOString().split('T')[0]
    return loans.filter((loan) => {
      // Search
      const search = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !search ||
        loan.person_name.toLowerCase().includes(search) ||
        (loan.reason && loan.reason.toLowerCase().includes(search)) ||
        (loan.notes && loan.notes.toLowerCase().includes(search)) ||
        (loan.phone && loan.phone.includes(search))

      if (!matchesSearch) return false

      // Status filter
      const remaining = Number(loan.remaining_amount || 0)
      const isOverdue = loan.due_date && loan.due_date < today && remaining > 0

      if (statusFilter === 'ALL') return true
      if (statusFilter === 'OVERDUE') return isOverdue
      if (statusFilter === 'PENDING') return loan.status === 'PENDING' && !isOverdue
      if (statusFilter === 'PARTIALLY_SETTLED') return loan.status === 'PARTIALLY_SETTLED'
      if (statusFilter === 'SETTLED') return loan.status === 'SETTLED'

      return true
    })
  }, [loans, searchQuery, statusFilter])

  // Handlers for Loan creation
  const handleOpenCreate = () => {
    setLoanForm({
      person_name: '',
      loan_type: 'LENT',
      amount: '',
      loan_date: new Date().toISOString().split('T')[0],
      due_date: '',
      reason: '',
      notes: '',
      phone: '',
    })
    setActionError(null)
    setIsCreateOpen(true)
  }

  const handleOpenEdit = (loan: FriendLoan) => {
    setEditingLoan(loan)
    setLoanForm({
      person_name: loan.person_name,
      loan_type: loan.loan_type,
      amount: String(loan.amount),
      loan_date: loan.loan_date,
      due_date: loan.due_date || '',
      reason: loan.reason || '',
      notes: loan.notes || '',
      phone: loan.phone || '',
    })
    setActionError(null)
  }

  const handleSubmitLoan = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!loanForm.person_name.trim()) {
      setActionError('Please enter the friend / borrower name.')
      return
    }
    if (!loanForm.amount || Number(loanForm.amount) <= 0) {
      setActionError('Please enter a valid loan amount.')
      return
    }
    if (!loanForm.loan_date) {
      setActionError('Please specify the date money was lent.')
      return
    }

    try {
      setIsSubmitting(true)
      setActionError(null)
      const payload: FriendLoanPayload = {
        person_name: loanForm.person_name.trim(),
        loan_type: 'LENT',
        amount: Number(loanForm.amount),
        loan_date: loanForm.loan_date,
        due_date: loanForm.due_date ? loanForm.due_date : null,
        reason: loanForm.reason?.trim() || 'Personal Loan',
        notes: loanForm.notes?.trim() || null,
        phone: loanForm.phone?.trim() || null,
      }

      if (editingLoan) {
        await updateFriendLoan(editingLoan.id, payload)
        setEditingLoan(null)
      } else {
        await createFriendLoan(payload)
        setIsCreateOpen(false)
      }
      refreshData()
    } catch (err: any) {
      setActionError(err.message || 'Failed to save loan entry')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handlers for Repayment
  const handleOpenRepayment = (loan: FriendLoan) => {
    setRepaymentLoan(loan)
    const remaining = Number(loan.remaining_amount)
    setRepaymentForm({
      amount: String(remaining > 0 ? remaining : ''),
      payment_date: new Date().toISOString().split('T')[0],
      notes: '',
    })
    setActionError(null)
  }

  const handleSubmitRepayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!repaymentLoan) return
    const amt = Number(repaymentForm.amount)
    if (!amt || amt <= 0) {
      setActionError('Please enter a valid repayment amount.')
      return
    }

    try {
      setIsSubmitting(true)
      setActionError(null)
      await createFriendLoanRepayment(repaymentLoan.id, {
        amount: amt,
        payment_date: repaymentForm.payment_date,
        notes: repaymentForm.notes?.trim() || null,
      })
      setRepaymentLoan(null)
      refreshData()
    } catch (err: any) {
      setActionError(err.message || 'Failed to record repayment')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Delete Loan
  const handleDeleteLoan = async (loanId: number) => {
    try {
      setIsSubmitting(true)
      await deleteFriendLoan(loanId)
      setDeleteConfirmId(null)
      if (ledgerLoan?.id === loanId) setLedgerLoan(null)
      refreshData()
    } catch (err: any) {
      alert(err.message || 'Failed to delete loan')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Delete Repayment
  const handleDeleteRepayment = async (loanId: number, repaymentId: number) => {
    if (!confirm('Are you sure you want to remove this repayment entry?')) return
    try {
      const updated = await deleteFriendLoanRepayment(loanId, repaymentId)
      if (ledgerLoan?.id === loanId) {
        setLedgerLoan(updated)
      }
      refreshData()
    } catch (err: any) {
      alert(err.message || 'Failed to remove repayment entry')
    }
  }

  // Quick preset helper
  const setQuickRepaymentAmount = (val: number) => {
    setRepaymentForm((prev) => ({ ...prev, amount: String(Math.max(0, val)) }))
  }

  // Derived metrics
  const totalLent = Number(summary?.total_lent || 0)
  const totalReceived = Number(summary?.total_received || 0)
  const totalOutstanding = Number(summary?.total_outstanding || 0)
  const recoveryPct = totalLent > 0 ? Math.min(100, Math.round((totalReceived / totalLent) * 100)) : 0
  const activeFriends = summary?.active_friends_count || 0
  const overdueCount = summary?.overdue_count || 0
  const settledCount = summary?.settled_count || 0

  return (
    <div className="space-y-6">
      {/* ── TOP METRIC RIBBON ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Lent */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs transition hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Lent Out
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
              <ArrowUpRight className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              <PrivateValue value={formatINR(totalLent)} mask="••••••••" hideColor />
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <span>{loans.length} total loan transactions recorded</span>
            </div>
          </div>
        </div>

        {/* Total Received / Recovered */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs transition hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recovered So Far
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tracking-tight text-emerald-600 dark:text-emerald-400">
              <PrivateValue value={formatINR(totalReceived)} mask="••••••••" hideColor />
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs">
              <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-1.5 py-0.5 font-bold text-emerald-600 dark:text-emerald-400">
                {recoveryPct}% Recovered
              </span>
              <span className="text-slate-500 dark:text-slate-400">{settledCount} settled</span>
            </div>
          </div>
        </div>

        {/* Net Outstanding Balance */}
        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/40 bg-gradient-to-br from-white to-rose-50/30 dark:from-slate-900 dark:to-rose-950/20 p-5 shadow-xs transition hover:border-rose-300 dark:hover:border-rose-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              Outstanding To Collect
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tracking-tight text-rose-600 dark:text-rose-400">
              <PrivateValue value={formatINR(totalOutstanding)} mask="••••••••" hideColor />
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-rose-500/90 dark:text-rose-400/80">
              <span>Remaining balance across all friends</span>
            </div>
          </div>
        </div>

        {/* Active Friends & Health */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs transition hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Friends
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-500">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              {activeFriends} <span className="text-sm font-medium text-slate-500">pending</span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs">
              {overdueCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 font-bold text-amber-600 dark:text-amber-400">
                  <AlertCircle className="h-3 w-3" />
                  {overdueCount} Overdue
                </span>
              ) : (
                <span className="text-slate-500">All loans are within due dates</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── CONTROLS: SEARCH, FILTER & NEW LEND BUTTON ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search & Status Filters */}
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search box */}
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search friend, phone, notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1.5 pl-9 pr-3 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500/50"
            />
          </div>

          {/* Status Pills */}
          <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'PENDING', label: 'Pending' },
                { id: 'PARTIALLY_SETTLED', label: 'Partial' },
                { id: 'SETTLED', label: 'Settled' },
                { id: 'OVERDUE', label: `Overdue ${overdueCount > 0 ? `(${overdueCount})` : ''}` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as FilterStatus)}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Action Button */}
        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-500 active:scale-98"
        >
          <Plus className="h-4 w-4" />
          <span>Record Loan to Friend</span>
        </button>
      </div>

      {/* ── LOANS CARDS GRID ── */}
      {isLoansLoading ? (
        <div className="py-12 text-center text-slate-500">Loading money lent records...</div>
      ) : filteredLoans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-500/10 text-teal-500 mb-3">
            <Users className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No loan records found</h3>
          <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
            {searchQuery || statusFilter !== 'ALL'
              ? 'No friends match the applied filters or search query.'
              : 'Keep track of money lent to friends, partial repayments, and settled accounts in one place.'}
          </p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Lend Money to Friend</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredLoans.map((loan) => {
            const principal = Number(loan.amount)
            const recovered = Number(loan.recovered_amount || 0)
            const remaining = Number(loan.remaining_amount || 0)
            const pct = principal > 0 ? Math.min(100, Math.round((recovered / principal) * 100)) : 0
            const today = new Date().toISOString().split('T')[0]
            const isOverdue = loan.due_date && loan.due_date < today && remaining > 0
            const isSettled = loan.status === 'SETTLED' || remaining <= 0

            // Get initials
            const initials = loan.person_name
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')
              .toUpperCase()

            return (
              <div
                key={loan.id}
                className="relative flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs transition hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md"
              >
                {/* Header */}
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-teal-600 to-indigo-600 text-sm font-black text-white shadow-xs">
                        {initials}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                          {loan.person_name}
                        </h4>
                        <div className="flex items-center gap-2 mt-0.5">
                          {loan.phone && (
                            <a
                              href={`tel:${loan.phone}`}
                              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-teal-500 transition"
                            >
                              <Phone className="h-3 w-3" />
                              <span>{loan.phone}</span>
                            </a>
                          )}
                          {loan.reason && (
                            <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-400">
                              {loan.reason}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <div>
                      {isSettled ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Settled
                        </span>
                      ) : isOverdue ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Overdue
                        </span>
                      ) : pct > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          <Clock className="h-3.5 w-3.5" />
                          {pct}% Repaid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                          <Clock className="h-3.5 w-3.5" />
                          Pending
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Financial Overview */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-center">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Lent
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                        <PrivateValue value={formatINR(principal)} mask="•••••" hideColor />
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Received
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <PrivateValue value={formatINR(recovered)} mask="•••••" hideColor />
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Balance
                      </div>
                      <div
                        className={`mt-0.5 text-xs font-black ${
                          remaining > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        <PrivateValue value={formatINR(remaining)} mask="•••••" hideColor />
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                      <span>Repayment Progress</span>
                      <span className="font-bold text-slate-700 dark:text-slate-300">{pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full transition-all duration-500 rounded-full ${
                          isSettled
                            ? 'bg-emerald-500'
                            : isOverdue
                            ? 'bg-rose-500'
                            : 'bg-teal-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Date information & notes */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <div className="flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-slate-400" />
                      <span>Lent: {loan.loan_date}</span>
                    </div>
                    {loan.due_date && (
                      <div
                        className={`flex items-center gap-1 font-medium ${
                          isOverdue ? 'text-rose-500 font-bold' : ''
                        }`}
                      >
                        <span>Due: {loan.due_date}</span>
                      </div>
                    )}
                  </div>

                  {loan.notes && (
                    <div className="mt-2 text-[11px] italic text-slate-500 dark:text-slate-400 line-clamp-2">
                      "{loan.notes}"
                    </div>
                  )}
                </div>

                {/* Card Actions Footer */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                  {/* Ledger / History button */}
                  <button
                    type="button"
                    onClick={() => setLedgerLoan(loan)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>
                      History {loan.repayments?.length ? `(${loan.repayments.length})` : ''}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {/* Record Repayment button */}
                    {!isSettled && (
                      <button
                        type="button"
                        onClick={() => handleOpenRepayment(loan)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Repayment</span>
                      </button>
                    )}

                    {/* Edit button */}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(loan)}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      title="Edit Loan Details"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>

                    {/* Delete button */}
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(loan.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition"
                      title="Delete Loan"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 1: CREATE / EDIT FRIEND LOAN ───────────────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {(isCreateOpen || editingLoan) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-500">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {editingLoan ? 'Edit Loan Details' : 'Lend Money to Friend'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Record money lent to track repayments and balances.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCreateOpen(false)
                  setEditingLoan(null)
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {actionError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-400">
                {actionError}
              </div>
            )}

            <form onSubmit={handleSubmitLoan} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Friend Name */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Friend / Borrower Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rahul Sharma, Anjali..."
                    value={loanForm.person_name}
                    onChange={(e) => setLoanForm({ ...loanForm, person_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                {/* Amount */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Amount Lent (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    min="1"
                    placeholder="e.g. 5000"
                    value={loanForm.amount}
                    onChange={(e) => setLoanForm({ ...loanForm, amount: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500 font-semibold"
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone / Contact (Optional)
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={loanForm.phone || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                {/* Lent Date */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Date Lent *
                  </label>
                  <input
                    type="date"
                    required
                    value={loanForm.loan_date}
                    onChange={(e) => setLoanForm({ ...loanForm, loan_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                {/* Due Date */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Expected Due Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={loanForm.due_date || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, due_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                {/* Purpose / Reason */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Reason / Purpose
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Travel tickets, Emergency hospital expense, Dinner split"
                    value={loanForm.reason || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, reason: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                {/* Notes */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Additional Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Add details, UPI transaction ref, etc."
                    value={loanForm.notes || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, notes: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500 resize-none"
                  />
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateOpen(false)
                    setEditingLoan(null)
                  }}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-500 disabled:opacity-50 transition"
                >
                  {isSubmitting ? 'Saving...' : editingLoan ? 'Update Loan' : 'Save Loan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 2: RECORD REPAYMENT ───────────────────────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {repaymentLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                  <ArrowDownLeft className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Record Repayment
                  </h3>
                  <p className="text-xs text-slate-500">
                    Received from {repaymentLoan.person_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRepaymentLoan(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Loan Context Card */}
            <div className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500">Original Lent</span>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatINR(Number(repaymentLoan.amount))}
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-rose-500">
                  Outstanding Balance
                </span>
                <div className="text-sm font-black text-rose-600 dark:text-rose-400">
                  {formatINR(Number(repaymentLoan.remaining_amount))}
                </div>
              </div>
            </div>

            {actionError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-400">
                {actionError}
              </div>
            )}

            <form onSubmit={handleSubmitRepayment} className="mt-4 space-y-4">
              {/* Amount input */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Repayment Amount (₹) *
                  </label>
                  {Number(repaymentLoan.remaining_amount) > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setQuickRepaymentAmount(Number(repaymentLoan.remaining_amount))
                      }
                      className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline"
                    >
                      Fill Full Balance ({formatINR(Number(repaymentLoan.remaining_amount))})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  step="any"
                  required
                  min="1"
                  max={Number(repaymentLoan.remaining_amount) * 1.5}
                  placeholder="e.g. 2000"
                  value={repaymentForm.amount}
                  onChange={(e) => setRepaymentForm({ ...repaymentForm, amount: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {/* Date */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Received Date *
                </label>
                <input
                  type="date"
                  required
                  value={repaymentForm.payment_date}
                  onChange={(e) =>
                    setRepaymentForm({ ...repaymentForm, payment_date: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {/* Notes / Payment Mode */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Payment Mode / Reference (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. GPay UPI, Cash, Bank Transfer"
                  value={repaymentForm.notes || ''}
                  onChange={(e) => setRepaymentForm({ ...repaymentForm, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRepaymentLoan(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50 transition"
                >
                  {isSubmitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 3: REPAYMENT LEDGER / TIMELINE ─────────────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {ledgerLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
                  <History className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Repayment Ledger
                  </h3>
                  <p className="text-xs text-slate-500">{ledgerLoan.person_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLedgerLoan(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Summary */}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-center">
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Lent</div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {formatINR(Number(ledgerLoan.amount))}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Recovered</div>
                <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  {formatINR(Number(ledgerLoan.recovered_amount))}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-500">Balance</div>
                <div className="text-xs font-black text-rose-600 dark:text-rose-400">
                  {formatINR(Number(ledgerLoan.remaining_amount))}
                </div>
              </div>
            </div>

            {/* Repayments list */}
            <div className="mt-5 space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {!ledgerLoan.repayments || ledgerLoan.repayments.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No repayments recorded for this loan yet.
                </div>
              ) : (
                ledgerLoan.repayments.map((rep, idx) => (
                  <div
                    key={rep.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 shadow-2xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 font-bold text-xs">
                        #{ledgerLoan.repayments.length - idx}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          +{formatINR(Number(rep.amount))}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <span>{rep.payment_date}</span>
                          {rep.notes && <span>• {rep.notes}</span>}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRepayment(ledgerLoan.id, rep.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition"
                      title="Delete repayment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <button
                type="button"
                onClick={() => {
                  const target = ledgerLoan
                  setLedgerLoan(null)
                  handleOpenRepayment(target)
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Repayment</span>
              </button>
              <button
                type="button"
                onClick={() => setLedgerLoan(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CONFIRM DELETE DIALOG ── */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xl">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 mb-3">
              <Trash2 className="h-5 w-5" />
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Delete Loan Record?</h4>
            <p className="mt-1 text-xs text-slate-500">
              This will permanently delete this loan record and all associated repayment ledger
              entries.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteLoan(deleteConfirmId)}
                className="rounded-xl bg-rose-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
