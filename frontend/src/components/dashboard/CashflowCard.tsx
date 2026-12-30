import { Bar as ChartBar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { AnalyticsSummary, DashboardSummary } from '../../lib/api'
import { biggestSpendRise, num } from '../../lib/dashboard'
import { formatINRShort, formatPct } from '../../lib/format'
import { formatMonth } from './dates'
import { Bar, Card, CardHeader, Empty, Loading, QuietButton, Stat, Tile, mutedText, tooltipBox, useFigures } from './ui'

const COLORS = { income: '#14b8a6', spend: '#fb7185', saved: '#38bdf8' }
const SPEND_COLORS = ['#f43f5e', '#f97316', '#a855f7', '#06b6d4', '#eab308']

export default function CashflowCard({ summary, analytics, loading, onOpen }: {
  summary: DashboardSummary | null; analytics: AnalyticsSummary | undefined; loading: boolean; onOpen?: () => void
}) {
  const { privacyMode, hide, money } = useFigures()
  const metrics = summary?.cashflow_metrics
  const current = metrics?.current.has_data ? metrics.current : null
  const average = metrics?.average.has_data ? metrics.average : null
  const flow = analytics?.cashflow_analytics
  const months = metrics?.average.months_count ?? flow?.months_count ?? 0
  const trend = (flow?.monthly_trend ?? []).slice(-6).map((row) => ({
    label: formatMonth(row.month), income: num(row.income), spend: num(row.expense), saved: num(row.net_savings),
  }))
  const top = (flow?.top_spending_categories ?? []).slice(0, 5)
  const rise = flow && current ? biggestSpendRise(flow.current_expense_by_category, flow.average_expense_by_category) : null

  const stat = (key: 'income' | 'expense' | 'net_savings') => (current ? money(num(current[key])) : '—')
  const avg = (key: 'income' | 'expense' | 'net_savings') => (average ? `Avg ${money(num(average[key]))}` : undefined)

  return (
    <Card>
      <CardHeader
        title="Monthly cashflow"
        note={months > 0 ? `${current ? `${formatMonth(metrics?.current_month, 'long')} · ` : ''}${months} tracked month${months === 1 ? '' : 's'}` : undefined}
        action={<QuietButton onClick={onOpen}>View cashflow</QuietButton>}
      />
      {loading ? <Loading className="h-64" /> : trend.length === 0 && !current ? <Empty>No income or spending recorded yet.</Empty> : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Stat label="Income" value={stat('income')} note={avg('income')} tone="teal" />
            <Stat label="Spend" value={stat('expense')} note={avg('expense')} tone="rose" />
            <Stat label="Saved" value={stat('net_savings')} note={avg('net_savings')} tone="sky" />
            <Stat
              label="Savings rate"
              value={current?.savings_rate != null ? hide(formatPct(num(current.savings_rate))) : '—'}
              note={average?.savings_rate != null ? `Avg ${hide(formatPct(num(average.savings_rate)))}` : undefined}
            />
          </div>
          <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
            <Tile className="flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <h3 className="font-semibold text-slate-900 dark:text-white">Income vs spend</h3>
                <div className={`flex gap-3 ${mutedText}`}>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: COLORS.income }} />Income</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: COLORS.spend }} />Spend</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: COLORS.saved }} />Saved</span>
                </div>
              </div>
              <div className="mt-3 h-[220px] sm:h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={trend} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barGap={4}>
                    <CartesianGrid stroke="rgba(148,163,184,0.16)" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#7c8ba1', fontSize: 12 }} />
                    <YAxis width={56} tickCount={4} tickLine={false} axisLine={false} tick={{ fill: '#7c8ba1', fontSize: 11 }} tickFormatter={(value) => (privacyMode ? '••' : formatINRShort(Number(value)))} />
                    <Tooltip
                      cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                      content={({ active, payload, label }) => active && payload?.length ? (
                        <div className={tooltipBox}>
                          <div className="font-semibold text-slate-900 dark:text-white">{label}</div>
                          {payload.map((row) => (
                            <div key={String(row.dataKey)} className="mt-1 flex justify-between gap-4">
                              <span className={mutedText}>{row.name}</span>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">{money(Number(row.value))}</span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    />
                    <ChartBar dataKey="income" name="Income" fill={COLORS.income} radius={[3, 3, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                    <ChartBar dataKey="spend" name="Spend" fill={COLORS.spend} radius={[3, 3, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                    <Line dataKey="saved" name="Saved" stroke={COLORS.saved} strokeWidth={2.5} dot={{ r: 3, fill: COLORS.saved, strokeWidth: 0 }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Tile>
            <Tile className="flex flex-col">
              <div className="flex items-baseline justify-between text-[13px]">
                <h3 className="font-semibold text-slate-900 dark:text-white">Top spend</h3>
                <span className={mutedText}>Monthly average</span>
              </div>
              <div className="mt-3 flex flex-1 flex-col justify-evenly gap-3.5">
                {top.length === 0 ? <Empty>No spending yet.</Empty> : top.map((item, index) => {
                  const pct = num(item.percentage_of_avg_spend)
                  return (
                    <div key={item.category}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
                        <span className="truncate text-slate-700 dark:text-slate-100">{item.category}</span>
                        <span className="shrink-0 font-mono font-semibold text-slate-900 dark:text-white">{money(num(item.average_amount))} · {hide(`${pct.toFixed(0)}%`)}</span>
                      </div>
                      <Bar pct={pct} color={SPEND_COLORS[index]} />
                    </div>
                  )
                })}
              </div>
              {rise ? (
                <p className={`mt-4 text-[13px] leading-snug ${mutedText}`}>
                  {rise.category} is {hide(`${rise.changePct.toFixed(0)}%`)} above its average this month, at {hide(`${rise.shareOfSpend.toFixed(0)}%`)} of total spend.
                </p>
              ) : null}
            </Tile>
          </div>
        </>
      )}
    </Card>
  )
}
