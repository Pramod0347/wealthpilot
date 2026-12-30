import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, CalendarClock, Check, Plus, Trash2, Undo2 } from 'lucide-react'
import { formatINR } from '../../lib/format'
import {
  PLAN_KEY_PREFIX,
  UPCOMING_SLIDER_MAX,
  UPCOMING_SLIDER_STEP,
  UPCOMING_STORAGE_KEY,
  buildUpcoming,
  suggestedUpcoming,
  toAmount,
  upcomingTotals,
  type Upcoming,
  type UpcomingSpend,
} from '../../lib/spendPlanner'
import { useCreditCardBillsQuery, useCreditCardsQuery, useFinancialGoalsQuery } from '../../queries/hooks'
import PrivateValue from '../ui/PrivateValue'
import { CARD, INPUT, LABEL, LINK, newId, readStored } from './plannerShared'

const SIDES = [
  {
    kind: 'income',
    title: 'Coming in',
    add: 'Add income',
    empty: 'No big income yet.',
    placeholder: 'e.g. Bonus, freelance payment',
    done: 'received',
    Icon: ArrowUpRight,
    tone: 'text-emerald-600 dark:text-emerald-400',
    bar: 'bg-emerald-500',
    slider: 'accent-emerald-500',
  },
  {
    kind: 'spend',
    title: 'Going out',
    add: 'Add spend',
    empty: 'No big spends yet.',
    placeholder: 'e.g. Bike insurance',
    done: 'paid',
    Icon: ArrowDownRight,
    tone: 'text-rose-600 dark:text-rose-400',
    bar: 'bg-rose-500',
    slider: 'accent-rose-500',
  },
] as const

type Side = (typeof SIDES)[number]

const money = (value: number) => formatINR(Math.round(value))

/** Read once, before any month plan is re-saved, so old big items can't be lost. */
function loadUpcoming(): Upcoming {
  const legacy = Object.keys(window.localStorage)
    .filter((key) => key.startsWith(PLAN_KEY_PREFIX))
    .sort()
    .map(readStored)
  const upcoming = buildUpcoming(readStored(UPCOMING_STORAGE_KEY), legacy)
  window.localStorage.setItem(UPCOMING_STORAGE_KEY, JSON.stringify(upcoming))
  return upcoming
}

