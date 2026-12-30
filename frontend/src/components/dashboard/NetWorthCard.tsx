import { useMemo, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DashboardSummary, PortfolioRange } from '../../lib/api'
import { daysBetween, num, portfolioPoints, spreadTicks, type PortfolioPoint, type WealthSplit } from '../../lib/dashboard'
import { usePortfolioPerformanceQuery } from '../../queries/hooks'
import { computeSnapshotComparison, formatSnapshotDate } from '../../utils/snapshotDelta'
import { Card, Empty, Loading, Pill, Stat, labelText, mutedText, toneText, tooltipBox, useFigures } from './ui'

const RANGES: Array<{ value: PortfolioRange; label: string }> = [
  { value: '1M', label: 'last month' },
  { value: '3M', label: 'last 3 months' },
  { value: '6M', label: 'last 6 months' },
  { value: '1Y', label: 'last year' },
  { value: 'ALL', label: 'all time' },
]

const fullDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

export default function NetWorthCard({ summary, split }: { summary: DashboardSummary | null; split: WealthSplit | null }) {
  const [range, setRange] = useState<PortfolioRange>('6M')
  const { hide, money, signedMoney, signedPct, trend } = useFigures()
  const performance = usePortfolioPerformanceQuery(range)
  const history = usePortfolioPerformanceQuery('ALL')

  const data = performance.data
  const points = useMemo(() => portfolioPoints(data), [data])
  const invested = num(summary?.current_value)
  const delta = useMemo(() => computeSnapshotComparison(history.data?.snapshots, invested), [history.data, invested])

  const ticks = spreadTicks(points)
  const spanDays = points.length > 1 ? (points[points.length - 1].x - points[0].x) / 86_400_000 : 0
  const tickLabel = (x: number) =>
    new Intl.DateTimeFormat('en-IN', spanDays < 100 ? { day: 'numeric', month: 'short' } : spanDays > 400 ? { month: 'short', year: '2-digit' } : { month: 'short' }).format(new Date(x))

  const projected = data?.prediction.available && data.summary.projected_value != null ? num(data.summary.projected_value) : null
  const pnl = num(summary?.total_pnl)
  const changePct = data?.summary.change_pct
  const snapshots = data?.summary.snapshot_count ?? 0

  return (
    <Card className="flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className={labelText}>Total net worth</div>
          <div className="mt-1 font-mono text-4xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white sm:text-5xl">
            {summary ? money(num(summary.net_worth)) : '—'}
          </div>
          {delta ? (
            <div className={`mt-1.5 text-[13px] font-semibold ${toneText[trend(delta.diffAmount)]}`}>
              Investments <span className="font-mono">{signedMoney(delta.diffAmount)} ({signedPct(delta.diffPct)})</span> since {formatSnapshotDate(delta.lastDate)}
            </div>
          ) : null}
        </div>
        {split ? (
          <div className="flex flex-wrap gap-1.5">
            <Pill tone="teal">Liquid {hide(`${split.liquid.toFixed(0)}%`)}</Pill>
            <Pill tone="sky">Invested {hide(`${split.invested.toFixed(0)}%`)}</Pill>
            <Pill tone="amber">Locked {hide(`${split.locked.toFixed(0)}%`)}</Pill>
            {split.other >= 0.5 ? <Pill>Other {hide(`${split.other.toFixed(0)}%`)}</Pill> : null}
          </div>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[13px]">
        <label className="font-semibold text-slate-900 dark:text-white">
          Portfolio value,{' '}
          <select
            aria-label="Chart period"
            value={range}
            onChange={(event) => setRange(event.target.value as PortfolioRange)}
            className="cursor-pointer rounded-md bg-transparent py-0.5 font-semibold underline decoration-slate-300 decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:decoration-slate-600 dark:[&>option]:bg-slate-900"
          >
            {RANGES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <div className={`flex flex-wrap gap-x-4 ${mutedText}`}>
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3.5 bg-teal-500" />Actual</span>
          {projected !== null ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 border-t-2 border-dashed border-amber-500" />Estimate: {money(projected)} in {daysBetween(points)} days
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-3 min-h-[220px] flex-1 sm:min-h-[260px]">
        {performance.isLoading ? <Loading className="h-full min-h-[220px]" /> : performance.isError ? (
          <Empty>Couldn't load the chart. It will retry when you come back to this page.</Empty>
        ) : points.length === 0 ? (
          <Empty>No snapshots in this period yet. Record one from the top of the page.</Empty>
        ) : (
          <div className="relative h-full min-h-[220px]">
            <div className="absolute inset-0">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={points} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="portfolioFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#14b8a6" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.06} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.16)" vertical={false} />
                  <XAxis
                    dataKey="x" type="number" domain={['dataMin', 'dataMax']} ticks={ticks} interval={0} tickLine={false} axisLine={false} height={26}
                    tick={({ x, y, payload, index }) => (
                      <text x={x} y={Number(y) + 10} fill="#7c8ba1" fontSize={12} textAnchor={index === 0 ? 'start' : index === ticks.length - 1 ? 'end' : 'middle'}>
                        {tickLabel(payload.value)}
                      </text>
                    )}
                  />
                  <YAxis hide domain={[(min: number) => min * 0.96, (max: number) => max * 1.02]} />
                  <Tooltip
                    cursor={{ stroke: 'rgba(148,163,184,0.4)' }}
                    content={({ active, payload }) => {
                      const point = payload?.[0]?.payload as PortfolioPoint | undefined
                      if (!active || !point) return null
                      return (
                        <div className={tooltipBox}>
                          <div className={mutedText}>{fullDate.format(new Date(point.x))}</div>
                          <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-white">{money(point.actual ?? point.estimate ?? 0)}</div>
                          {point.actual === null ? <div className="text-amber-600 dark:text-amber-300">Estimate</div> : null}
                        </div>
                      )
                    }}
                  />
                  <Area dataKey="actual" type="linear" stroke="#14b8a6" strokeWidth={2.25} fill="url(#portfolioFill)" dot={points.length === 1} isAnimationActive={false} />
                  <Line dataKey="estimate" type="linear" stroke="#eab308" strokeWidth={2.25} strokeDasharray="7 5" dot={false} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Invested (cost)" value={summary ? money(num(summary.total_invested)) : '—'} />
        <Stat label="Current value" value={summary ? money(invested) : '—'} />
        <Stat label="Profit / loss" value={summary ? signedMoney(pnl) : '—'} note={summary ? signedPct(num(summary.total_return_pct)) : undefined} tone={trend(pnl)} />
        <Stat
          label="Value change"
          value={changePct == null ? '—' : signedPct(num(changePct))}
          note={`${snapshots} snapshot${snapshots === 1 ? '' : 's'}`}
          tone={trend(num(changePct))}
        />
      </div>
    </Card>
  )
}
