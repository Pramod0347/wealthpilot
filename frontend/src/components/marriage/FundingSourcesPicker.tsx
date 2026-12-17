import type { FundingSourceType, MarriageFundingSource, MarriageFundingSourceInput } from '../../lib/api'
import { formatINR } from '../../lib/format'
import { useBankAccountsQuery, useFixedSavingsAccountsQuery, useHoldingsQuery } from '../../queries/hooks'

type Option = { type: FundingSourceType; id: number; label: string; value: number }

const INPUT_CLASS =
  'w-32 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

function toNumber(value: string | number | null | undefined): number {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

/** Choose which of the user's own accounts count towards the wedding, and how much of each. */
export default function FundingSourcesPicker({
  value,
  onChange,
  saved = [],
}: {
  value: MarriageFundingSourceInput[]
  onChange: (next: MarriageFundingSourceInput[]) => void
  /** The plan's saved sources, used to name chosen accounts the lists no longer show. */
  saved?: MarriageFundingSource[]
}) {
  const { data: banks = [] } = useBankAccountsQuery()
  const { data: savings = [] } = useFixedSavingsAccountsQuery()
  const { data: holdings = [] } = useHoldingsQuery()

  const groups: Array<{ title: string; options: Option[] }> = [
    {
      title: 'Bank accounts',
      options: banks.map((bank) => ({
        type: 'bank_account',
        id: bank.id,
        label: `${bank.bank_name} · ${bank.account_name ?? bank.account_type}`,
        value: toNumber(bank.balance),
      })),
    },
    {
      title: 'PF & savings',
      options: savings.map((account) => ({
        type: 'fixed_savings',
        id: account.id,
        label: `${account.account_name} (${account.account_type.toUpperCase()})`,
        value: toNumber(account.current_value),
      })),
    },
    {
      title: 'Stocks & funds',
      options: holdings
        .filter((holding) => toNumber(holding.quantity) > 0)
        .map((holding) => ({
          type: 'holding',
          id: holding.id,
          label: `${holding.symbol} · ${holding.company_name}`,
          value: toNumber(holding.current_value),
        })),
    },
  ]

  const listed = new Set(groups.flatMap((group) => group.options.map((option) => `${option.type}-${option.id}`)))
  // e.g. a holding sold down to zero: still linked, so it must stay removable.
  const unlisted = value.filter((source) => !listed.has(`${source.source_type}-${source.source_id}`))

  const find = (option: Option) =>
    value.find((source) => source.source_type === option.type && source.source_id === option.id)

  const toggle = (option: Option, checked: boolean) =>
    onChange(
      checked
        ? [...value, { source_type: option.type, source_id: option.id, mode: 'full', fixed_amount: null }]
        : value.filter((source) => source !== find(option)),
    )

  const update = (option: Option, patch: Partial<MarriageFundingSourceInput>) =>
    onChange(value.map((source) => (source === find(option) ? { ...source, ...patch } : source)))

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.title}>
          <div className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{group.title}</div>
          {group.options.length === 0 ? (
            <p className="text-[11px] text-slate-400">None added yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {group.options.map((option) => {
                const selected = find(option)
                return (
                  <div key={`${option.type}-${option.id}`} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <label className="flex min-w-0 flex-1 items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={Boolean(selected)}
                        onChange={(event) => toggle(option, event.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-600"
                      />
                      <span className="truncate">{option.label}</span>
                      <span className="ml-auto shrink-0 font-mono text-slate-400">{formatINR(option.value)}</span>
                    </label>
                    {selected ? (
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`How much of ${option.label} to count`}
                          value={selected.mode}
                          onChange={(event) =>
                            update(option, {
                              mode: event.target.value as MarriageFundingSourceInput['mode'],
                              fixed_amount: event.target.value === 'fixed' ? String(Math.round(option.value)) : null,
                            })
                          }
                          className={INPUT_CLASS}
                        >
                          <option value="full">Full balance</option>
                          <option value="fixed">Fixed amount</option>
                        </select>
                        {selected.mode === 'fixed' ? (
                          <input
                            type="number"
                            min="0"
                            step="1"
                            required
                            aria-label={`Amount from ${option.label}`}
                            value={selected.fixed_amount ?? ''}
                            onChange={(event) => update(option, { fixed_amount: event.target.value })}
                            className={INPUT_CLASS}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ))}
      {unlisted.length > 0 ? (
        <div>
          <div className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">No longer available</div>
          <div className="divide-y divide-slate-100 rounded-xl border border-amber-500/30 dark:divide-slate-800">
            {unlisted.map((source) => {
              const label =
                saved.find((item) => item.source_type === source.source_type && item.source_id === source.source_id)?.label ??
                'Linked account'
              return (
                <div key={`${source.source_type}-${source.source_id}`} className="flex items-center gap-3 px-3 py-2.5 text-xs">
                  <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">{label}</span>
                  <button
                    type="button"
                    onClick={() => onChange(value.filter((item) => item !== source))}
                    className="font-semibold text-rose-600 hover:underline dark:text-rose-400"
                  >
                    Remove
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
