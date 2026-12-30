import type { BankAccount, CreditCard } from '../../lib/api'
import { num } from '../../lib/dashboard'
import { formatDay } from './dates'
import { Bar, Card, CardHeader, Empty, Loading, Pill, labelText, mutedText, useFigures } from './ui'

const openTitle = 'text-left hover:underline'

export function BanksCard({ accounts, loading, onOpen }: { accounts: BankAccount[]; loading: boolean; onOpen?: () => void }) {
  const { hide, money } = useFigures()
  const sorted = [...accounts].sort((a, b) => num(b.balance) - num(a.balance))
  const total = sorted.reduce((sum, account) => sum + num(account.balance), 0)
  return (
    <Card className="flex flex-col">
      <CardHeader title="Bank accounts" action={<button type="button" onClick={onOpen} aria-label="Open banks" className={`font-mono text-base font-semibold text-slate-900 dark:text-white ${openTitle}`}>{money(total)}</button>} />
      {loading ? <Loading className="h-40" /> : sorted.length === 0 ? <Empty>No bank accounts added yet.</Empty> : (
        <div className="grid flex-1 content-evenly gap-5">
          {sorted.map((account) => {
            const pct = total > 0 ? (num(account.balance) / total) * 100 : 0
            return (
              <div key={account.id}>
                <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate text-slate-900 dark:text-white">{account.bank_name} <span className={`text-[13px] ${mutedText}`}>{account.account_type}</span></span>
                  <span className="shrink-0 font-mono font-semibold text-slate-900 dark:text-white">{money(num(account.balance))} · {hide(`${pct.toFixed(1)}%`)}</span>
                </div>
                <Bar pct={pct} color="#f97316" />
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

export function CardsCard({ cards, loading, onOpen }: { cards: CreditCard[]; loading: boolean; onOpen?: () => void }) {
  const { money } = useFigures()
  const due = (card: CreditCard) => (card.status === 'paid' ? 0 : num(card.current_bill_amount))
  const sorted = [...cards].sort((a, b) => due(b) - due(a))
  const unpaid = sorted.filter((card) => due(card) > 0)
  const overdue = unpaid.some((card) => card.status === 'overdue')
  const columns = 'grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_auto] gap-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(90px,.6fr)]'
  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Credit cards"
        action={sorted.length > 0 ? <button type="button" onClick={onOpen} aria-label="Open credit cards"><Pill tone={overdue ? 'rose' : unpaid.length > 0 ? 'amber' : 'teal'}>{unpaid.length === 0 ? 'All paid' : overdue ? 'Overdue' : `${unpaid.length} to pay`}</Pill></button> : null}
      />
      {loading ? <Loading className="h-40" /> : sorted.length === 0 ? <Empty>No credit cards added yet.</Empty> : (
        <div className="flex flex-1 flex-col">
          <div className={`${columns} pb-2.5 ${labelText}`}><span>Card</span><span>Bank</span><span className="text-right sm:text-left">Due</span></div>
          <ul className="grid flex-1 auto-rows-fr divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
            {sorted.map((card) => (
              <li key={card.id} className={`${columns} items-center py-2.5 text-[13px]`}>
                <span className="truncate font-semibold text-slate-900 dark:text-white">{card.card_name}</span>
                <span className="truncate text-slate-600 dark:text-slate-300">{card.bank_name} ••{card.last4}</span>
                <span className="text-right sm:text-left">
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">{money(due(card))}</span>
                  {due(card) > 0 ? <span className={`block text-xs ${card.status === 'overdue' ? 'text-rose-600 dark:text-rose-300' : mutedText}`}>{formatDay(card.due_date)}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}
