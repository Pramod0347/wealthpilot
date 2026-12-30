import { useState, type FormEvent, type ReactNode } from 'react'
import { createMarriagePlan, updateMarriagePlan, type MarriagePlan, type MarriagePlanPayload, type MarriagePlanStatus } from '../../lib/api'
import { primaryButtonClass } from '../../styles/buttonStyles'
import FundingSourcesPicker from './FundingSourcesPicker'
import { Field, INPUT, Problem, num, saveProblem } from './marriageUi'

function startingValues(plan: MarriagePlan | null): MarriagePlanPayload {
  return {
    name: plan?.name ?? 'Our Marriage',
    wedding_date: plan?.wedding_date ?? '',
    target_budget: plan ? String(num(plan.target_budget)) : '',
    father_contribution: plan ? String(num(plan.father_contribution)) : '',
    funding_sources: (plan?.funding_sources ?? []).map((source) => ({
      source_type: source.source_type,
      source_id: source.source_id,
      mode: source.mode,
      fixed_amount: source.fixed_amount === null ? null : String(source.fixed_amount),
    })),
    guest_count: plan?.guest_count ?? null,
    venue_name: plan?.venue_name ?? '',
    city: plan?.city ?? '',
    status: plan?.status ?? 'planning',
    notes: plan?.notes ?? '',
  }
}

/** Creates the plan, or edits it when there is one. Live price updates don't touch what is being typed. */
export default function PlanForm({ plan, onSaved }: { plan: MarriagePlan | null; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState(() => startingValues(plan))
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const set = (changes: Partial<MarriagePlanPayload>) => setForm((current) => ({ ...current, ...changes }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setProblem(null)
    try {
      const payload: MarriagePlanPayload = {
        ...form,
        name: form.name.trim(),
        wedding_date: form.wedding_date || null,
        target_budget: form.target_budget.trim() || '0',
        father_contribution: form.father_contribution.trim() || '0',
        // Accounts deleted since the plan was saved can't be saved again.
        funding_sources: (form.funding_sources ?? []).filter(
          (source) => !plan?.funding_sources.some(
            (saved) => saved.missing && saved.source_type === source.source_type && saved.source_id === source.source_id,
          ),
        ),
        venue_name: form.venue_name?.trim() || null,
        city: form.city?.trim() || null,
        notes: form.notes?.trim() || null,
      }
      await (plan ? updateMarriagePlan(payload) : createMarriagePlan(payload))
      await onSaved()
    } catch (error) {
      setProblem(saveProblem(error))
      setSaving(false)
    }
  }

  const section = (title: string, children: ReactNode) => (
    <fieldset className="border-t border-slate-100 pt-5 first:border-0 first:pt-0 dark:border-slate-800">
      <legend className="float-left mb-3 w-full text-sm font-semibold text-slate-900 dark:text-white">{title}</legend>
      <div className="clear-both grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  )

  return (
    <form onSubmit={submit} className="space-y-6">
      {section('Money', (
        <>
          <Field label="Total budget (₹)">
            <input required type="number" min="0" step="0.01" value={form.target_budget} onChange={(event) => set({ target_budget: event.target.value })} className={INPUT} />
          </Field>
          <Field label="Father's share (₹)">
            <input type="number" min="0" step="0.01" value={form.father_contribution} onChange={(event) => set({ father_contribution: event.target.value })} className={INPUT} />
          </Field>
          <details className="sm:col-span-2" open={!plan || plan.funding_sources.length === 0}>
            <summary className="cursor-pointer rounded-lg py-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              Your accounts for the wedding ({(form.funding_sources ?? []).length} picked)
            </summary>
            <p className="mb-3 mt-1 text-xs text-slate-400">Their live balance counts as your share.</p>
            <FundingSourcesPicker value={form.funding_sources ?? []} onChange={(funding_sources) => set({ funding_sources })} saved={plan?.funding_sources} />
          </details>
        </>
      ))}
      {section('The day', (
        <>
          <Field label="Wedding date">
            <input type="date" value={form.wedding_date ?? ''} onChange={(event) => set({ wedding_date: event.target.value })} className={INPUT} />
          </Field>
          <Field label="Guests">
            <input type="number" min="0" value={form.guest_count ?? ''} onChange={(event) => set({ guest_count: event.target.value ? Number(event.target.value) : null })} className={INPUT} />
          </Field>
          <Field label="Venue">
            <input value={form.venue_name ?? ''} onChange={(event) => set({ venue_name: event.target.value })} className={INPUT} />
          </Field>
          <Field label="City">
            <input value={form.city ?? ''} onChange={(event) => set({ city: event.target.value })} className={INPUT} />
          </Field>
        </>
      ))}
      {section('Plan', (
        <>
          <Field label="Plan name">
            <input required value={form.name} onChange={(event) => set({ name: event.target.value })} className={INPUT} />
          </Field>
          <Field label="Status">
            <select value={form.status} onChange={(event) => set({ status: event.target.value as MarriagePlanStatus })} className={INPUT}>
              <option value="planning">Planning</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </Field>
          <Field label="Notes" wide>
            <textarea rows={3} value={form.notes ?? ''} onChange={(event) => set({ notes: event.target.value })} className={INPUT} />
          </Field>
        </>
      ))}
      <Problem text={problem} />
      <button type="submit" disabled={saving} className={`${primaryButtonClass} w-full justify-center`}>
        {saving ? 'Saving…' : plan ? 'Save changes' : 'Create plan'}
      </button>
    </form>
  )
}
