import { useState, type FormEvent, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  createGoalForMarriageBudgetItem,
  createMarriageBudgetItem,
  deleteMarriageBudgetItem,
  updateMarriageBudgetItem,
  updateMarriagePlan,
  type FinancialGoal,
  type MarriageBudgetItem,
  type MarriageBudgetStatus,
  type MarriagePlan,
} from '../../lib/api'
import { CATEGORY_GROUPS, allCategories, categoryNameProblem, newCategoryKey, type CategoryGroup, type CategoryRow } from '../../lib/marriageBudget'
import { primaryButtonClass } from '../../styles/buttonStyles'
import { CategoryIcon, Field, INPUT, Money, Problem, QUIET, SidePanel, num, saveProblem } from './marriageUi'

const STATUS: Array<{ value: MarriageBudgetStatus; label: string }> = [
  { value: 'planned', label: 'Planned' },
  { value: 'booked', label: 'Booked' },
  { value: 'partial', label: 'Partly paid' },
  { value: 'paid', label: 'Paid' },
]
const statusLabel = (status: MarriageBudgetStatus) => STATUS.find((option) => option.value === status)?.label ?? status

/** Runs one save at a time and keeps its error message. */
function useSave() {
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setSaving(true)
    setProblem(null)
    try {
      await action()
      return true
    } catch (error) {
      setProblem(saveProblem(error))
      return false
    } finally {
      setSaving(false)
    }
  }
  return { saving, problem, setProblem, run }
}

