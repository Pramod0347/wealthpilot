import { useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { formatINR } from '../../lib/format'
import {
  CATEGORY_STEP,
  averageWindowFor,
  buildPlan,
  categoryAverages,
  planMonthFor,
  predictedSpends,
  salaryAverage,
  shiftMonth,
  storageKey,
  summarize,
  toAmount,
  type SpendPlan,
} from '../../lib/spendPlanner'
import { useCashflowEntriesQuery } from '../../queries/hooks'
import PrivateValue from '../ui/PrivateValue'
import UpcomingSpends from './UpcomingSpends'
import { CARD, INPUT, LABEL, LINK, monthLabel, newId, readStored } from './plannerShared'

const money = (value: number) => formatINR(Math.round(value))

/** Predicted spends for a month, then the upcoming big spends. Kept only in this browser. */
export default function SpendPlanner() {
  const nextMonth = planMonthFor(new Date())
  const currentMonth = shiftMonth(nextMonth, -1)
  // A month planned earlier stays viewable once it has started.
  const [monthOptions] = useState(() => [
    ...(window.localStorage.getItem(storageKey(currentMonth)) ? [currentMonth] : []),
    nextMonth,
    shiftMonth(nextMonth, 1),
  ])

  return (
    <div className="space-y-6">
      {/* Upcoming mounts with the page, so old big items are moved before a month is re-saved. */}
      <MonthSpends months={monthOptions} initialMonth={nextMonth} />
      <UpcomingSpends currentMonth={currentMonth} />
    </div>
  )
}

function MonthSpends({ months, initialMonth }: { months: string[]; initialMonth: string }) {
  const [month, setMonth] = useState(initialMonth)
  const [editing, setEditing] = useState(false)
  const window6 = useMemo(() => averageWindowFor(new Date()), [])

  const entriesQuery = useCashflowEntriesQuery()
  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data])
  const averages = useMemo(() => categoryAverages(entries, window6), [entries, window6])
  const salary = useMemo(() => salaryAverage(entries, window6), [entries, window6])

  const [plan, setPlan] = useState<SpendPlan | null>(null)
  const ready = entriesQuery.isSuccess

  // Load this month's saved plan, or start from the averages.
  useEffect(() => {
    if (!ready) return
    setPlan(buildPlan(readStored(storageKey(month)), { month, averages, salary }))
  }, [ready, month, averages, salary])

  // Save every change straight away, under this month's key only.
  useEffect(() => {
    if (plan && plan.month === month) window.localStorage.setItem(storageKey(month), JSON.stringify(plan))
  }, [plan, month])

  if (entriesQuery.isError) {
    return <div className={CARD}><p className="text-sm text-rose-500">Could not load your cashflow history.</p></div>
  }
  if (!plan) {
    return <div className={CARD}><p className="text-sm text-slate-400">Loading your spends…</p></div>
  }

  const update = (change: (draft: SpendPlan) => void) =>
    setPlan((current) => {
      if (!current) return current
      const draft: SpendPlan = structuredClone(current)
      change(draft)
      return draft
    })

  const summary = summarize(plan)

  const reset = () => {
    if (!window.confirm(`Clear your ${monthLabel(month)} amounts and start again from your averages?`)) return
    window.localStorage.removeItem(storageKey(month))
    setPlan(buildPlan(null, { month, averages, salary }))
  }

  const spends = predictedSpends(plan)
  const usedPct = plan.salary > 0 ? Math.min((summary.total / plan.salary) * 100, 100) : summary.total > 0 ? 100 : 0
  const over = summary.left < 0
  const amountInput = [INPUT, 'w-24 bg-white py-1.5 font-mono dark:bg-slate-900'].join(' ')

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className={LABEL}>Predicted spends</div>
          <div className="mt-2 flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800">
            {months.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => { setPlan(null); setEditing(false); setMonth(option) }}
                className={[
                  'rounded-lg px-3 py-1.5 text-xs font-semibold',
                  option === month ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white' : 'text-slate-500',
                ].join(' ')}
              >
                {monthLabel(option)}
              </button>
            ))}
          </div>
        </div>
        <div className="text-right">
          <div className={LABEL}>{over ? 'Over salary by' : 'Left from salary'}</div>
          <div
            className={[
              'mt-1 font-mono text-2xl font-bold',
              over ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400',
            ].join(' ')}
          >
            <PrivateValue value={money(Math.abs(summary.left))} hideColor />
          </div>
        </div>
      </div>

      {/* One bar: how much of the salary the predicted spends take. */}
      <div className="mt-4">
        <div className="flex h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className={over ? 'bg-rose-500' : 'bg-teal-500'} style={{ width: `${usedPct}%` }} />
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400">
          Spends <PrivateValue value={money(summary.total)} hideColor /> of <PrivateValue value={money(plan.salary)} hideColor /> salary
        </p>
      </div>

      <div className="mt-5 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
        <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
          {editing ? 'Set your amounts' : `${spends.length} categories, for reference`}
        </div>
        {editing ? null : (
          <button type="button" onClick={() => setEditing(true)} className={LINK}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={(e) => { e.preventDefault(); setEditing(false) }} className="mt-3">
          <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 dark:bg-slate-800/50 dark:text-slate-200">
            Salary this month
            <input
              type="number"
              min="0"
              step="500"
              value={plan.salary || ''}
              placeholder="0"
              onChange={(e) => update((d) => { d.salary = toAmount(e.target.value) })}
              className={[amountInput, 'w-32 font-bold'].join(' ')}
            />
          </label>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {averages.map(({ category }) => {
              const item = plan.categories[category]
              if (!item) return null
              return (
                <li
                  key={category}
                  className={[
                    'flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/50',
                    item.enabled ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400',
                  ].join(' ')}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) => update((d) => { d.categories[category].enabled = e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600"
                    />
                    <span className="truncate">{category}</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step={CATEGORY_STEP}
                    disabled={!item.enabled}
                    aria-label={`Amount for ${category}`}
                    value={item.amount || ''}
                    placeholder="0"
                    onChange={(e) => update((d) => { d.categories[category].amount = toAmount(e.target.value) })}
                    className={[amountInput, 'disabled:opacity-40'].join(' ')}
                  />
                </li>
              )
            })}
            {plan.extraCategories.map((extra) => (
              <li key={extra.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/50">
                <input
                  aria-label="Category name"
                  placeholder="New category"
                  value={extra.name}
                  onChange={(e) => update((d) => { d.extraCategories.find((x) => x.id === extra.id)!.name = e.target.value })}
                  className={[INPUT, 'min-w-0 flex-1 bg-white py-1.5 dark:bg-slate-900'].join(' ')}
                />
                <input
                  type="number"
                  min="0"
                  step={CATEGORY_STEP}
                  aria-label={`Amount for ${extra.name || 'new category'}`}
                  value={extra.amount || ''}
                  placeholder="0"
                  onChange={(e) => update((d) => { d.extraCategories.find((x) => x.id === extra.id)!.amount = toAmount(e.target.value) })}
                  className={amountInput}
                />
                <button
                  type="button"
                  aria-label={`Remove ${extra.name || 'new category'}`}
                  onClick={() => update((d) => { d.extraCategories = d.extraCategories.filter((x) => x.id !== extra.id) })}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => update((d) => { d.extraCategories.push({ id: newId(), name: '', amount: 0 }) })} className={LINK}>
              <Plus className="h-3.5 w-3.5" />
              Add a category
            </button>
            <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-rose-500">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to averages
            </button>
            <button type="submit" className="ml-auto rounded-lg bg-teal-600 px-4 py-1.5 text-[11px] font-bold text-white hover:bg-teal-500">
              Save
            </button>
          </div>
        </form>
      ) : spends.length === 0 ? (
        <p className="mt-3 text-xs text-slate-400">No spends set for this month. Use Edit to add them.</p>
      ) : (
        <ul className="mt-3 grid gap-x-10 gap-y-2 text-xs text-slate-500 sm:grid-cols-2 lg:grid-cols-3 dark:text-slate-400">
          {spends.map((spend, index) => (
            <li key={`${spend.name}-${index}`} className="flex justify-between gap-3">
              <span className="truncate">{spend.name}</span>
              <span className="font-mono">
                <PrivateValue value={money(spend.amount)} hideColor />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
