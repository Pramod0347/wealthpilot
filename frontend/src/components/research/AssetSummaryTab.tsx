import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import type {
  AIAnalystCall, AIResearchClaim, AIResearchPoint, AIResearchReport, AIResearchSource, AnalystConsensus,
} from '../../lib/api'
import { madeAt, readClaim, type Tone } from '../../lib/researchLabels'
import { secondaryButtonClass } from '../../styles/buttonStyles'
import { CARD, LABEL, SectionTitle, SourceLinks, ToneBadge, changeClass, shortDate } from './researchUi'

type Sources = Map<string, AIResearchSource>

const STANCE: Record<AIResearchReport['report']['stance'], { label: string; tone: Tone }> = {
  bullish: { label: 'Bullish', tone: 'good' },
  neutral: { label: 'Neutral', tone: 'none' },
  bearish: { label: 'Bearish', tone: 'bad' },
}
const CALL_TONE: Record<AIAnalystCall['call'], Tone> = { buy: 'good', hold: 'warn', sell: 'bad' }
const DOT = { positive: 'bg-emerald-500', neutral: 'bg-slate-400', negative: 'bg-rose-500' }

const rupees = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

function Claims({ title, items, dot, sources }: {
  title: string
  items: (string | AIResearchClaim)[]
  dot: string
  sources: Sources
}) {
  if (items.length === 0) return null
  return (
    <section className={CARD}>
      <SectionTitle>{title}</SectionTitle>
      <ul className="mt-3 space-y-3">
        {items.map(readClaim).map((claim) => (
          <li key={claim.text} className="flex gap-2.5 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
            <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
            <span className="min-w-0">
              {claim.text}
              <SourceLinks ids={claim.source_ids} sources={sources} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Points({ title, points, sources, empty }: {
  title: string
  points: AIResearchPoint[]
  sources: Sources
  empty?: string
}) {
  if (points.length === 0 && !empty) return null
  return (
    <section className={CARD}>
      <SectionTitle>{title}</SectionTitle>
      {points.length === 0 ? <p className="mt-3 text-xs text-slate-400">{empty}</p> : null}
      <ul className="mt-3 space-y-4">
        {points.map((point, index) => (
          <li key={`${point.title}-${index}`} className="flex gap-2.5">
            <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${DOT[point.tone]}`} />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-slate-900 dark:text-white">{point.title}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{point.detail}</p>
              <SourceLinks ids={point.source_ids} sources={sources} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Consensus({ consensus }: { consensus: AnalystConsensus | null }) {
  if (!consensus?.analysts_count) {
    return (
      <section className={CARD}>
        <SectionTitle>What analysts say</SectionTitle>
        <p className="mt-3 text-xs text-slate-400">No analyst ratings are available.</p>
      </section>
    )
  }
  const { target_low: low, target_high: high, current_price: price, target_mean: mean, upside_pct: upside } = consensus
  const range = low != null && high != null && high > low ? { low, high } : null
  const position = range && price != null
    ? Math.min(Math.max(((price - range.low) / (range.high - range.low)) * 100, 0), 100)
    : null
  return (
    <section className={CARD}>
      <SectionTitle aside={<span className="text-xs text-slate-400">{consensus.analysts_count} analysts · Yahoo Finance</span>}>
        What analysts say
      </SectionTitle>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="text-xl font-bold capitalize text-slate-900 dark:text-white">{consensus.rating ?? 'No rating'}</div>
        {mean != null ? (
          <div className="text-right">
            <div className={LABEL}>Average target</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 dark:text-white">
              {rupees(mean)}{' '}
              {upside != null ? (
                <span className={`text-xs font-semibold ${changeClass(upside)}`}>
                  {upside > 0 ? '+' : ''}{upside.toFixed(1)}%
                </span>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      {range ? (
        <div className="mt-4">
          <div className="relative h-1.5 rounded-full bg-slate-200 dark:bg-slate-700">
            {position != null ? (
              <span
                className="absolute -top-1 h-3.5 w-1 -translate-x-1/2 rounded bg-teal-500"
                style={{ left: `${position}%` }}
              />
            ) : null}
          </div>
          <div className="mt-2 flex justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
            <span>Low {rupees(range.low)}</span>
            {price != null ? <span className="font-semibold text-teal-600 dark:text-teal-400">Now {rupees(price)}</span> : null}
            <span>High {rupees(range.high)}</span>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function BrokerCalls({ calls, sources }: { calls: AIAnalystCall[]; sources: Sources }) {
  return (
    <section className={CARD}>
      <SectionTitle>Brokerage calls in the news</SectionTitle>
      {calls.length === 0 ? (
        <p className="mt-3 text-xs text-slate-400">No buy, hold or sell calls in the last 30 days of headlines.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {calls.map((call, index) => {
            const source = sources.get(call.source_id)
            return (
              <li key={`${call.broker}-${index}`} className="text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{call.broker}</span>
                  <ToneBadge tone={CALL_TONE[call.call]}>{call.call[0].toUpperCase() + call.call.slice(1)}</ToneBadge>
                  {call.target_price != null ? (
                    <span className="font-mono text-slate-600 dark:text-slate-300">Target {rupees(call.target_price)}</span>
                  ) : null}
                </div>
                {source ? (
                  <a
                    href={source.url ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block leading-snug text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-300"
                  >
                    {source.title} ({[source.name, shortDate(source.data_as_of)].filter(Boolean).join(', ')})
                  </a>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function Skeleton() {
  return (
    <div className={CARD} role="status">
      <p className="text-sm font-semibold text-slate-900 dark:text-white">Reading the latest figures and news…</p>
      <p className="mt-1 text-xs text-slate-400">This takes about half a minute. Numbers and Chart are ready now.</p>
      <div className="mt-5 animate-pulse space-y-2.5">
        {['w-3/4', 'w-full', 'w-5/6'].map((width) => (
          <div key={width} className={`h-3 rounded bg-slate-200 dark:bg-slate-800 ${width}`} />
        ))}
      </div>
    </div>
  )
}

export default function AssetSummaryTab({ report, older, isMaking, error, onRefresh }: {
  /** Today's report, or the last saved one while today's is being made. */
  report: AIResearchReport | null
  older: AIResearchReport[]
  isMaking: boolean
  error: string | null
  onRefresh: () => void
}) {
  const [openedId, setOpenedId] = useState<number | null>(null)
  const shown = older.find((item) => item.id === openedId) ?? report

  const problem = error && !isMaking ? (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200"
    >
      <span>
        {error} {report ? `Showing the report made ${madeAt(report.created_at)}.` : 'Numbers and Chart still work.'}
      </span>
      <button type="button" onClick={onRefresh} className="font-semibold underline underline-offset-2">Try again</button>
    </div>
  ) : null

  if (!shown) return problem ?? <Skeleton />

  const content = shown.report
  const sources: Sources = new Map(shown.evidence_sources.map((source) => [source.id, source]))
  const headlines = shown.evidence_sources.filter((source) => source.title)
  const stance = STANCE[content.stance] ?? STANCE.neutral
  const others = [report, ...older].filter((item): item is AIResearchReport => item !== null && item.id !== shown.id)

  return (
    <div className="space-y-5">
      {problem}

      <section className={CARD}>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <ToneBadge tone={stance.tone}>{stance.label}</ToneBadge>
          <p className="min-w-0 flex-1 basis-64 text-base font-semibold leading-snug text-slate-900 dark:text-white sm:text-lg">
            {content.headline}
          </p>
        </div>
        {content.summary ? (
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{content.summary}</p>
        ) : null}
        {shown.data_gaps.length > 0 ? (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-amber-600 dark:text-amber-400">Missing or out of date:</span>{' '}
            {shown.data_gaps.join(' · ')}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <p className="text-xs text-slate-400">
            {isMaking
              ? `Making a new summary. This one is from ${madeAt(shown.created_at)}.`
              : [
                  `Made ${madeAt(shown.created_at)}`,
                  `${shown.headline_count} headline${shown.headline_count === 1 ? '' : 's'}`,
                  shown.results_to ? `results to ${shown.results_to}` : null,
                ].filter(Boolean).join(' · ')}
          </p>
          <button
            type="button"
            onClick={() => {
              setOpenedId(null)
              onRefresh()
            }}
            disabled={isMaking}
            className={`${secondaryButtonClass} !px-3 !py-1.5 !text-xs`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isMaking ? 'animate-spin' : ''}`} />
            {isMaking ? 'Working…' : 'Refresh'}
          </button>
        </div>
      </section>

      {shown.changes ? (
        <section className="rounded-3xl border border-teal-500/25 bg-teal-500/5 px-5 py-4 sm:px-6">
          <SectionTitle>Since your last report ({shown.changes.since})</SectionTitle>
          {shown.changes.items.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-slate-700 dark:text-slate-200">
              {shown.changes.items.map((change) => <li key={change}>{change}</li>)}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Nothing important has changed.</p>
          )}
        </section>
      ) : null}

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Claims title="Strengths" items={content.bull_points} dot="bg-emerald-500" sources={sources} />
        <Claims title="Risks" items={content.bear_points} dot="bg-rose-500" sources={sources} />
        <Claims title="Watch next" items={content.watch_next} dot="bg-amber-500" sources={sources} />
      </div>

      {shown.asset_type === 'STOCK' ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Consensus consensus={shown.consensus} />
          <BrokerCalls calls={content.analyst_calls} sources={sources} />
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Points title="How the company is doing" points={content.performance} sources={sources} />
        <Points title="In the news" points={content.news} sources={sources} empty="No relevant news in the last 30 days." />
      </div>

      <div className="space-y-3 px-1 text-xs text-slate-500 dark:text-slate-400">
        {others.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span>Other reports:</span>
            {others.slice(0, 8).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setOpenedId(item.id === report?.id ? null : item.id)}
                className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {madeAt(item.created_at)}
              </button>
            ))}
          </div>
        ) : null}
        {headlines.length > 0 ? (
          <details>
            <summary className="cursor-pointer font-medium hover:text-slate-900 dark:hover:text-white">
              All {headlines.length} headlines used
            </summary>
            <ul className="mt-2 space-y-1.5">
              {headlines.map((source) => (
                <li key={source.id}>
                  <a href={source.url ?? undefined} target="_blank" rel="noreferrer" className="hover:text-teal-600 dark:hover:text-teal-300">
                    {source.title}
                  </a>{' '}
                  <span className="text-slate-400">{[source.name, shortDate(source.data_as_of)].filter(Boolean).join(', ')}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <p className="text-slate-400">
          Written by AI from public headlines and Yahoo Finance figures, never your portfolio. It can be wrong or incomplete. Not investment advice.
        </p>
      </div>
    </div>
  )
}
