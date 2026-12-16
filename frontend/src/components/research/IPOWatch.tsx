import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Building2, ExternalLink, RefreshCw, Sparkles } from 'lucide-react'
import { analyzeIPO, getResearchIPOs, type IPOBoard, type IPOListing, type IPORiskAnalysis } from '../../lib/api'
import { useResearchIPOsQuery } from '../../queries/hooks'
import { queryKeys } from '../../queries/queryKeys'
import { secondaryButtonClass } from '../../styles/buttonStyles'

const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500'
const CARD_CONTAINER =
  'rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-7'

const boardTabs: { id: IPOBoard; label: string }[] = [
  { id: 'mainboard', label: 'Mainboard' },
  { id: 'sme', label: 'SME' },
]

const statusTabs: { id: IPOListing['status']; label: string }[] = [
  { id: 'open', label: 'Open now' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'closed', label: 'Recently closed' },
]

const signalLabel: Record<IPORiskAnalysis['signal'], string> = {
  positive: 'Positive signals',
  mixed: 'Mixed signals',
  caution: 'Caution',
  insufficient_data: 'Not enough data',
}

const signalClass: Record<IPORiskAnalysis['signal'], string> = {
  positive: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  mixed: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  caution: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
  insufficient_data: 'border-slate-500/30 bg-slate-500/10 text-slate-500 dark:text-slate-400',
}

function formatGmp(value: number) {
  const formatted = Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })
  return `${value < 0 ? '−' : '+'}₹${formatted}`
}

function dateRange(listing: IPOListing) {
  if (!listing.open_date && !listing.close_date) return 'Dates not announced'
  return [listing.open_date, listing.close_date].filter(Boolean).join(' – ')
}

