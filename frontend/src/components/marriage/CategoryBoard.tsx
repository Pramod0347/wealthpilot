import { useState } from 'react'
import { Plus } from 'lucide-react'
import type { MarriagePlan } from '../../lib/api'
import { CATEGORY_GROUPS, categoryRows, isHidden, type CategoryGroup, type CategoryRow } from '../../lib/marriageBudget'
import { CategoryIcon, Money, QUIET } from './marriageUi'

const TILE = 'flex min-h-36 w-full flex-col rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500'
const EMPTY = 'border-dashed border-slate-300 hover:border-teal-500 hover:bg-teal-500/5 dark:border-slate-700 dark:hover:border-teal-400'

function Tile({ row, onOpen }: { row: CategoryRow; onOpen: () => void }) {
  if (row.items.length === 0) {
    return (
      <button type="button" onClick={onOpen} className={`${TILE} ${EMPTY}`}>
        <CategoryIcon category={row} muted />
        <span className="mt-auto block break-words pt-3 text-sm font-medium text-slate-600 dark:text-slate-300">{row.label}</span>
        <span className="mt-0.5 block text-xs font-semibold text-teal-700 dark:text-teal-300">+ Add amount</span>
      </button>
    )
  }
  const paidShare = row.planned > 0 ? Math.min((row.paid / row.planned) * 100, 100) : 0
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`${TILE} border-slate-200 bg-white shadow-sm hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600`}
    >
      <CategoryIcon category={row} />
      <span className="mt-auto block break-words pt-3 text-sm font-medium text-slate-600 dark:text-slate-300">{row.label}</span>
      <span className="mt-0.5 block text-xl font-bold tracking-tight text-slate-900 dark:text-white"><Money value={row.planned} /></span>
      <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
        {row.paid > 0 ? <><Money value={row.paid} /> paid</> : row.items.length > 1 ? `${row.items.length} items` : 'Nothing paid yet'}
      </span>
      {row.paid > 0 ? (
        <span className="mt-2 block h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <span className="block h-full rounded-full" style={{ width: `${paidShare}%`, backgroundColor: row.color }} />
        </span>
      ) : null}
    </button>
  )
}

export default function CategoryBoard({ plan, onOpen, onNew }: {
  plan: MarriagePlan
  onOpen: (key: string) => void
  onNew: (group: CategoryGroup) => void
}) {
  const [showHidden, setShowHidden] = useState(false)
  const rows = categoryRows(plan)
  const hidden = rows.filter((row) => isHidden(row, plan.hidden_categories))

  return (
    <div className="space-y-8">
      {CATEGORY_GROUPS.map((group) => {
        const inGroup = rows.filter((row) => row.group === group.key && (showHidden || !hidden.includes(row)))
        const total = inGroup.reduce((sum, row) => sum + row.planned, 0)
        return (
          <section key={group.key}>
            <div className="mb-3 flex items-baseline justify-between gap-3 px-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">{group.label}</h2>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {total > 0 ? <><Money value={total} /> planned</> : 'Nothing planned yet'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {inGroup.map((row) => <Tile key={row.key} row={row} onOpen={() => onOpen(row.key)} />)}
              <button type="button" onClick={() => onNew(group.key)} className={`${TILE} ${EMPTY} items-center justify-center text-sm font-medium text-slate-500 dark:text-slate-400`}>
                <Plus className="mb-1.5 h-5 w-5" />
                New category
              </button>
            </div>
          </section>
        )
      })}
      {hidden.length > 0 ? (
        <button type="button" aria-pressed={showHidden} onClick={() => setShowHidden(!showHidden)} className={QUIET}>
          {showHidden ? 'Put hidden categories away' : `Show ${hidden.length} hidden ${hidden.length === 1 ? 'category' : 'categories'}`}
        </button>
      ) : null}
    </div>
  )
}
