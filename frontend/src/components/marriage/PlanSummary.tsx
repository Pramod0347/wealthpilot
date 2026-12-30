import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { MarriagePlan } from '../../lib/api'
import { categoryRows } from '../../lib/marriageBudget'
import { CARD, Money, num } from './marriageUi'

type Part = { key: string; label: string; value: number; color: string }

function Bar({ parts, total }: { parts: Part[]; total: number }) {
  // When the parts add up to more than the total, they share the full width.
  const scale = Math.max(total, parts.reduce((sum, part) => sum + part.value, 0))
  return (
    <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      {parts.filter((part) => part.value > 0).map((part) => (
        <div key={part.key} title={part.label} style={{ width: `${scale > 0 ? (part.value / scale) * 100 : 0}%`, backgroundColor: part.color }} />
      ))}
    </div>
  )
}

function Headline({ title, value, total }: { title: string; value: number; total: number }) {
  return (
    <>
      <h2 className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</h2>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white"><Money value={value} /></span>
        <span className="text-sm text-slate-400">of <Money value={total} /></span>
      </p>
    </>
  )
}

function Sources({ plan }: { plan: MarriagePlan }) {
  return (
    <ul className="mt-2 space-y-2.5 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-800/40">
      {plan.funding_sources.map((source) => {
        const counted = num(source.counted_amount)
        const live = num(source.live_value)
        return (
          <li key={source.id} className="text-xs">
            <div className="flex items-baseline justify-between gap-3">
              <span className={`min-w-0 break-words ${source.missing ? 'text-rose-500' : 'text-slate-700 dark:text-slate-200'}`}>{source.label}</span>
              <span className="shrink-0 font-semibold"><Money value={counted} /></span>
            </div>
            {source.missing ? (
              <p className="mt-0.5 text-[11px] text-slate-400">This account no longer exists, so it counts as ₹0.</p>
            ) : counted < live ? (
              <p className="mt-0.5 text-[11px] text-slate-400">Part of <Money value={live} /></p>
            ) : null}
            {source.shared_with_goals.length > 0 ? (
              <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">Also counted in goal: {source.shared_with_goals.join(', ')}</p>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

export default function PlanSummary({ plan, onEditPlan }: { plan: MarriagePlan; onEditPlan: () => void }) {
  const [showAccounts, setShowAccounts] = useState(false)
  const budget = num(plan.target_budget)
  const father = num(plan.father_contribution)
  const mine = num(plan.my_contribution)
  const ready = father + mine
  const planned = num(plan.allocated_total)
  const left = budget - planned
  const paid = num(plan.spent_total)

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className={CARD}>
        <Headline title="Money ready" value={ready} total={budget} />
        <Bar
          total={budget}
          parts={[
            { key: 'father', label: 'Father', value: father, color: '#0d9488' },
            { key: 'me', label: 'You', value: mine, color: '#5eead4' },
          ]}
        />
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
            <dt className="text-slate-500 dark:text-slate-400">Father</dt>
            <dd className="ml-auto font-semibold"><Money value={father} /></dd>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-300" />
            <dt className="text-slate-500 dark:text-slate-400">You</dt>
            {plan.funding_sources.length > 0 ? (
              <button
                type="button"
                aria-expanded={showAccounts}
                onClick={() => setShowAccounts(!showAccounts)}
                className="inline-flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-500/10 dark:text-teal-300"
              >
                {plan.funding_sources.length} {plan.funding_sources.length === 1 ? 'account' : 'accounts'}
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showAccounts ? 'rotate-180' : ''}`} />
              </button>
            ) : (
              <button type="button" onClick={onEditPlan} className="rounded-lg px-1.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-500/10 dark:text-teal-300">
                Pick accounts
              </button>
            )}
            <dd className="ml-auto font-semibold"><Money value={mine} /></dd>
          </div>
        </dl>
        {showAccounts ? <Sources plan={plan} /> : null}
        <p className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {ready >= budget ? 'Your full budget is covered.' : <><b className="font-semibold text-slate-900 dark:text-white"><Money value={budget - ready} /></b> still to arrange</>}
        </p>
      </section>

      <section className={`${CARD} flex flex-col`}>
        <Headline title="Spending planned" value={planned} total={budget} />
        <Bar
          total={budget}
          parts={categoryRows(plan).map((row) => ({ key: row.key, label: row.label, value: row.planned, color: row.color }))}
        />
        <dl className="mb-4 mt-4 space-y-2 text-sm">
          <div className="flex items-center py-1">
            <dt className="text-slate-500 dark:text-slate-400">Already paid</dt>
            <dd className="ml-auto font-semibold"><Money value={paid} /></dd>
          </div>
          <div className="flex items-center">
            <dt className="text-slate-500 dark:text-slate-400">Planned, not paid yet</dt>
            <dd className="ml-auto font-semibold"><Money value={Math.max(planned - paid, 0)} /></dd>
          </div>
        </dl>
        <p className="mt-auto border-t border-slate-100 pt-3 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {left < 0 ? (
            <span className="font-semibold text-rose-600 dark:text-rose-400">Over your budget by <Money value={-left} /></span>
          ) : (
            <><b className="font-semibold text-slate-900 dark:text-white"><Money value={left} /></b> left to plan</>
          )}
        </p>
      </section>
    </div>
  )
}