export default function IPOWatch() {
  const queryClient = useQueryClient()
  const [board, setBoard] = useState<IPOBoard>('mainboard')
  const [status, setStatus] = useState<IPOListing['status']>('open')
  const [analyses, setAnalyses] = useState<Record<string, IPORiskAnalysis>>({})
  const [analysisErrors, setAnalysisErrors] = useState<Record<string, string>>({})
  const [activeAnalysisId, setActiveAnalysisId] = useState<string | null>(null)
  const [refreshError, setRefreshError] = useState<string | null>(null)
  const [isManuallyRefreshing, setIsManuallyRefreshing] = useState(false)
  const { data, isLoading, isFetching, error } = useResearchIPOsQuery(board)

  const refreshListings = async () => {
    setIsManuallyRefreshing(true)
    setRefreshError(null)
    try {
      const freshData = await getResearchIPOs(board, undefined, true)
      queryClient.setQueryData(queryKeys.researchIPOs(board), freshData)
    } catch (requestError) {
      setRefreshError(requestError instanceof Error ? requestError.message : 'Could not refresh IPO data.')
    } finally {
      setIsManuallyRefreshing(false)
    }
  }

  const runAnalysis = async (listing: IPOListing) => {
    setActiveAnalysisId(listing.id)
    setAnalysisErrors((previous) => ({ ...previous, [listing.id]: '' }))
    try {
      const result = await analyzeIPO(listing)
      setAnalyses((previous) => ({ ...previous, [listing.id]: result }))
    } catch (requestError) {
      setAnalysisErrors((previous) => ({
        ...previous,
        [listing.id]: requestError instanceof Error ? requestError.message : 'Could not analyze this IPO.',
      }))
    } finally {
      setActiveAnalysisId(null)
    }
  }

  const listings = data?.listings ?? []
  const statusCounts = {
    open: listings.filter((listing) => listing.status === 'open').length,
    upcoming: listings.filter((listing) => listing.status === 'upcoming').length,
    closed: listings.filter((listing) => listing.status === 'closed').length,
  }
  const visibleListings = listings.filter((listing) => listing.status === status)

  return (
    <section className={CARD_CONTAINER}>
      <header className="flex flex-col gap-4 border-b border-slate-100 pb-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Building2 className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">IPO Watch</h2>
            <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
              Upcoming issues, subscription activity, unofficial GMP, and AI risk reviews
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div role="tablist" aria-label="IPO board" className="flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800">
            {boardTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={board === tab.id}
                onClick={() => setBoard(tab.id)}
                className={[
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                  board === tab.id
                    ? 'bg-teal-500 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void refreshListings()}
            disabled={isFetching || isManuallyRefreshing}
            aria-label="Refresh IPO data"
            className={['inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs', secondaryButtonClass].join(' ')}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching || isManuallyRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="IPO status" className="flex flex-wrap gap-1.5">
          {statusTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={status === tab.id}
              onClick={() => setStatus(tab.id)}
              className={[
                'rounded-xl px-3 py-1.5 text-xs font-semibold transition-all',
                status === tab.id
                  ? 'bg-teal-500 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
              ].join(' ')}
            >
              {tab.label}
              <span className={`ml-1.5 ${status === tab.id ? 'text-white/80' : 'text-slate-400'}`}>
                {statusCounts[tab.id]}
              </span>
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400">
          {board === 'sme' ? 'SME issues' : 'Mainboard issues'} · refreshed every 5 minutes
        </p>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <p>
          GMP is unofficial. Subscription shows bids relative to shares offered, not individual applicants; applicant counts are unavailable from this feed.
        </p>
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading public IPO data…</div>
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5 text-xs text-rose-600 dark:text-rose-300">
            {error instanceof Error ? error.message : 'Could not load IPO information.'}
          </div>
        ) : refreshError ? (
          <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/5 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
            {refreshError}
          </div>
        ) : visibleListings.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-12 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-800/30">
            No {status === 'closed' ? 'recently closed' : status} {board === 'sme' ? 'SME' : 'mainboard'} IPOs in this feed.
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="hidden grid-cols-[minmax(150px,1.5fr)_minmax(110px,.85fr)_minmax(115px,.95fr)_minmax(85px,.7fr)_minmax(110px,.85fr)_auto] gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400 sm:grid">
              <span>IPO</span>
              <span>Open – Close</span>
              <span>Price · Size</span>
              <span>Subscription</span>
              <span>Unofficial GMP</span>
              <span className="text-right">Actions</span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {visibleListings.map((listing) => {
                const analysis = analyses[listing.id]
                const analysisError = analysisErrors[listing.id]
                const isAnalyzing = activeAnalysisId === listing.id

                return (
                  <div key={`${listing.board}-${listing.id}`} className="px-4 py-3.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-[minmax(150px,1.5fr)_minmax(110px,.85fr)_minmax(115px,.95fr)_minmax(85px,.7fr)_minmax(110px,.85fr)_auto] sm:items-center">
                      <div className="col-span-2 min-w-0 sm:col-span-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{listing.name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">
                          {listing.updated_at ? `Updated ${listing.updated_at}` : 'Update time unavailable'}
                        </p>
                      </div>
                      <div>
                        <p className={`${LABEL} sm:hidden`}>Open – close</p>
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{dateRange(listing)}</p>
                      </div>
                      <div>
                        <p className={`${LABEL} sm:hidden`}>Price · size</p>
                        <p className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {listing.issue_price ? `₹${listing.issue_price}` : '—'}
                          {listing.issue_size ? <span className="ml-1 font-sans font-normal text-slate-400">· {listing.issue_size}</span> : ''}
                        </p>
                      </div>
                      <div>
                        <p className={`${LABEL} sm:hidden`}>Subscription</p>
                        <p className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {listing.subscription_multiple === null ? '—' : `${listing.subscription_multiple.toLocaleString('en-IN')}×`}
                        </p>
                      </div>
                      <div>
                        <p className={`${LABEL} sm:hidden`}>Unofficial GMP</p>
                        <p
                          className={[
                            'font-mono text-xs font-semibold',
                            listing.gmp === null
                              ? 'text-slate-400'
                              : listing.gmp >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400',
                          ].join(' ')}
                        >
                          {listing.gmp === null ? '—' : formatGmp(listing.gmp)}
                          {listing.gmp_percent !== null && ` (${listing.gmp_percent > 0 ? '+' : ''}${listing.gmp_percent}%)`}
                        </p>
                      </div>
                      <div className="col-span-2 flex items-center justify-end gap-1.5 sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => void runAnalysis(listing)}
                          disabled={isAnalyzing || activeAnalysisId !== null}
                          className="inline-flex items-center gap-1 rounded-xl border border-teal-500/25 bg-teal-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-teal-700 transition hover:bg-teal-500/20 disabled:cursor-wait disabled:opacity-50 dark:text-teal-300"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>{isAnalyzing ? 'Reviewing' : 'AI Review'}</span>
                        </button>
                        <a
                          href={listing.source_url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${listing.name} source`}
                          className="rounded-xl border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-teal-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>

                    {analysisError ? (
                      <div role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-300">
                        {analysisError}
                      </div>
                    ) : null}

                    {analysis ? (
                      <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${signalClass[analysis.signal]}`}>
                            {signalLabel[analysis.signal]}
                          </span>
                          <span className={LABEL}>
                            Risk: {analysis.risk_level} · Confidence: {analysis.confidence}
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">{analysis.summary}</p>
                        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
                          {[
                            { label: 'Signals', points: analysis.positives },
                            { label: 'Risks', points: analysis.risks },
                            { label: 'Data Gaps', points: analysis.data_gaps },
                          ].map(({ label, points }) =>
                            points.length > 0 ? (
                              <div key={label}>
                                <p className="font-semibold text-slate-700 dark:text-slate-200">{label}</p>
                                <ul className="mt-1 list-inside list-disc space-y-0.5 text-slate-500 dark:text-slate-400">
                                  {points.map((point) => (
                                    <li key={point}>{point}</li>
                                  ))}
                                </ul>
                              </div>
                            ) : null,
                          )}
                        </div>
                        <p className="mt-3 border-t border-slate-200/70 pt-2 text-[11px] text-slate-400 dark:border-slate-700/60">
                          AI snapshot, not investment advice or a safety guarantee. GMP is unofficial; review the offer documents.
                        </p>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {data ? (
        <p className="mt-4 flex flex-wrap justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Source:{' '}
            <a className="underline underline-offset-2 hover:text-teal-500" href={data.source_url} target="_blank" rel="noreferrer">
              {data.source_name}
            </a>{' '}
            · Applicant counts unavailable
          </span>
          <span>Fetched {new Date(data.fetched_at).toLocaleString('en-IN')}</span>
        </p>
      ) : null}
    </section>
  )
}
