import type { PortfolioInsights } from '../../lib/api'
import type { RedStock } from '../../lib/dashboard'
import { maskSensitiveText } from '../../utils/privacy'
import { Card, CardHeader, Empty, Loading, Pill, QuietButton, Tile, labelText, mutedText, toneText, useFigures, type Tone } from './ui'

const VERDICT: Record<NonNullable<RedStock['verdict']>, { label: string; tone: Tone }> = {
  weak: { label: 'Weak', tone: 'rose' },
  mixed: { label: 'Mixed', tone: 'amber' },
  has_potential: { label: 'Has potential', tone: 'teal' },
}

const COLUMNS = 'md:grid-cols-[minmax(0,1.5fr)_84px_116px_minmax(0,2.6fr)]'

export function RedStocksCard({ stocks, loading }: { stocks: RedStock[]; loading: boolean }) {
  const { signedPct, hide, trend } = useFigures()
  return (
    <Card className="flex flex-col">
      <CardHeader title="Stocks in the red" action={<span className={`hidden text-[13px] sm:inline ${mutedText}`}>Weak, or worth holding?</span>} />
      {loading ? <Loading className="h-48" /> : stocks.length === 0 ? <Empty>None of your stocks are at a loss.</Empty> : (
        <div className="flex flex-1 flex-col">
          <div className={`hidden gap-4 pb-2.5 md:grid ${COLUMNS} ${labelText}`}><span>Stock</span><span>Return</span><span>Verdict</span><span>Why</span></div>
          <ul className="grid flex-1 auto-rows-fr divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
            {stocks.map((stock) => (
              <li key={stock.symbol} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-3 ${COLUMNS}`}>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{stock.symbol}</div>
                  <div className={`truncate text-[13px] ${mutedText}`} title={stock.name}>
                    {stock.weightPct !== null ? `${hide(`${stock.weightPct.toFixed(1)}%`)} of portfolio` : stock.name}
                  </div>
                </div>
                <div className={`font-mono text-sm font-semibold tabular-nums ${toneText[trend(stock.returnPct)]}`}>{signedPct(stock.returnPct)}</div>
                <div className="col-span-2 md:col-span-1">{stock.verdict ? <Pill tone={VERDICT[stock.verdict].tone}>{VERDICT[stock.verdict].label}</Pill> : <span className={`text-[13px] ${mutedText}`}>Not rated yet</span>}</div>
                <div className="col-span-2 text-[13px] leading-snug md:col-span-1">
                  {stock.reason ? <div className="text-slate-700 dark:text-slate-100">{stock.reason}</div> : null}
                  {stock.signals.length > 0 ? <div className={`mt-0.5 ${mutedText}`}>{stock.signals.join(' · ')}</div> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}

export function InsightsCard({ insights, loading, generating, error, onRefresh }: {
  insights: PortfolioInsights | null; loading: boolean; generating: boolean; error: string | null; onRefresh: () => void
}) {
  const { privacyMode } = useFigures()
  const mask = (text: string) => maskSensitiveText(text, privacyMode)
  const content = insights?.content
  return (
    <Card className="flex flex-col">
      <CardHeader title="AI insights" tone="purple" action={<QuietButton onClick={onRefresh} disabled={generating || loading}>{generating ? 'Thinking…' : 'Refresh'}</QuietButton>} />
      {error ? <p role="alert" className="mb-3 text-[13px] text-amber-700 dark:text-amber-300">{error}</p> : null}
      {content ? (
        <>
          <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">{mask(content.headline)}</p>
          <div className="mt-4 grid gap-3 md:grid-cols-3 xl:grid-cols-1">
            {content.insights.slice(0, 3).map((item) => (
              <Tile key={item.title}>
                <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white">{mask(item.title)}</h3>
                <p className={`mt-0.5 text-[13px] leading-snug ${mutedText}`}>{mask(item.detail)}</p>
              </Tile>
            ))}
          </div>
        </>
      ) : loading || generating ? <Loading className="h-48" /> : error ? null : <Empty>No insights yet.</Empty>}
      <p className={`mt-auto pt-4 text-xs leading-relaxed ${mutedText}`}>
        {insights ? `Updated ${new Date(insights.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}. ` : ''}
        Only percentages and public stock data are shared with Google Gemini. AI-generated, not investment advice.
      </p>
    </Card>
  )
}
