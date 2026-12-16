import { CheckCircle2, ExternalLink, Newspaper, TrendingUp, TriangleAlert, Users } from 'lucide-react'
import type {
  AIAnalystCall,
  AIResearchPoint,
  AIResearchReport,
  AIResearchSource,
  AIResearchTone,
  AnalystConsensus,
} from '../../lib/api'

const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500'
const CARD_CONTAINER =
  'rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-7'

const STANCE = {
  bullish: { label: 'Bullish', className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300' },
  neutral: { label: 'Neutral', className: 'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-200' },
  bearish: { label: 'Bearish', className: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300' },
} as const

const CALL = {
  buy: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300',
  hold: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300',
  sell: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300',
} as const

const TONE_BORDER: Record<AIResearchTone, string> = {
  positive: 'border-l-emerald-500',
  neutral: 'border-l-slate-400',
  negative: 'border-l-rose-500',
}

const TONE_DOT: Record<AIResearchTone, string> = {
  positive: 'bg-emerald-500',
  neutral: 'bg-slate-400',
  negative: 'bg-rose-500',
}

const rupees = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

function formatDate(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

function SourceChips({ ids, sources }: { ids: string[]; sources: Map<string, AIResearchSource> }) {
  const items = ids.map((id) => sources.get(id)).filter((s): s is AIResearchSource => Boolean(s))
  if (items.length === 0) return null
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {items.map((source) => {
        const label =
          source.id === 'fundamentals'
            ? 'Company financials'
            : [source.name, formatDate(source.data_as_of)].filter(Boolean).join(' · ')
        const chip =
          'inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400'
        return source.url ? (
          <a
            key={source.id}
            href={source.url}
            target="_blank"
            rel="noreferrer"
            title={source.title ?? undefined}
            className={`${chip} hover:text-teal-700 dark:hover:text-teal-300`}
          >
            {label} <ExternalLink className="h-2.5 w-2.5" />
          </a>
        ) : (
          <span key={source.id} className={chip}>
            {label}
          </span>
        )
      })}
    </div>
  )
}

function ConsensusCard({ consensus }: { consensus: AnalystConsensus | null }) {
  if (!consensus || !consensus.analysts_count) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 p-6 text-xs text-slate-400 dark:border-slate-700">
        No analyst consensus available for this asset.
      </div>
    )
  }
  const { target_low: low, target_high: high, current_price: price, target_mean: mean, upside_pct: upside } = consensus
  const hasRange = low != null && high != null && high > low
  const position = (value: number) =>
    `${Math.min(Math.max(((value - (low ?? 0)) / ((high ?? 1) - (low ?? 0))) * 100, 0), 100)}%`

  return (
    <div className={CARD_CONTAINER}>
      <div className={`flex items-center gap-2 ${LABEL}`}>
        <Users className="h-3.5 w-3.5 text-teal-500" /> Analyst Consensus
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <div className="text-2xl font-bold capitalize text-slate-900 dark:text-white">{consensus.rating ?? '—'}</div>
          <div className="mt-0.5 text-xs text-slate-400">{consensus.analysts_count} analysts</div>
        </div>
        {mean != null && (
          <div className="text-right">
            <div className={LABEL}>Avg Target</div>
            <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">{rupees(mean)}</div>
            {upside != null && (
              <div className={`font-mono text-xs font-semibold ${upside >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {upside >= 0 ? '+' : ''}
                {upside.toFixed(1)}% {upside >= 0 ? 'upside' : 'downside'}
              </div>
            )}
          </div>
        )}
      </div>
      {hasRange && (
        <div className="mt-5">
          <div className="relative h-2 rounded-full bg-linear-to-r from-rose-200 via-amber-200 to-emerald-200 dark:from-rose-900 dark:via-amber-900 dark:to-emerald-900">
            {price != null && (
              <span
                className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded bg-slate-900 dark:bg-white"
                style={{ left: position(price) }}
                title={`Current ${rupees(price)}`}
              />
            )}
          </div>
          <div className="mt-2 flex justify-between font-mono text-[11px] text-slate-500">
            <span>Low {rupees(low!)}</span>
            {price != null && <span className="font-semibold text-slate-700 dark:text-slate-300">Now {rupees(price)}</span>}
            <span>High {rupees(high!)}</span>
          </div>
        </div>
      )}
      <p className="mt-4 text-[11px] text-slate-400">From Yahoo Finance analyst data — not AI-generated.</p>
    </div>
  )
}

function AnalystCalls({ calls, sources }: { calls: AIAnalystCall[]; sources: Map<string, AIResearchSource> }) {
  return (
    <div className={CARD_CONTAINER}>
      <div className={`flex items-center gap-2 ${LABEL}`}>
        <TrendingUp className="h-3.5 w-3.5 text-teal-500" /> Brokerage Calls in the News
      </div>
      {calls.length === 0 ? (
        <p className="mt-4 text-xs text-slate-400">No explicit buy / sell / hold calls in the last 30 days of headlines.</p>
      ) : (
        <ul className="mt-4 space-y-3.5">
          {calls.map((call, index) => {
            const source = sources.get(call.source_id)
            return (
              <li key={`${call.broker}-${index}`} className="text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{call.broker}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ring-1 ring-inset ${CALL[call.call]}`}>
                    {call.call}
                  </span>
                  {call.target_price != null && (
                    <span className="font-mono text-slate-600 dark:text-slate-300">Target {rupees(call.target_price)}</span>
                  )}
                </div>
                {source && (
                  <a
                    href={source.url ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block leading-snug text-slate-500 hover:text-teal-600 dark:hover:text-teal-300"
                  >
                    “{source.title}” — {source.name}
                    {source.data_as_of ? `, ${formatDate(source.data_as_of)}` : ''}
                  </a>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function PointList({ points, sources }: { points: AIResearchPoint[]; sources: Map<string, AIResearchSource> }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {points.map((point, index) => (
        <div
          key={`${point.title}-${index}`}
          className={`rounded-2xl border border-l-4 border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 ${TONE_BORDER[point.tone]}`}
        >
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT[point.tone]}`} />
            <h5 className="text-sm font-semibold text-slate-900 dark:text-white">{point.title}</h5>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{point.detail}</p>
          <SourceChips ids={point.source_ids} sources={sources} />
        </div>
      ))}
    </div>
  )
}

export default function AIResearchReportView({ report }: { report: AIResearchReport }) {
  const content = report.report
  const sources = new Map(report.evidence_sources.map((source) => [source.id, source]))
  const headlines = report.evidence_sources.filter((source) => source.id !== 'fundamentals')
  const stance = STANCE[content.stance] ?? STANCE.neutral

  return (
    <div className="space-y-6">
      <div className={CARD_CONTAINER}>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${stance.className}`}>
            {stance.label}
          </span>
          <p className="flex-1 text-sm font-semibold leading-snug text-slate-900 dark:text-white sm:text-base">
            {content.headline}
          </p>
        </div>
        <p className="mt-2.5 text-xs text-slate-400">
          Generated {new Date(report.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
          {' · '}
          {headlines.length} news source{headlines.length === 1 ? '' : 's'} from the last 30 days
          {report.cached ? ' · saved report' : ''}
        </p>
      </div>

      {report.asset_type === 'STOCK' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <ConsensusCard consensus={report.consensus} />
          <AnalystCalls calls={content.analyst_calls} sources={sources} />
        </div>
      )}

      {content.performance.length > 0 && (
        <section>
          <h4 className={`mb-3 ${LABEL}`}>How the Company is Doing</h4>
          <PointList points={content.performance} sources={sources} />
        </section>
      )}

      <section>
        <h4 className={`mb-3 flex items-center gap-1.5 ${LABEL}`}>
          <Newspaper className="h-3.5 w-3.5 text-teal-500" /> In the News
        </h4>
        {content.news.length > 0 ? (
          <PointList points={content.news} sources={sources} />
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-300 p-5 text-xs text-slate-400 dark:border-slate-700">
            No relevant news found in the last 30 days.
          </p>
        )}
      </section>

      {(content.bull_points.length > 0 || content.bear_points.length > 0) && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-6 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> Why it Could Work
            </h4>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-emerald-900 dark:text-emerald-100">
              {content.bull_points.map((point) => (
                <li key={point}>• {point}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl border border-rose-200 bg-rose-50/60 p-6 dark:border-rose-900/50 dark:bg-rose-950/20">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-rose-800 dark:text-rose-300">
              <TriangleAlert className="h-4 w-4" /> What Could Go Wrong
            </h4>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-rose-900 dark:text-rose-100">
              {content.bear_points.map((point) => (
                <li key={point}>• {point}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {headlines.length > 0 && (
        <details className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-xs dark:border-slate-800 dark:bg-slate-900/60">
          <summary className="cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
            All {headlines.length} headlines used
          </summary>
          <ul className="mt-3 space-y-2">
            {headlines.map((source) => (
              <li key={source.id} className="flex justify-between gap-3 text-slate-600 dark:text-slate-400">
                <a href={source.url ?? undefined} target="_blank" rel="noreferrer" className="hover:text-teal-600 dark:hover:text-teal-300">
                  {source.title}
                </a>
                <span className="shrink-0 text-slate-400">
                  {source.name}
                  {source.data_as_of ? ` · ${formatDate(source.data_as_of)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="text-xs leading-relaxed text-slate-400">
        AI summary of public news headlines (Google News) and market data (Yahoo Finance). Headlines may be incomplete or delayed — open the source before acting. Not investment advice.
      </p>
    </div>
  )
}