function RupeeInput({ value, onChange, label, required = false }: {
  value: string
  onChange: (value: string) => void
  label: string
  required?: boolean
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
      <input
        type="number"
        inputMode="decimal"
        min={required ? '1' : '0'}
        step="0.01"
        required={required}
        aria-label={label}
        placeholder="0"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${INPUT} pl-7 font-semibold`}
      />
    </div>
  )
}

function AddItem({ row, onChanged }: { row: CategoryRow; onChanged: () => Promise<void> }) {
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const { saving, problem, run } = useSave()
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const saved = await run(async () => {
      await createMarriageBudgetItem({
        category: row.key,
        title: title.trim() || row.label,
        allocated_amount: amount,
        spent_amount: '0',
        status: 'planned',
        linked_goal_id: null,
        notes: null,
      })
      await onChanged()
    })
    if (saved) {
      setTitle('')
      setAmount('')
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-900">
      <h3 className="text-sm font-semibold">{row.items.length === 0 ? 'Add an amount' : 'Add another item'}</h3>
      <Field label="What is it for? (optional)">
        <input
          maxLength={160}
          autoFocus={row.items.length === 0}
          aria-label="Item name"
          placeholder={row.own ? '' : `e.g. ${row.hint}`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className={INPUT}
        />
      </Field>
      <Field label="Amount">
        <RupeeInput required label="Amount" value={amount} onChange={setAmount} />
      </Field>
      <Problem text={problem} />
      <button type="submit" disabled={saving} className={`${primaryButtonClass} w-full justify-center`}>{saving ? 'Adding…' : 'Add'}</button>
    </form>
  )
}

function ItemEditor({ item, plan, goals, onChanged, onClose }: {
  item: MarriageBudgetItem
  plan: MarriagePlan
  goals: FinancialGoal[]
  onChanged: () => Promise<void>
  onClose: () => void
}) {
  const [title, setTitle] = useState(item.title)
  const [amount, setAmount] = useState(String(num(item.allocated_amount)))
  const [paid, setPaid] = useState(String(num(item.spent_amount)))
  const [status, setStatus] = useState(item.status)
  const [category, setCategory] = useState(item.category)
  const [goal, setGoal] = useState(item.linked_goal_id === null ? '' : String(item.linked_goal_id))
  const [notes, setNotes] = useState(item.notes ?? '')
  const [confirming, setConfirming] = useState(false)
  const { saving, problem, run } = useSave()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const saved = await run(async () => {
      await updateMarriageBudgetItem(item.id, {
        title: title.trim(),
        allocated_amount: amount || '0',
        spent_amount: paid || '0',
        status,
        category,
        linked_goal_id: goal === '' || goal === 'new' ? null : Number(goal),
        notes: notes.trim() || null,
      })
      if (goal === 'new') await createGoalForMarriageBudgetItem(item.id)
      await onChanged()
    })
    if (saved) onClose()
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl bg-slate-50 p-4 dark:bg-slate-900">
      <Field label="Name">
        <input required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} className={INPUT} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount"><RupeeInput label="Amount" value={amount} onChange={setAmount} /></Field>
        <Field label="Paid so far"><RupeeInput label="Paid so far" value={paid} onChange={setPaid} /></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">Status</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STATUS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={status === option.value}
              onClick={() => setStatus(option.value)}
              className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-colors ${
                status === option.value
                  ? 'border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300'
                  : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>
      <Field label="Category">
        <select value={category} onChange={(event) => setCategory(event.target.value)} className={INPUT}>
          {CATEGORY_GROUPS.map((group) => (
            <optgroup key={group.key} label={group.label}>
              {allCategories(plan).filter((option) => option.group === group.key).map((option) => (
                <option key={option.key} value={option.key}>{option.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label="Financial goal">
        <select value={goal} onChange={(event) => setGoal(event.target.value)} className={INPUT}>
          <option value="">Not linked</option>
          {item.linked_goal_id === null ? <option value="new">Create a new goal for this</option> : null}
          {goals.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      </Field>
      <Field label="Notes">
        <textarea rows={2} placeholder="Vendor, advance paid, due date" value={notes} onChange={(event) => setNotes(event.target.value)} className={INPUT} />
      </Field>
      <Problem text={problem} />
      <div className="flex items-center gap-2">
        <button type="submit" disabled={saving} className={primaryButtonClass}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={onClose} className={QUIET}>Cancel</button>
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            if (!confirming) return setConfirming(true)
            void run(async () => {
              await deleteMarriageBudgetItem(item.id)
              await onChanged()
            })
          }}
          className={`ml-auto rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400 ${confirming ? 'bg-rose-500/10' : ''}`}
        >
          {confirming ? 'Tap again to remove' : 'Remove'}
        </button>
      </div>
    </form>
  )
}

function NameForm({ initial = '', button, problemWith, onSave, extra }: {
  initial?: string
  button: string
  problemWith: (name: string) => string | null
  onSave: (name: string) => Promise<void>
  extra?: ReactNode
}) {
  const [name, setName] = useState(initial)
  const { saving, problem, setProblem, run } = useSave()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const issue = problemWith(name)
    if (issue) return setProblem(issue)
    void run(() => onSave(name.trim()))
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Category name">
        <input autoFocus maxLength={40} aria-label="Category name" placeholder="e.g. Mehendi, Haldi" value={name} onChange={(event) => setName(event.target.value)} className={INPUT} />
      </Field>
      <Problem text={problem} />
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={primaryButtonClass}>{saving ? 'Saving…' : button}</button>
        {extra}
      </div>
    </form>
  )
}

export function NewCategoryPanel({ plan, group, onChanged, onCreated, onClose }: {
  plan: MarriagePlan
  group: CategoryGroup
  onChanged: () => Promise<void>
  onCreated: (key: string) => void
  onClose: () => void
}) {
  return (
    <SidePanel title="New category" onClose={onClose}>
      <NameForm
        button="Create"
        problemWith={(name) => categoryNameProblem(name, plan)}
        onSave={async (label) => {
          const key = newCategoryKey(plan)
          await updateMarriagePlan({ custom_categories: [...plan.custom_categories, { key, label, group }] })
          await onChanged()
          onCreated(key)
        }}
      />
    </SidePanel>
  )
}

export function CategoryPanel({ row, plan, goals, onChanged, onClose }: {
  row: CategoryRow
  plan: MarriagePlan
  goals: FinancialGoal[]
  onChanged: () => Promise<void>
  onClose: () => void
}) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [renaming, setRenaming] = useState(false)
  const { saving, problem, run } = useSave()
  const empty = row.items.length === 0
  const isPutAway = plan.hidden_categories.includes(row.key)
  const own = plan.custom_categories

  const changePlan = async (changes: Parameters<typeof updateMarriagePlan>[0]) => {
    if (await run(async () => { await updateMarriagePlan(changes); await onChanged() })) onClose()
  }

  return (
    <SidePanel
      title={row.label}
      icon={<CategoryIcon category={row} />}
      aside={empty ? null : <span className="text-lg font-bold"><Money value={row.planned} /></span>}
      onClose={onClose}
    >
      <div className="space-y-5">
        {empty ? null : (
          <ul className="space-y-2">
            {row.items.map((item) => (
              <li key={item.id}>
                {editingId === item.id ? (
                  <ItemEditor item={item} plan={plan} goals={goals} onChanged={onChanged} onClose={() => setEditingId(null)} />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingId(item.id)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3 text-left transition-colors hover:border-slate-400 dark:border-slate-800 dark:hover:border-slate-600"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium">{item.title}</span>
                      <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                        {statusLabel(item.status)}
                        {num(item.spent_amount) > 0 ? <> · <Money value={num(item.spent_amount)} /> paid</> : null}
                        {item.linked_goal_name ? ` · Goal: ${item.linked_goal_name}` : null}
                      </span>
                      {item.notes ? <span className="mt-0.5 block break-words text-xs text-slate-400">{item.notes}</span> : null}
                    </span>
                    <span className="shrink-0 text-sm font-semibold"><Money value={num(item.allocated_amount)} /></span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {editingId !== null && row.items.some((item) => item.id === editingId) ? null : <AddItem row={row} onChanged={onChanged} />}

        <Problem text={problem} />
        {renaming ? (
          <NameForm
            initial={row.label}
            button="Rename"
            problemWith={(name) => categoryNameProblem(name, plan, row.key)}
            onSave={async (label) => {
              await updateMarriagePlan({ custom_categories: own.map((category) => (category.key === row.key ? { ...category, label } : category)) })
              await onChanged()
              setRenaming(false)
            }}
            extra={<button type="button" onClick={() => setRenaming(false)} className={QUIET}>Cancel</button>}
          />
        ) : (
          <div className="flex flex-wrap gap-1">
            {row.own ? <button type="button" onClick={() => setRenaming(true)} className={QUIET}>Rename category</button> : null}
            {empty && row.own ? (
              <button type="button" disabled={saving} onClick={() => void changePlan({ custom_categories: own.filter((category) => category.key !== row.key) })} className={QUIET}>
                Delete category
              </button>
            ) : null}
            {empty && !row.own ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void changePlan({
                  hidden_categories: isPutAway ? plan.hidden_categories.filter((key) => key !== row.key) : [...plan.hidden_categories, row.key],
                })}
                className={QUIET}
              >
                {isPutAway ? 'Always show this category' : "I don't need this, hide it"}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </SidePanel>
  )
}