/** Big income and spends still to come. Independent of any month, and in no month's total. */
export default function UpcomingSpends({ currentMonth }: { currentMonth: string }) {
  const [upcoming, setUpcoming] = useState<Upcoming>(loadUpcoming)
  // Rows are read-only until tapped; one is open for editing at a time.
  const [editingId, setEditingId] = useState<string | null>(null)
  const goalsQuery = useFinancialGoalsQuery()
  const cardsQuery = useCreditCardsQuery()
  const billsQuery = useCreditCardBillsQuery({ fromDate: `${currentMonth}-01` })

  useEffect(() => {
    window.localStorage.setItem(UPCOMING_STORAGE_KEY, JSON.stringify(upcoming))
  }, [upcoming])

  const suggestions = useMemo(() => {
    const cardNames = Object.fromEntries((cardsQuery.data ?? []).map((card) => [card.id, card.card_name]))
    return suggestedUpcoming(billsQuery.data ?? [], goalsQuery.data ?? [], currentMonth, cardNames)
  }, [billsQuery.data, goalsQuery.data, cardsQuery.data, currentMonth])

  const unadded = suggestions.filter((item) => !upcoming.items.some((existing) => existing.id === item.id))
  const done = upcoming.items.filter((item) => item.done)
  const totals = upcomingTotals(upcoming.items)
  const coveredPct = totals.spends > 0 ? Math.min((totals.income / totals.spends) * 100, 100) : totals.income > 0 ? 100 : 0

  const change = (id: string, patch: Partial<UpcomingSpend>) =>
    setUpcoming((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) }))
  const remove = (id: string) =>
    setUpcoming((current) => ({ ...current, items: current.items.filter((item) => item.id !== id) }))
  const add = (kind: UpcomingSpend['kind']) => {
    const id = newId()
    setUpcoming((current) => ({ ...current, items: [...current.items, { id, name: '', amount: 0, kind, done: false }] }))
    setEditingId(id)
  }

  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className={LABEL}>Upcoming big money</div>
          <p className="mt-1 text-[11px] text-slate-400">Tracked on its own. Not added to any month.</p>
        </div>
        <div className="text-right">
          <div className={LABEL}>{totals.left < 0 ? 'Still needed' : 'Left to spend'}</div>
          <div
            className={[
              'mt-1 font-mono text-2xl font-bold',
              totals.left < 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400',
            ].join(' ')}
          >
            <PrivateValue value={money(Math.abs(totals.left))} hideColor />
          </div>
        </div>
      </div>

      {/* One bar: how much of the big spends the big income covers. */}
      {totals.income > 0 || totals.spends > 0 ? (
        <div className="mt-4">
          <div className="flex h-2 overflow-hidden rounded-full bg-rose-500/25">
            <div className="bg-emerald-500" style={{ width: `${coveredPct}%` }} />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">
            {totals.spends > 0
              ? `Big income covers ${Math.round(coveredPct)}% of your big spends`
              : 'No big spends against this income yet'}
          </p>
        </div>
      ) : null}

      {upcoming.billsDecision === 'unanswered' && unadded.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-sky-700 dark:text-sky-300">
          <CalendarClock className="h-4 w-4 shrink-0" />
          <span className="flex-1">
            {unadded.length === 1
              ? '1 card bill or EMI payment is coming up. Add it?'
              : `${unadded.length} card bill and EMI payments are coming up. Add them?`}
          </span>
          <button
            type="button"
            onClick={() => setUpcoming((current) => ({ ...current, items: [...current.items, ...unadded], billsDecision: 'shown' }))}
            className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white"
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => setUpcoming((current) => ({ ...current, billsDecision: 'dismissed' }))}
            className="font-semibold"
          >
            Not now
          </button>
        </div>
      ) : null}

      <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-2">
        {SIDES.map((side) => {
          const items = upcoming.items.filter((item) => !item.done && item.kind === side.kind)
          const largest = Math.max(...items.map((item) => item.amount), 1)
          return (
            <div key={side.kind}>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <div className={['flex items-center gap-1.5 text-xs font-bold', side.tone].join(' ')}>
                  <side.Icon className="h-4 w-4" />
                  {side.title}
                </div>
                <div className={['font-mono text-sm font-bold', side.tone].join(' ')}>
                  <PrivateValue value={money(side.kind === 'income' ? totals.income : totals.spends)} hideColor />
                </div>
              </div>
              <ul>
                {items.map((item) =>
                  item.id === editingId ? (
                    <EditRow
                      key={item.id}
                      item={item}
                      side={side}
                      onChange={(patch) => change(item.id, patch)}
                      onRemove={() => remove(item.id)}
                      onClose={() => setEditingId(null)}
                    />
                  ) : (
                    <Row
                      key={item.id}
                      item={item}
                      side={side}
                      sharePct={(item.amount / largest) * 100}
                      onEdit={() => setEditingId(item.id)}
                      onDone={() => change(item.id, { done: true })}
                    />
                  ),
                )}
              </ul>
              {items.length === 0 ? <p className="mt-3 text-xs text-slate-400">{side.empty}</p> : null}
              <button type="button" onClick={() => add(side.kind)} className={[LINK, 'mt-3'].join(' ')}>
                <Plus className="h-3.5 w-3.5" />
                {side.add}
              </button>
            </div>
          )
        })}
      </div>

      {done.length > 0 ? (
        <details className="mt-6 text-xs text-slate-400">
          <summary className="cursor-pointer">Completed ({done.length})</summary>
          <ul className="mt-2 space-y-1.5">
            {done.map((item) => (
              <li key={item.id} className="flex items-center gap-3">
                <span className="flex-1 line-through">{item.name || 'Unnamed'}</span>
                <span>{item.kind === 'income' ? 'received' : 'paid'}</span>
                <PrivateValue value={money(item.amount)} hideColor />
                <button type="button" aria-label={`Undo ${item.name || 'item'}`} title="Bring back" onClick={() => change(item.id, { done: false })}>
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button type="button" aria-label={`Remove ${item.name || 'item'}`} title="Remove" onClick={() => remove(item.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}

/** A read-only line: tick circle, name, amount, and a thin bar showing its size. Tap to edit. */
function Row({
  item,
  side,
  sharePct,
  onEdit,
  onDone,
}: {
  item: UpcomingSpend
  side: Side
  sharePct: number
  onEdit: () => void
  onDone: () => void
}) {
  const label = item.name || 'Unnamed'
  return (
    <li className="flex items-center gap-3 border-b border-slate-100 py-3 last:border-b-0 dark:border-slate-800">
      <button
        type="button"
        aria-label={`Mark ${label} as ${side.done}`}
        title={`Mark as ${side.done}`}
        onClick={onDone}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-slate-300 text-transparent transition hover:border-emerald-500 hover:text-emerald-500 dark:border-slate-600"
      >
        <Check className="h-3 w-3" />
      </button>
      <button type="button" onClick={onEdit} title="Edit" className="min-w-0 flex-1 text-left">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</span>
          <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
            <PrivateValue value={money(item.amount)} hideColor />
          </span>
        </div>
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className={['h-full rounded-full opacity-70', side.bar].join(' ')} style={{ width: `${sharePct}%` }} />
        </div>
      </button>
    </li>
  )
}

/** The one open row: name, amount box and slider. Changes save as you type; Enter closes. */
function EditRow({
  item,
  side,
  onChange,
  onRemove,
  onClose,
}: {
  item: UpcomingSpend
  side: Side
  onChange: (patch: Partial<UpcomingSpend>) => void
  onRemove: () => void
  onClose: () => void
}) {
  const label = item.name || 'item'
  // A typed amount above the default range stretches the slider instead of clipping.
  const sliderMax = Math.max(UPCOMING_SLIDER_MAX, Math.ceil(item.amount / UPCOMING_SLIDER_STEP) * UPCOMING_SLIDER_STEP)

  return (
    <li className="my-2 rounded-2xl border border-teal-500/40 bg-slate-50 p-3 dark:bg-slate-800/50">
      <form onSubmit={(e) => { e.preventDefault(); onClose() }}>
        <div className="flex items-center gap-2">
          <input
            autoFocus
            aria-label="Name"
            placeholder={side.placeholder}
            value={item.name}
            onChange={(e) => onChange({ name: e.target.value })}
            className={[INPUT, 'min-w-0 flex-1 bg-white font-semibold dark:bg-slate-900'].join(' ')}
          />
          <span className="text-xs text-slate-400">₹</span>
          <input
            type="number"
            min="0"
            step={UPCOMING_SLIDER_STEP}
            aria-label={`Amount for ${label}`}
            placeholder="0"
            value={item.amount || ''}
            onChange={(e) => onChange({ amount: toAmount(e.target.value) })}
            className={[INPUT, 'w-28 bg-white font-mono font-bold dark:bg-slate-900'].join(' ')}
          />
        </div>
        <input
          type="range"
          min={0}
          max={sliderMax}
          step={UPCOMING_SLIDER_STEP}
          aria-label={`Amount for ${label} (slider)`}
          value={item.amount}
          onChange={(e) => onChange({ amount: toAmount(e.target.value) })}
          className={['mt-3 h-1.5 w-full cursor-pointer', side.slider].join(' ')}
        />
        <div className="mt-3 flex items-center justify-between">
          <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-rose-500">
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
          <button type="submit" className="rounded-lg bg-teal-600 px-4 py-1.5 text-[11px] font-bold text-white hover:bg-teal-500">
            Save
          </button>
        </div>
      </form>
    </li>
  )
}
