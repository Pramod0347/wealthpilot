import { useMemo } from 'react'
import type { Holding, PortfolioInsights } from '../lib/api'
import { formatSignal, num, rankGoals, splitWealth, type RedStock } from '../lib/dashboard'
import {
  useAnalyticsSummaryQuery,
  useBankAccountsQuery,
  useCreditCardsQuery,
  useDashboardSummaryQuery,
  useFinancialGoalsQuery,
  useHoldingsQuery,
  useLiveHoldingPrices,
} from '../queries/hooks'
import { BanksCard, CardsCard } from './dashboard/AccountsRow'
import AttentionCard from './dashboard/AttentionCard'
import CashflowCard from './dashboard/CashflowCard'
import GoalsCard from './dashboard/GoalsCard'
import MoneyMap, { type Bucket } from './dashboard/MoneyMap'
import NetWorthCard from './dashboard/NetWorthCard'
import { InsightsCard, RedStocksCard } from './dashboard/StocksRow'
import { useInsights } from './dashboard/useInsights'

const BUCKETS: Record<string, { label: string; color: string }> = {
  ind_stocks: { label: 'Indian stocks', color: '#14b8a6' },
  us_stocks: { label: 'US stocks', color: '#38bdf8' },
  mutual_funds: { label: 'Mutual funds', color: '#a78bfa' },
  banks: { label: 'Bank cash', color: '#f97316' },
  epf: { label: 'PF / EPF', color: '#22c55e' },
  deposits: { label: 'Deposits', color: '#eab308' },
  other: { label: 'Other', color: '#64748b' },
}

const RED_STOCKS_SHOWN = 6

/** Loss-making stocks: the AI's picks when there is a report, otherwise straight from holdings. */
function findRedStocks(insights: PortfolioInsights | null, holdings: Holding[]): RedStock[] {
  const facts = new Map((insights?.holdings ?? []).map((fact) => [fact.symbol, fact]))
  const watched = (insights?.content.stock_watch ?? []).flatMap((item): RedStock[] => {
    const fact = facts.get(item.symbol)
    if (!fact) return []
    return [{
      symbol: item.symbol,
      name: fact.name,
      returnPct: fact.return_pct,
      weightPct: fact.weight_pct,
      verdict: item.verdict,
      reason: item.reason,
      signals: item.key_signals.map((key) => formatSignal(key, fact.signals[key])).filter((text): text is string => Boolean(text)),
    }]
  })
  const rows = watched.length > 0 ? watched : holdings
    .filter((holding) => holding.asset_type === 'stock' && num(holding.return_pct) < 0)
    .map((holding): RedStock => ({ symbol: holding.symbol, name: holding.company_name, returnPct: num(holding.return_pct), weightPct: null, verdict: null, reason: null, signals: [] }))
  return rows.sort((a, b) => a.returnPct - b.returnPct).slice(0, RED_STOCKS_SHOWN)
}

type DashboardProps = {
  onOpenStocks?: () => void
  onOpenCards?: () => void
  onOpenGoals?: () => void
  onOpenBanks?: () => void
  onOpenCashflow?: () => void
}

export default function Dashboard({ onOpenStocks, onOpenCards, onOpenGoals, onOpenBanks, onOpenCashflow }: DashboardProps) {
  useLiveHoldingPrices()
  const summaryQuery = useDashboardSummaryQuery()
  const holdingsQuery = useHoldingsQuery()
  const cardsQuery = useCreditCardsQuery()
  const banksQuery = useBankAccountsQuery()
  const analyticsQuery = useAnalyticsSummaryQuery()
  const goalsQuery = useFinancialGoalsQuery()
  const { insights, isLoading: insightsLoading, generating, error: insightsError, generate } = useInsights()

  const summary = summaryQuery.data ?? null
  const holdings = useMemo(() => holdingsQuery.data ?? [], [holdingsQuery.data])
  const cards = cardsQuery.data ?? []
  const goals = useMemo(() => rankGoals(goalsQuery.data ?? []), [goalsQuery.data])
  const redStocks = useMemo(() => findRedStocks(insights, holdings), [insights, holdings])

  const buckets = useMemo<Bucket[]>(() => {
    const rows = (summary?.allocations ?? []).filter((row) => row.asset_type !== 'liabilities' && num(row.amount) > 0)
    const total = rows.reduce((sum, row) => sum + num(row.amount), 0)
    return rows
      .map((row) => ({
        key: row.asset_type,
        label: BUCKETS[row.asset_type]?.label ?? row.label,
        color: (BUCKETS[row.asset_type] ?? BUCKETS.other).color,
        value: num(row.amount),
        percentage: (num(row.amount) / total) * 100,
        items: row.items ?? [],
      }))
      .sort((a, b) => b.value - a.value)
  }, [summary])
  const usdRate = num(holdings.find((holding) => holding.country === 'US')?.effective_fx_rate_to_inr)

  const failed = [
    [summaryQuery, 'totals'], [holdingsQuery, 'holdings'], [cardsQuery, 'credit cards'],
    [banksQuery, 'bank accounts'], [analyticsQuery, 'cashflow'], [goalsQuery, 'goals'],
  ].flatMap(([query, name]) => ((query as typeof summaryQuery).isError ? [{ query: query as typeof summaryQuery, name: name as string }] : []))

  const ready = [summaryQuery, holdingsQuery, cardsQuery, goalsQuery].every((query) => query.isSuccess)

  return (
    <div className="space-y-4 sm:space-y-5">
      {failed.length > 0 ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200">
          <span>Couldn't load your {failed.map((item) => item.name).join(', ')}. Those sections may be empty or out of date.</span>
          <button type="button" className="font-semibold underline" onClick={() => failed.forEach((item) => void item.query.refetch())}>Try again</button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(300px,1fr)]">
        <NetWorthCard summary={summary} split={splitWealth(buckets)} />
        <AttentionCard
          summary={summary} ready={ready} cards={cards} goals={goals} redStocks={redStocks}
          onOpenBanks={onOpenBanks} onOpenCards={onOpenCards} onOpenGoals={onOpenGoals} onOpenStocks={onOpenStocks}
        />
      </div>

      <MoneyMap buckets={buckets} liabilities={num(summary?.total_liabilities)} usdRate={usdRate} loading={summaryQuery.isLoading} />
      <CashflowCard summary={summary} analytics={analyticsQuery.data} loading={summaryQuery.isLoading || analyticsQuery.isLoading} onOpen={onOpenCashflow} />
      <GoalsCard summary={summary} goals={goals} loading={goalsQuery.isLoading} onOpen={onOpenGoals} />

      <div className="grid gap-4 sm:gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(300px,1fr)]">
        <RedStocksCard stocks={redStocks} loading={holdingsQuery.isLoading || insightsLoading} />
        <InsightsCard insights={insights} loading={insightsLoading} generating={generating} error={insightsError} onRefresh={() => void generate(true)} />
      </div>

      <div className="grid gap-4 sm:gap-5 xl:grid-cols-2">
        <BanksCard accounts={banksQuery.data ?? []} loading={banksQuery.isLoading} onOpen={onOpenBanks} />
        <CardsCard cards={cards} loading={cardsQuery.isLoading} onOpen={onOpenCards} />
      </div>
    </div>
  )
}
