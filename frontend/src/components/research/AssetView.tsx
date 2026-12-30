import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Activity, ArrowLeft, Bookmark, Check, Edit3, ExternalLink, PieChart, RefreshCw, Sparkles } from 'lucide-react'
import { generateAIResearchReport, type CompanyResearchBundle } from '../../lib/api'
import { formatINR, formatSignedPct } from '../../lib/format'
import { istDay } from '../../lib/researchLabels'
import { useAIResearchReportsQuery, useTodayAIReportQuery } from '../../queries/hooks'
import { queryKeys } from '../../queries/queryKeys'
import { primaryButtonClass, secondaryButtonClass } from '../../styles/buttonStyles'
import { getCleanStockSymbol, getGoogleFinanceUrl, getTickertapeUrl, getTradingViewUrl } from '../ui/TradingViewChart'
import AssetChartTab from './AssetChartTab'
import AssetNumbersTab from './AssetNumbersTab'
import AssetSummaryTab from './AssetSummaryTab'
import { CARD, changeClass } from './researchUi'

const TABS = [
  ['summary', 'AI Summary', Sparkles],
  ['numbers', 'Numbers', PieChart],
  ['chart', 'Chart', Activity],
] as const
const SMALL = '!px-3 !py-1.5 !text-xs'

/** One stock or ETF. Mount it with key={symbol} so each opens fresh on the summary. */
export default function AssetView({
  symbol, bundle, isLoading, isRefreshing, inWatchlist, onBack, onRefresh, onAddToWatchlist, onWriteThesis, onSelect,
}: {
  symbol: string
  bundle: CompanyResearchBundle | undefined
  isLoading: boolean
  isRefreshing: boolean
  inWatchlist: boolean
  onBack: () => void
  onRefresh: () => void
  onAddToWatchlist: () => void
  onWriteThesis: () => void
  onSelect: (symbol: string) => void
}) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('summary')
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState<string | null>(null)

  const overview = bundle?.overview
  const known = overview?.symbol_found ?? false
  const today = useTodayAIReportQuery(symbol, known)
  const { data: saved = [] } = useAIResearchReportsQuery(symbol, known)
  const report = today.data ?? saved[0] ?? null
  const older = saved.filter((item) => item.id !== report?.id)
  const notes = report?.report.section_notes ?? null
  const cleanSymbol = getCleanStockSymbol(symbol)

  const refreshSummary = async () => {
    setRefreshing(true)
    setRefreshError(null)
    try {
      const fresh = await generateAIResearchReport(symbol, true)
      queryClient.setQueryData(queryKeys.aiReportToday(symbol, istDay()), fresh)
      void queryClient.invalidateQueries({ queryKey: queryKeys.aiResearchReports(symbol) })
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : 'Could not make the summary.')
    } finally {
      setRefreshing(false)
    }
  }
  const summaryError = refreshError ?? (today.error && !today.data ? today.error.message : null)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className={`${secondaryButtonClass} ${SMALL}`}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Discover
        </button>
        {known ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onRefresh} disabled={isRefreshing} className={`${secondaryButtonClass} ${SMALL}`}>
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} /> Refresh price
            </button>
            <button type="button" onClick={onWriteThesis} className={`${secondaryButtonClass} ${SMALL}`}>
              <Edit3 className="h-3.5 w-3.5" /> Write thesis
            </button>
            {inWatchlist ? (
              <span className="inline-flex items-center gap-1.5 px-2 text-xs font-semibold text-teal-700 dark:text-teal-300">
                <Check className="h-3.5 w-3.5" /> In watchlist
              </span>
            ) : (
              <button type="button" onClick={onAddToWatchlist} className={`${primaryButtonClass} ${SMALL}`}>
                <Bookmark className="h-3.5 w-3.5" /> Add to watchlist
              </button>
            )}
          </div>
        ) : null}
      </div>

      {!bundle || !overview ? (
        <div className={`${CARD} py-14 text-center text-sm text-slate-500 dark:text-slate-400`} role="status">
          {isLoading ? `Loading ${cleanSymbol}…` : `Couldn't load ${cleanSymbol}. Go back and try again.`}
        </div>
      ) : !known ? (
        <div className={`${CARD} py-14 text-center`}>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">We couldn't find this symbol</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Yahoo Finance has no NSE stock or ETF called {cleanSymbol}. Check the spelling or search by company name.
          </p>
        </div>
      ) : (
        <>
          <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1">
            <div className="min-w-0">
              <h2 className="text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white sm:text-2xl">{overview.name}</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {[cleanSymbol, overview.asset_type === 'ETF' ? 'ETF' : null, overview.industry ?? overview.sector].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="sm:text-right">
              <div className="flex items-baseline gap-3 sm:justify-end">
                <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {overview.current_price == null ? 'Price unavailable' : formatINR(overview.current_price)}
                </span>
                {overview.change_percent != null ? (
                  <span className={`font-mono text-sm font-semibold ${changeClass(overview.change_percent)}`}>
                    {formatSignedPct(overview.change_percent)}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">Yahoo Finance, checked {overview.last_updated}. May be delayed.</p>
            </div>
          </header>

          <div role="tablist" aria-label="Research" className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
            {TABS.map(([key, label, TabIcon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={[
                  '-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors sm:px-4',
                  tab === key
                    ? 'border-teal-500 text-teal-700 dark:text-teal-300'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                ].join(' ')}
              >
                <TabIcon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>

          <div role="tabpanel">
            {tab === 'summary' ? (
              <AssetSummaryTab
                report={report}
                older={older}
                isMaking={today.isFetching || refreshing}
                error={summaryError}
                onRefresh={() => void refreshSummary()}
              />
            ) : tab === 'numbers' ? (
              <AssetNumbersTab bundle={bundle} notes={notes} onSelect={onSelect} />
            ) : (
              <AssetChartTab overview={overview} technicals={bundle.technicals} note={notes?.chart ?? null} />
            )}
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-2 px-1 text-xs text-slate-500 dark:text-slate-400">
            <span>Open in</span>
            {([
              ['Tickertape', getTickertapeUrl(cleanSymbol)],
              ['TradingView', getTradingViewUrl(`NSE:${cleanSymbol}`)],
              ['Google Finance', getGoogleFinanceUrl(cleanSymbol, 'IN')],
              ...(overview.website ? [['Company website', overview.website]] : []),
            ] as [string, string][]).map(([name, url]) => (
              <a
                key={name}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium hover:text-teal-600 dark:hover:text-teal-300"
              >
                {name} <ExternalLink className="h-3 w-3" />
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
