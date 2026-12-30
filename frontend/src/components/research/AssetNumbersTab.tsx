import { useState } from 'react'
import type { AIResearchContent, CompanyResearchBundle, FinancialStatementRow } from '../../lib/api'
import { formatCrores, formatINR } from '../../lib/format'
import { NOT_AVAILABLE, figure, indicatorBadge, riskTone } from '../../lib/researchLabels'
import { useCompanyPeersQuery } from '../../queries/hooks'
import { AINote, CARD, FigureList, LABEL, Segmented, SectionTitle, TILE, ToneBadge, changeClass } from './researchUi'

const crores = (value: number | null | undefined) => (value == null ? NOT_AVAILABLE : formatCrores(value))
const rupees = (value: number | null | undefined) => (value == null ? NOT_AVAILABLE : formatINR(value))
const TH = 'px-3 py-2.5 text-right font-semibold first:text-left'
const TD = 'px-3 py-2.5 text-right font-mono text-slate-900 dark:text-white'

function ResultsTable({ rows }: { rows: FinancialStatementRow[] }) {
  if (rows.length === 0) return <p className="mt-4 text-xs text-slate-400">Yahoo Finance has no results for this period.</p>
  const cell = (value: number | null | undefined) => (value == null ? '—' : formatCrores(value))
  // Yahoo often leaves a whole figure out, and an empty column says nothing.
  const columns = ([
    ['Revenue', (row) => cell(row.revenue)],
    ['Operating profit', (row) => cell(row.operating_income)],
    ['Net profit', (row) => cell(row.net_income)],
    ['Earnings per share', (row) => (row.eps == null ? '—' : `₹${row.eps}`)],
  ] as [string, (row: FinancialStatementRow) => string][]).filter(([, show]) => rows.some((row) => show(row) !== '—'))
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[440px] text-xs">
        <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <tr>
            <th className={TH}>Period</th>
            {columns.map(([name]) => <th key={name} className={TH}>{name}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
          {rows.map((row) => (
            <tr key={row.period}>
              <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200">{row.period}</td>
              {columns.map(([name, show]) => <td key={name} className={TD}>{show(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Peers({ symbol, onSelect }: { symbol: string; onSelect: (symbol: string) => void }) {
  const { data: peers = [], isLoading } = useCompanyPeersQuery(symbol)
  if (!isLoading && peers.length === 0) return null
  return (
    <section className={CARD}>
      <SectionTitle>Similar companies</SectionTitle>
      {isLoading ? (
        <p className="mt-4 text-xs text-slate-400">Loading similar companies…</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                {['Company', 'Price', 'P/E', 'P/B', 'Return on equity', 'Market value'].map((name) => (
                  <th key={name} className={TH}>{name}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {peers.map((peer) => (
                <tr key={peer.symbol}>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => onSelect(peer.symbol)}
                      className="text-left font-semibold text-slate-900 hover:text-teal-600 dark:text-white dark:hover:text-teal-300"
                    >
                      {peer.name}
                    </button>
                  </td>
                  <td className={TD}>{peer.current_price == null ? '—' : formatINR(peer.current_price)}</td>
                  <td className={TD}>{peer.pe_trailing == null ? '—' : figure(peer.pe_trailing, 'x', 1)}</td>
                  <td className={TD}>{peer.price_to_book == null ? '—' : figure(peer.price_to_book, 'x', 1)}</td>
                  <td className={TD}>{peer.roe == null ? '—' : figure(peer.roe, '%', 1)}</td>
                  <td className={TD}>{peer.market_cap_cr == null ? '—' : formatCrores(peer.market_cap_cr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default function AssetNumbersTab({ bundle, notes, onSelect }: {
  bundle: CompanyResearchBundle
  notes: AIResearchContent['section_notes'] | null
  onSelect: (symbol: string) => void
}) {
  const { overview, fundamentals: funds, valuation, risk } = bundle
  const [period, setPeriod] = useState<'annual' | 'quarterly'>('quarterly')
  const isStock = overview.asset_type === 'STOCK'
  const rows = period === 'annual' ? funds.annual_statements : funds.quarterly_statements
  const newestIsOld = rows[0]?.is_old ?? false
  const notUsed = funds.ratios_not_used_for ? `Not used for ${funds.ratios_not_used_for === 'banks' ? 'banks' : 'ETFs'}` : null
  const growth = (value: number | null) => (funds.growth_is_old ? NOT_AVAILABLE : figure(value, '%', 1))

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Day high', rupees(overview.day_high)],
          ['Day low', rupees(overview.day_low)],
          ['52-week high', rupees(overview.fifty_two_week_high)],
          ['52-week low', rupees(overview.fifty_two_week_low)],
          ['Market value', crores(funds.market_cap_cr)],
          ['Average volume', overview.avg_volume == null ? NOT_AVAILABLE : overview.avg_volume.toLocaleString('en-IN')],
        ].map(([name, value]) => (
          <div key={name} className={TILE}>
            <div className={LABEL}>{name}</div>
            <div className="mt-1.5 font-mono text-sm font-bold text-slate-900 dark:text-white">{value}</div>
          </div>
        ))}
      </div>

      {isStock ? (
        <section className={CARD}>
          <SectionTitle
            aside={
              <Segmented
                label="Results period"
                options={[['quarterly', 'Quarterly'], ['annual', 'Yearly']] as const}
                value={period}
                onChange={setPeriod}
              />
            }
          >
            <span className="mr-2">Results</span>
            {newestIsOld ? <ToneBadge tone="warn">Old data</ToneBadge> : null}
          </SectionTitle>
          {newestIsOld ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              The newest results Yahoo Finance has here are for {rows[0].period}. The company has probably reported since.
            </p>
          ) : null}
          <ResultsTable rows={rows} />
        </section>
      ) : null}

      {isStock ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className={CARD}>
            <SectionTitle>Valuation</SectionTitle>
            <AINote text={notes?.valuation} />
            <FigureList
              rows={[
                ['P/E (past year)', figure(funds.pe_trailing, 'x', 1)],
                ['P/E (expected)', figure(funds.pe_forward, 'x', 1)],
                ['Price to book', figure(funds.price_to_book, 'x', 1)],
                ['EV / EBITDA', figure(funds.ev_to_ebitda, 'x', 1)],
                ['PEG ratio', figure(funds.peg_ratio, 'x', 1)],
                ['Earnings per share', rupees(funds.eps_trailing)],
                ['Expected earnings per share', rupees(funds.eps_forward)],
                ['Book value per share', rupees(funds.book_value)],
                ['Graham number', rupees(valuation.graham_number)],
                ['Dividend yield', figure(funds.dividend_yield, '%')],
                ['Dividend per share', rupees(funds.dividend_rate)],
              ]}
            />
          </section>

          <section className={CARD}>
            <SectionTitle
              aside={funds.growth_as_of && !funds.growth_is_old ? (
                <span className="text-xs text-slate-400">Growth: quarter to {funds.results_to}</span>
              ) : null}
            >
              Financial health
            </SectionTitle>
            <AINote text={notes?.health} />
            <FigureList
              rows={[
                ['Revenue growth (from last year)', growth(funds.revenue_growth_yoy)],
                ['Profit growth (from last year)', growth(funds.earnings_growth_yoy)],
                ['Operating margin', figure(funds.operating_margin, '%', 1)],
                ['Net profit margin', figure(funds.profit_margin, '%', 1)],
                ['Return on equity', figure(funds.roe, '%', 1)],
                ['Return on capital', notUsed ?? figure(funds.roce, '%', 1)],
                ['Total debt', crores(funds.total_debt_cr)],
                ['Total cash', crores(funds.total_cash_cr)],
                ['Debt to equity', notUsed ?? figure(funds.debt_to_equity_ratio, 'x')],
                ['Current ratio', notUsed ?? figure(funds.current_ratio, 'x')],
                ['Free cash flow (latest year)', crores(funds.free_cashflow_cr)],
              ]}
            />
          </section>
        </div>
      ) : null}

      {isStock ? (
        <section className={CARD}>
          <SectionTitle
            aside={valuation.scenarios.length > 0 ? (
              <span className="text-xs text-slate-400">{valuation.analysts_count} analysts · Yahoo Finance</span>
            ) : null}
          >
            Analyst price targets
          </SectionTitle>
          {valuation.scenarios.length > 0 ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {valuation.scenarios.map((scenario) => (
                <div key={scenario.scenario} className={TILE}>
                  <div className={LABEL}>{scenario.scenario}</div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2 font-mono">
                    <span className="text-base font-bold text-slate-900 dark:text-white">{formatINR(scenario.target_price)}</span>
                    <span className={`text-xs font-semibold ${changeClass(scenario.implied_upside_pct)}`}>
                      {scenario.implied_upside_pct > 0 ? '+' : ''}{scenario.implied_upside_pct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-400">{valuation.scenarios_note ?? NOT_AVAILABLE}</p>
          )}
        </section>
      ) : null}

      <section className={CARD}>
        <SectionTitle aside={<ToneBadge tone={riskTone(risk.overall_risk_rating)}>{risk.overall_risk_rating}</ToneBadge>}>
          Risk
        </SectionTitle>
        <AINote text={notes?.risk} />
        <ul className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
          {risk.risk_indicators.map((item) => {
            const badge = indicatorBadge(item.status)
            return (
              <li key={item.name} className="flex items-center justify-between gap-4 py-2.5">
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{item.name}</div>
                  <div className="mt-0.5 text-slate-500 dark:text-slate-400">{item.explanation}</div>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className={badge ? 'font-mono font-semibold text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}>
                    {item.value_display}
                  </span>
                  {badge ? <ToneBadge tone={badge.tone}>{badge.label}</ToneBadge> : null}
                </div>
              </li>
            )
          })}
          <li className="flex items-center justify-between gap-4 py-2.5">
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">Beta</div>
              <div className="mt-0.5 text-slate-500 dark:text-slate-400">Moves with the market at 1. Higher means bigger swings.</div>
            </div>
            <span className={risk.beta == null ? 'text-slate-400 dark:text-slate-500' : 'font-mono font-semibold text-slate-900 dark:text-white'}>
              {figure(risk.beta)}
            </span>
          </li>
        </ul>
      </section>

      {isStock ? <Peers symbol={overview.symbol} onSelect={onSelect} /> : null}

      {overview.description ? (
        <section className={CARD}>
          <SectionTitle>About {overview.name}</SectionTitle>
          <p className="mt-3 max-w-4xl whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {overview.description}
          </p>
        </section>
      ) : null}

      <p className="px-1 text-xs text-slate-400">Figures from Yahoo Finance, updated {funds.last_updated}. They can be late or incomplete.</p>
    </div>
  )
}
