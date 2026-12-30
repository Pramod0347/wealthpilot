import type { ReactNode } from 'react'
import type { CreditCard, DashboardSummary, FinancialGoal } from '../../lib/api'
import { checkBuffer, goalStatus, joinNames, num, type RedStock } from '../../lib/dashboard'
import { formatDay } from './dates'
import { Card, CardHeader, Pill, Tile, mutedText, toneText, useFigures, type Tone } from './ui'

function Alert({ tone, title, figure, lead, children, link, onClick }: {
  tone: Tone; title: string; figure?: string; lead?: string; children: ReactNode; link: string; onClick?: () => void
}) {
  return (
    <Tile tone={tone}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">{title}</h3>
        {figure ? <span className={`shrink-0 font-mono text-base font-semibold ${toneText[tone]}`}>{figure}</span> : null}
      </div>
      {lead ? <div className={`mt-1.5 font-mono text-base font-semibold ${toneText[tone]}`}>{lead}</div> : null}
      <p className={`mt-1 text-[13px] leading-snug ${mutedText}`}>{children}</p>
      <button type="button" onClick={onClick} className="mt-2 text-[13px] font-semibold text-teal-600 hover:underline dark:text-teal-300">{link} →</button>
    </Tile>
  )
}

export default function AttentionCard({ summary, ready, cards, goals, redStocks, onOpenBanks, onOpenCards, onOpenGoals, onOpenStocks }: {
  summary: DashboardSummary | null
  /** False while data is loading or failed, so "All clear" is never a guess. */
  ready: boolean
  cards: CreditCard[]
  goals: FinancialGoal[]
  redStocks: RedStock[]
  onOpenBanks?: () => void
  onOpenCards?: () => void
  onOpenGoals?: () => void
  onOpenStocks?: () => void
}) {
  const { hide, money, signedPct } = useFigures()
  const average = summary?.cashflow_metrics?.average
  const averageSpend = average?.has_data ? num(average.expense) : 0
  const cash = num(summary?.total_bank_cash)
  const buffer = summary ? checkBuffer(cash, averageSpend) : null
  const unpaid = cards
    .filter((card) => card.status !== 'paid' && num(card.current_bill_amount) > 0)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
  const overdue = unpaid.some((card) => card.status === 'overdue')
  const behind = goals.filter((goal) => goalStatus(goal) === 'behind')
  const weak = redStocks.filter((stock) => stock.verdict === 'weak')

  const alerts: ReactNode[] = []
  if (unpaid.length > 0) {
    const first = unpaid[0]
    alerts.push(
      <Alert key="cards" tone={overdue ? 'rose' : 'amber'} title={overdue ? 'Card bill overdue' : 'Card bill due soon'}
        figure={money(unpaid.reduce((sum, card) => sum + num(card.current_bill_amount), 0))} link="View cards" onClick={onOpenCards}>
        {first.card_name} {first.status === 'overdue' ? 'was due' : 'is due'} {formatDay(first.due_date)}.
        {unpaid.length > 1 ? ` ${unpaid.length - 1} more unpaid.` : ''}
      </Alert>,
    )
  }
  if (buffer) {
    alerts.push(
      <Alert key="buffer" tone={buffer.urgent ? 'rose' : 'amber'} title="Emergency buffer" figure={hide(`${buffer.months.toFixed(1)} mo`)} link="View bank balances" onClick={onOpenBanks}>
        {money(cash)} cash against {money(averageSpend)} average monthly spend. Three months would be about {money(buffer.target)}.
      </Alert>,
    )
  }
  if (behind.length > 0) {
    const goal = behind[0]
    alerts.push(
      <Alert key="goal" tone="rose" title={behind.length === 1 ? `${goal.name} goal behind pace` : `${behind.length} goals behind pace`}
        lead={`${behind.length > 1 ? `${goal.name} ` : ''}${money(num(goal.shortfall_amount))} left`} link="Review goal plan" onClick={onOpenGoals}>
        {money(num(goal.resolved_current_amount))} of {money(num(goal.target_amount))} saved. Due {formatDay(goal.target_date)}.
      </Alert>,
    )
  }
  if (weak.length > 0) {
    alerts.push(
      <Alert key="weak" tone="amber" title={weak.length === 1 ? '1 stock looks weak' : `${weak.length} stocks look weak`}
        lead={`${weak[0].symbol} ${signedPct(weak[0].returnPct)}`} link="Check holdings" onClick={onOpenStocks}>
        {joinNames(weak.slice(0, 3).map((stock) => stock.symbol))}{weak.length > 3 ? ' and others' : ''} {weak.length === 1 ? 'is' : 'are'} flagged weak by AI insights.
      </Alert>,
    )
  }

  const limit = num(summary?.total_card_limit)
  const dues = num(summary?.total_credit_card_dues)

  return (
    <Card>
      <CardHeader
        title="Needs your attention"
        action={alerts.length > 0 || ready ? <Pill tone={alerts.length > 0 ? 'rose' : 'teal'}>{alerts.length === 0 ? 'All clear' : `${alerts.length} item${alerts.length === 1 ? '' : 's'}`}</Pill> : null}
      />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
        {alerts}
        {ready && alerts.length === 0 ? <p className={`text-sm ${mutedText}`}>Nothing needs action right now.</p> : null}
        {limit > 0 ? (
          <Tile onClick={onOpenCards}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold text-slate-900 dark:text-white">Card dues</span>
              <span className={`font-mono text-base font-semibold ${toneText[dues > 0 ? 'amber' : 'teal']}`}>{money(dues)}</span>
            </div>
            <p className={`mt-1 text-[13px] ${mutedText}`}>
              {hide(`${num(summary?.overall_card_utilization).toFixed(1)}%`)} of limit used · {money(limit - num(summary?.total_card_used))} available
            </p>
          </Tile>
        ) : null}
      </div>
    </Card>
  )
}
