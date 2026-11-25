import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  PieChart,
  PiggyBank,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import {
  generatePortfolioInsights,
  type InsightCategory,
  type InsightHoldingFact,
  type InsightItem,
  type InsightTone,
  type PortfolioInsights,
  type StockVerdict,
} from '../lib/api'
import { usePortfolioInsightsQuery } from '../queries/hooks'
import { queryKeys } from '../queries/queryKeys'

const REUSE_WINDOW_MS = 12 * 60 * 60 * 1000

const CATEGORY_ICON: Record<InsightCategory, LucideIcon> = {
  portfolio: PieChart,
  stocks: TrendingUp,
  spending: Wallet,
  savings: PiggyBank,
  goals: Target,
}

const TONE_STYLES: Record<InsightTone, { border: string; icon: string }> = {
  positive: { border: 'border-l-emerald-500', icon: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  neutral: { border: 'border-l-sky-500', icon: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
  warning: { border: 'border-l-amber-500', icon: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
  negative: { border: 'border-l-rose-500', icon: 'bg-rose-500/10 text-rose-600 dark:text-rose-400' },
}

const OVERALL_DOT: Record<PortfolioInsights['content']['overall_tone'], string> = {
  positive: 'bg-emerald-500',
  neutral: 'bg-sky-500',
  caution: 'bg-amber-500',
  concern: 'bg-rose-500',
}

const VERDICT_STYLES: Record<StockVerdict, { label: string; className: string }> = {
  has_potential: {
    label: 'Has potential',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300',
  },
  mixed: {
    label: 'Mixed signals',
    className: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300',
  },
  weak: {
    label: 'Weak',
    className: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300',
  },
}

/** Real numbers from WealthPilot's own data — the AI only picks which ones matter. */
function formatSignal(key: string, value: number | string | null | undefined): string | null {
  if (value === null || value === undefined || typeof value === 'string') return null
  const signed = (n: number) => `${n > 0 ? '+' : ''}${n}%`
  switch (key) {
    case 'pe_trailing':
      return `P/E ${value}`
    case 'pe_forward':
      return `Fwd P/E ${value}`
    case 'roe':
      return `ROE ${value}%`
    case 'revenue_growth_yoy':
      return `Revenue ${signed(value)} YoY`
    case 'earnings_growth_yoy':
      return `Earnings ${signed(value)} YoY`
    case 'profit_margin':
      return `Margin ${value}%`
    case 'debt_to_equity':
      return `Debt/Equity ${value}×`
    case 'price_vs_sma200_pct':
      return `${signed(value)} vs 200-day avg`
    case 'rsi_14':
      return `RSI ${value}`
    case 'from_52w_high_pct':
      return `${value}% from 52W high`
    default:
      return null
  }
}

function formatPct(value: number) {
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`
}

function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

function InsightTile({ item, fact }: { item: InsightItem; fact?: InsightHoldingFact }) {
  const Icon = CATEGORY_ICON[item.category] ?? Sparkles
  const tone = TONE_STYLES[item.tone] ?? TONE_STYLES.neutral
  return (
    <div className={`flex gap-3 rounded-2xl border border-l-4 border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${tone.border}`}>
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${tone.icon}`}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</h4>
          {fact && (
            <span className={`font-mono text-[11px] font-semibold ${fact.return_pct < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {item.symbol} {formatPct(fact.return_pct)}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{item.detail}</p>
      </div>
    </div>
  )
}

export default function AIInsightsCard() {
  const queryClient = useQueryClient()
  const { data: insights, isLoading } = usePortfolioInsightsQuery()
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const autoTriggered = useRef(false)

  const generate = async (refresh: boolean) => {
    setIsGenerating(true)
    setError(null)
    try {
      const result = await generatePortfolioInsights(refresh)
      queryClient.setQueryData(queryKeys.portfolioInsights, result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate insights.')
    } finally {
      setIsGenerating(false)
    }
  }

  // Auto-generate once when there is no report yet or the last one is stale.
  useEffect(() => {
    if (isLoading || autoTriggered.current) return
    const isStale = !insights || Date.now() - new Date(insights.created_at).getTime() > REUSE_WINDOW_MS
    if (isStale) {
      autoTriggered.current = true
      void generate(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, insights])

  const factsBySymbol = new Map((insights?.holdings ?? []).map((fact) => [fact.symbol, fact]))
  const content = insights?.content

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-7">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-xl bg-purple-500/15 text-purple-500">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">AI Insights</h2>
            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {insights ? `Updated ${timeAgo(insights.created_at)}` : 'Your stocks & spending at a glance'}
              {insights?.spending_month ? ` · spending for ${insights.spending_month}` : ''}
            </p>
          </div>
        </div>
        {insights && (
          <button
            type="button"
            onClick={() => { void generate(true) }}
            disabled={isGenerating}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            {isGenerating ? 'Thinking…' : 'Refresh'}
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => { void generate(Boolean(insights)) }} className="font-semibold underline">
            Try again
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {!content && (isLoading || isGenerating) && (
        <div className="mt-5 space-y-3" aria-live="polite">
          <div className="h-5 w-2/3 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />)}
          </div>
          <p className="text-xs text-slate-400">Reading your portfolio and spending…</p>
        </div>
      )}

      {content && (
        <>
          {/* Headline */}
          <div className="mt-5 flex items-start gap-2.5">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${OVERALL_DOT[content.overall_tone] ?? 'bg-sky-500'}`} />
            <p className="text-[15px] font-semibold leading-snug text-slate-900 dark:text-white">{content.headline}</p>
          </div>

          {/* Insight tiles */}
          {content.insights.length > 0 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {content.insights.map((item, index) => (
                <InsightTile key={`${item.title}-${index}`} item={item} fact={item.symbol ? factsBySymbol.get(item.symbol) : undefined} />
              ))}
            </div>
          )}

          {/* Stocks in the red */}
          {content.stock_watch.length > 0 && (
            <div className="mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Stocks in the red — weak or worth holding?
              </h3>
              <div className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {content.stock_watch.map((item) => {
                  const fact = factsBySymbol.get(item.symbol)
                  const verdict = VERDICT_STYLES[item.verdict] ?? VERDICT_STYLES.mixed
                  const chips = item.key_signals
                    .map((key) => formatSignal(key, fact?.signals[key]))
                    .filter((chip): chip is string => Boolean(chip))
                  return (
                    <div key={item.symbol} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:gap-4">
                      <div className="w-full shrink-0 sm:w-44">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">{item.symbol}</span>
                          {fact && (
                            <span className="font-mono text-xs font-semibold text-rose-600 dark:text-rose-400">{formatPct(fact.return_pct)}</span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {fact?.name}{fact ? ` · ${fact.weight_pct.toFixed(1)}% of portfolio` : ''}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${verdict.className}`}>
                          {verdict.label}
                        </span>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{item.reason}</p>
                        {chips.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {chips.map((chip) => (
                              <span key={chip} className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {chip}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <p className="mt-5 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
            Only percentages and public stock data are shared with Google Gemini — no ₹ amounts or account details. AI-generated, not investment advice.
          </p>
        </>
      )}
    </section>
  )
}
