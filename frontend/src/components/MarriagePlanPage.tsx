import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarDays, MapPin, Pencil, Sparkles, Users } from 'lucide-react'
import { ApiError, createMarriageBudgetItem, type MarriagePlan, type MarriagePlanStatus } from '../lib/api'
import { categoryRows, type CategoryGroup } from '../lib/marriageBudget'
import { useFinancialGoalsQuery, useLiveHoldingPrices, useMarriagePlanQuery } from '../queries/hooks'
import { queryKeys } from '../queries/queryKeys'
import { secondaryButtonClass } from '../styles/buttonStyles'
import CategoryBoard from './marriage/CategoryBoard'
import { CategoryPanel, NewCategoryPanel } from './marriage/CategoryPanel'
import PlanForm from './marriage/PlanForm'
import PlanSummary from './marriage/PlanSummary'
import { CARD, Money, Problem, SidePanel, num, saveProblem } from './marriage/marriageUi'

const STATUS_LABEL: Record<MarriagePlanStatus, string> = {
  planning: 'Planning',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

const STARTER_SPLIT = [
  { category: 'catering', title: 'Food & catering', pct: 25 },
  { category: 'venue', title: 'Venue & hall', pct: 20 },
  { category: 'gold_jewelry', title: 'Gold & jewellery', pct: 20 },
  { category: 'outfits', title: 'Outfits & makeup', pct: 10 },
  { category: 'decor', title: 'Decorations', pct: 8 },
  { category: 'photography', title: 'Photos & video', pct: 7 },
  { category: 'gifts_favors', title: 'Invites & gifts', pct: 5 },
  { category: 'honeymoon', title: 'Honeymoon', pct: 5 },
]

type Panel = { kind: 'plan' } | { kind: 'category'; key: string } | { kind: 'new'; group: CategoryGroup } | null

function weddingDay(value: string | null): string {
  if (!value) return 'Set the date'
  const day = new Date(`${value}T00:00:00`)
  const label = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(day)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Math.round((day.getTime() - today.getTime()) / 86_400_000)
  if (days === 0) return `${label} · today`
  return days > 0 ? `${label} · ${days} ${days === 1 ? 'day' : 'days'} to go` : label
}

function Header({ plan, onEdit }: { plan: MarriagePlan; onEdit: () => void }) {
  const place = [plan.venue_name, plan.city].filter(Boolean).join(', ')
  const facts = [
    { icon: CalendarDays, text: weddingDay(plan.wedding_date), missing: !plan.wedding_date },
    { icon: Users, text: plan.guest_count ? `${plan.guest_count.toLocaleString('en-IN')} guests` : 'Add guests', missing: !plan.guest_count },
    { icon: MapPin, text: place || 'Add the venue', missing: !place },
  ]
  return (
    <header className="flex items-start justify-between gap-3 px-1">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{plan.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-500 dark:text-slate-400">
          {plan.status !== 'planning' ? <span className="font-semibold">{STATUS_LABEL[plan.status]}</span> : null}
          {facts.map(({ icon: Glyph, text, missing }) => (
            <button
              key={text}
              type="button"
              onClick={onEdit}
              className={`inline-flex items-center gap-1.5 rounded-lg py-1 hover:text-slate-900 dark:hover:text-white ${missing ? 'font-semibold text-teal-700 dark:text-teal-300' : ''}`}
            >
              <Glyph className="h-4 w-4 shrink-0" />
              {text}
            </button>
          ))}
        </div>
      </div>
      <button type="button" onClick={onEdit} className={`${secondaryButtonClass} shrink-0`}>
        <Pencil className="h-4 w-4" />
        Edit plan
      </button>
    </header>
  )
}

export default function MarriagePlanPage() {
  const queryClient = useQueryClient()
  // Stock-backed funding sources follow live prices.
  useLiveHoldingPrices()
  const { data: plan, isLoading, error: loadError, refetch } = useMarriagePlanQuery()
  const { data: goals = [] } = useFinancialGoalsQuery()
  const [panel, setPanel] = useState<Panel>(null)
  const [splitting, setSplitting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const refresh = async () => {
    await Promise.all(
      [queryKeys.marriagePlan, ['goals'], queryKeys.financialGoalsSummary, queryKeys.dashboardSummary, queryKeys.analyticsSummary]
        .map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    )
  }

  if (isLoading) return <div className={`${CARD} py-16 text-center text-sm text-slate-400`}>Loading your marriage plan…</div>

  if (loadError) {
    return (
      <div className={`${CARD} py-12 text-center`}>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">Could not load your marriage plan</p>
        <p className="mt-1 text-xs text-slate-500">{loadError instanceof ApiError ? loadError.message : 'Check your connection and try again.'}</p>
        <button type="button" onClick={() => void refetch()} className={`${secondaryButtonClass} mt-4`}>Try again</button>
      </div>
    )
  }

  if (!plan) {
    return (
      <div className={`${CARD} mx-auto max-w-xl`}>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Plan your wedding budget</h1>
        <p className="mb-6 mt-1 text-sm text-slate-500 dark:text-slate-400">Start with the total. You can add decorations, food, stay and more next.</p>
        <PlanForm plan={null} onSaved={refresh} />
      </div>
    )
  }

  const budget = num(plan.target_budget)
  const openRow = panel?.kind === 'category' ? categoryRows(plan).find((row) => row.key === panel.key) : undefined
  const close = () => setPanel(null)

  const splitForMe = async () => {
    setSplitting(true)
    setProblem(null)
    try {
      await Promise.all(
        STARTER_SPLIT.map((entry) =>
          createMarriageBudgetItem({
            category: entry.category,
            title: entry.title,
            allocated_amount: String(Math.round((budget * entry.pct) / 100)),
            spent_amount: '0',
            status: 'planned',
            linked_goal_id: null,
            notes: null,
          }),
        ),
      )
    } catch (error) {
      setProblem(saveProblem(error))
    } finally {
      await refresh()
      setSplitting(false)
    }
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1400px] space-y-7 pb-12 text-slate-900 dark:text-white">
      <Header plan={plan} onEdit={() => setPanel({ kind: 'plan' })} />
      <PlanSummary plan={plan} onEditPlan={() => setPanel({ kind: 'plan' })} />

      {plan.budget_items.length === 0 && budget > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-teal-500/10 px-5 py-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">Tap any category below to add an amount, or start with a suggested split.</p>
          <button type="button" onClick={() => void splitForMe()} disabled={splitting} className={secondaryButtonClass}>
            <Sparkles className="h-4 w-4 text-teal-500" />
            {splitting ? 'Splitting…' : <span>Split <Money value={budget} /> for me</span>}
          </button>
        </div>
      ) : null}
      <Problem text={problem} />

      <CategoryBoard
        plan={plan}
        onOpen={(key) => setPanel({ kind: 'category', key })}
        onNew={(group) => setPanel({ kind: 'new', group })}
      />

      {panel?.kind === 'plan' ? (
        <SidePanel title="Edit plan" onClose={close}>
          <PlanForm plan={plan} onSaved={async () => { await refresh(); close() }} />
        </SidePanel>
      ) : null}
      {panel?.kind === 'new' ? (
        <NewCategoryPanel plan={plan} group={panel.group} onChanged={refresh} onCreated={(key) => setPanel({ kind: 'category', key })} onClose={close} />
      ) : null}
      {openRow ? <CategoryPanel key={openRow.key} row={openRow} plan={plan} goals={goals} onChanged={refresh} onClose={close} /> : null}
    </div>
  )
}
