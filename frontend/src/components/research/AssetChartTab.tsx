import type { CompanyOverview, CompanyTechnicals } from '../../lib/api'
import { formatINR } from '../../lib/format'
import { figure, rsiTone, trendLabel, trendTone } from '../../lib/researchLabels'
import { TradingViewChart } from '../ui/TradingViewChart'
import { AINote, CARD, SectionTitle, ToneBadge, changeClass } from './researchUi'

const rupees = (value: number | null) => (value == null ? 'Not available' : formatINR(value))

export default function AssetChartTab({ overview, technicals, note }: {
  overview: CompanyOverview
  technicals: CompanyTechnicals
  note: string | null
}) {
  const averages = [
    ['20-day average', technicals.sma_20, technicals.price_vs_sma20_pct],
    ['50-day average', technicals.sma_50, technicals.price_vs_sma50_pct],
    ['200-day average', technicals.sma_200, technicals.price_vs_sma200_pct],
  ] as const

  return (
    <div className="space-y-5">
      <section className={CARD}>
        <TradingViewChart symbol={overview.symbol} currentPrice={overview.current_price} height={420} showToolbar />
        <AINote text={note} />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={CARD}>
          <SectionTitle>Trend</SectionTitle>
          <ul className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
            {([['Short term', technicals.trend_short_term], ['Long term', technicals.trend_long_term]] as const).map(([name, label]) => (
              <li key={name} className="flex items-center justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{name}</span>
                <ToneBadge tone={trendTone(label)}>{trendLabel(label)}</ToneBadge>
              </li>
            ))}
            {averages.map(([name, value, distance]) => (
              <li key={name} className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{name}</span>
                <span className="flex items-baseline gap-3 font-mono">
                  <span className="font-semibold text-slate-900 dark:text-white">{rupees(value)}</span>
                  {distance != null ? (
                    <span className={changeClass(distance)}>
                      price {Math.abs(distance).toFixed(1)}% {distance >= 0 ? 'above' : 'below'}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className={CARD}>
          <SectionTitle>Momentum</SectionTitle>
          <ul className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
            <li className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">RSI (14 days)</div>
                <div className="mt-0.5 text-slate-500 dark:text-slate-400">Over 70 has risen fast, under 30 has fallen fast.</div>
              </div>
              <span className="flex shrink-0 items-center gap-2.5">
                <span className="font-mono font-semibold text-slate-900 dark:text-white">{figure(technicals.rsi_14, '', 1)}</span>
                {technicals.rsi_14 != null ? (
                  <ToneBadge tone={rsiTone(technicals.rsi_condition)}>{technicals.rsi_condition}</ToneBadge>
                ) : null}
              </span>
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">MACD (12, 26, 9)</div>
                <div className="mt-0.5 font-mono text-slate-500 dark:text-slate-400">
                  Line {figure(technicals.macd)} · Signal {figure(technicals.macd_signal)} · Gap {figure(technicals.macd_histogram)}
                </div>
              </div>
              {technicals.macd != null ? (
                <ToneBadge tone={trendTone(technicals.macd_trend)}>
                  {trendTone(technicals.macd_trend) === 'good' ? 'Improving' : trendTone(technicals.macd_trend) === 'bad' ? 'Weakening' : 'Neutral'}
                </ToneBadge>
              ) : null}
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">Volume</div>
                <div className="mt-0.5 text-slate-500 dark:text-slate-400">Latest day compared with the 20-day average.</div>
              </div>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">{figure(technicals.volume_ratio, 'x', 1)}</span>
            </li>
          </ul>
        </section>
      </div>
    </div>
  )
}
