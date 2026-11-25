import { type ReactNode } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Flag,
  LayoutGrid,
  PiggyBank,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { FinancialAIReport, FinancialHealthMetrics, PillarKey, SpendType, SurplusBucket } from '../../lib/api'
import { formatINR, formatINRShort } from '../../lib/format'

// Validated categorical palette (light / dark) — fixed order, colour follows the entity.
const SERIES_LIGHT = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6']
const SERIES_DARK = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9']

const CARD = 'rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-6'
const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400'

const PILLAR_ICON: Record<PillarKey, LucideIcon> = {
  savings: PiggyBank,
  emergency: ShieldCheck,
  credit: CreditCard,
  investing: TrendingUp,
  goals: Target,
}

const VERDICT_META = {
  strong: { label: 'Strong', icon: CheckCircle2, className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300' },
  okay: { label: 'Okay', icon: AlertTriangle, className: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300' },
  weak: { label: 'Needs work', icon: XCircle, className: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300' },
} as const

const IMPACT_META = {
  high: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300',
  medium: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300',
  low: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300',
} as const

const SPEND_ORDER: SpendType[] = ['need', 'want', 'saving', 'debt']
const SPEND_LABEL: Record<SpendType, string> = { need: 'Needs', want: 'Wants', saving: 'Saving', debt: 'Debt' }
const BUCKET_ORDER: SurplusBucket[] = ['emergency_fund', 'goals', 'investing', 'debt_paydown', 'lifestyle']
const BUCKET_LABEL: Record<SurplusBucket, string> = {
  emergency_fund: 'Emergency fund',
  goals: 'Goals',
  investing: 'Investing',
  debt_paydown: 'Pay down debt',
  lifestyle: 'Lifestyle',
}

// ── helpers ──────────────────────────────────────────────────────────────────

const pct = (v: number | null | undefined, d = 0) => (v === null || v === undefined ? '—' : `${v.toFixed(d)}%`)
const signedPct = (v: number | null | undefined, d = 0) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(d)}%`)
const money = (v: number, hidden: boolean) => (hidden ? '•••' : formatINR(v))
const moneyShort = (v: number, hidden: boolean) => (hidden ? '•••' : formatINRShort(v))

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' })
}

function scoreTone(score: number): string {
  if (score >= 75) return '#0ca30c'
  if (score >= 50) return '#eda100'
  return '#d03b3b'
}

function Swatch({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} />
}

function CardHeader({ icon: IconComp, title, subtitle, right }: { icon?: LucideIcon; title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-2.5">
        {IconComp ? (
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <IconComp className="h-4 w-4" />
          </div>
        ) : null}
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p> : null}
        </div>
      </div>
      {right}
    </div>
  )
}

function AIQuote({ children }: { children: ReactNode }) {
  return (
    <div className="mt-4 flex gap-2 rounded-2xl bg-violet-50 p-3 text-xs leading-relaxed text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">
      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

/** Meter: a single ratio against a limit, with an optional target marker. */
function Meter({ value, max = 100, color, target, height = 'h-2' }: { value: number; max?: number; color: string; target?: number; height?: string }) {
  const width = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div className={['relative w-full rounded-full bg-slate-100 dark:bg-slate-800', height].join(' ')}>
      <div className={['rounded-full', height].join(' ')} style={{ width: `${width}%`, backgroundColor: color }} />
      {target !== undefined ? (
        <div className="absolute -top-1 h-[calc(100%+8px)] w-0.5 rounded bg-slate-500 dark:bg-slate-300" style={{ left: `${(target / max) * 100}%` }} title={`Target ${target}%`} />
      ) : null}
    </div>
  )
}

function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - score / 100)
  return (
    <div className="relative h-[140px] w-[140px] shrink-0">
      <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
        <circle cx="70" cy="70" r={radius} fill="none" strokeWidth="12" className="stroke-slate-100 dark:stroke-slate-800" />
        <circle cx="70" cy="70" r={radius} fill="none" strokeWidth="12" strokeLinecap="round" stroke={scoreTone(score)} strokeDasharray={circumference} strokeDashoffset={offset} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-4xl font-bold tracking-[-0.03em] text-slate-900 dark:text-white">{score}</div>
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{grade}</div>
      </div>
    </div>
  )
}

function TipBox({ children }: { children: ReactNode }) {
  return <div className="min-w-36 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900/95">{children}</div>
}

// ── sections ─────────────────────────────────────────────────────────────────

function Hero({ metrics, report, running, onRefresh, onClassic, error }: {
  metrics: FinancialHealthMetrics
  report: FinancialAIReport
  running: boolean
  onRefresh: () => void
  onClassic: () => void
  error: string | null
}) {
  return (
    <div className={CARD}>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
        <ScoreRing score={metrics.score} grade={metrics.grade} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className={['flex items-center gap-1.5', LABEL].join(' ')}>
              <Sparkles className="h-3.5 w-3.5 text-violet-500" /> Financial health · AI analysis
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClassic} className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white">
                <LayoutGrid className="h-3.5 w-3.5" /> Classic view
              </button>
              <button
                type="button"
                onClick={onRefresh}
                disabled={running}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:border-slate-300 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RefreshCw className={['h-3.5 w-3.5', running ? 'animate-spin' : ''].join(' ')} /> {running ? 'Analysing…' : 'Refresh'}
              </button>
            </div>
          </div>
          <h2 className="mt-2 text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white">{report.content.headline}</h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{report.content.summary}</p>
          {error ? <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">Refresh failed: {error} Showing the last saved analysis.</p> : null}
          <div className="mt-5 grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-5">
            {metrics.pillars.map((p) => {
              const IconComp = PILLAR_ICON[p.key]
              return (
                <div key={p.key}>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1"><IconComp className="h-3.5 w-3.5" />{p.label}</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white">{p.score}</span>
                  </div>
                  <div className="mt-1.5"><Meter value={p.score} color={scoreTone(p.score)} height="h-1.5" /></div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function PillarCards({ metrics, report }: { metrics: FinancialHealthMetrics; report: FinancialAIReport }) {
  const takes = new Map(report.content.pillars.map((p) => [p.key, p]))
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {metrics.pillars.map((p) => {
        const take = takes.get(p.key)
        const IconComp = PILLAR_ICON[p.key]
        const verdict = take ? VERDICT_META[take.verdict] : null
        const VerdictIcon = verdict?.icon
        return (
          <div key={p.key} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"><IconComp className="h-4 w-4" />{p.label}</div>
              {verdict && VerdictIcon ? (
                <span className={['inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset', verdict.className].join(' ')}>
                  <VerdictIcon className="h-3 w-3" />{verdict.label}
                </span>
              ) : null}
            </div>
            <div className="mt-3 text-lg font-bold text-slate-900 dark:text-white">{p.metric}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{p.detail}</div>
            <div className="mt-3"><Meter value={p.score} color={scoreTone(p.score)} /></div>
            {take ? (
              <>
                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{take.insight}</p>
                <div className="mt-auto flex gap-1.5 pt-3 text-xs font-semibold text-teal-700 dark:text-teal-400">
                  <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{take.action}</span>
                </div>
              </>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

function Priorities({ report }: { report: FinancialAIReport }) {
  const { priorities, watchouts } = report.content
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className={CARD}>
        <CardHeader icon={Flag} title="Your top priorities" subtitle="Ranked by impact. Start with #1." />
        <ol className="space-y-3">
          {priorities.map((p, index) => (
            <li key={p.title} className="flex gap-3 rounded-2xl border border-slate-100 p-3.5 dark:border-slate-800">
              <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">{index + 1}</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</span>
                  <span className={['rounded-full px-2 py-px text-[10px] font-semibold capitalize ring-1 ring-inset', IMPACT_META[p.impact]].join(' ')}>{p.impact} impact</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{p.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className={CARD}>
        <CardHeader icon={AlertTriangle} title="Watch-outs" subtitle="Things worth keeping an eye on." />
        {watchouts.length ? (
          <ul className="space-y-2.5">
            {watchouts.map((w) => (
              <li key={w} className="flex gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {w}
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" /> Nothing urgent. Nice.
          </div>
        )}
      </div>
    </div>
  )
}

function CashflowSection({ metrics, hidden, isDark }: { metrics: FinancialHealthMetrics; hidden: boolean; isDark: boolean }) {
  const series = isDark ? SERIES_DARK : SERIES_LIGHT
  const axis = isDark ? '#64748b' : '#898781'
  const grid = isDark ? '#1e293b' : '#e1e0d9'
  const data = metrics.months.map((m) => ({ ...m, label: monthLabel(m.month) }))
  return (
    <div className={CARD}>
      <CardHeader icon={PiggyBank} title="Income, spending & savings" subtitle={`Last ${metrics.months_used} complete months`} />
      <div className="mb-4 grid grid-cols-3 gap-3">
        {[
          ['Avg income', moneyShort(metrics.avg_income, hidden), ''],
          ['Avg spend', moneyShort(metrics.avg_expense, hidden), ''],
          ['Avg saved', moneyShort(metrics.avg_surplus, hidden), pct(metrics.avg_savings_rate)],
        ].map(([label, value, extra]) => (
          <div key={label} className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className={LABEL}>{label}</div>
            <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">{value} <span className="text-xs font-semibold text-emerald-600">{extra}</span></div>
          </div>
        ))}
      </div>
      {data.length === 0 ? (
        <div className="grid h-40 place-items-center text-sm text-slate-400">No complete months yet.</div>
      ) : (
        <>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: hidden ? -40 : 0 }} barGap={2} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke={grid} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: axis }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => (hidden ? '' : formatINRShort(v))} tick={{ fontSize: 11, fill: axis }} axisLine={false} tickLine={false} width={hidden ? 20 : 56} />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                  content={({ active, payload }) =>
                    active && payload?.length ? (
                      <TipBox>
                        {(() => {
                          const m = payload[0].payload as (typeof data)[number]
                          return (
                            <>
                              <div className="mb-1 font-semibold text-slate-900 dark:text-white">{m.month}</div>
                              <div className="flex justify-between gap-4"><span>Income</span><span className="font-mono">{money(m.income, hidden)}</span></div>
                              <div className="flex justify-between gap-4"><span>Spend</span><span className="font-mono">{money(m.expense, hidden)}</span></div>
                              <div className="flex justify-between gap-4 text-emerald-600"><span>Saved</span><span className="font-mono">{pct(m.savings_rate)}</span></div>
                            </>
                          )
                        })()}
                      </TipBox>
                    ) : null
                  }
                />
                <Bar dataKey="income" name="Income" fill={series[0]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="expense" name="Spend" fill={series[1]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5"><Swatch color={series[0]} />Income</span>
            <span className="flex items-center gap-1.5"><Swatch color={series[1]} />Spend</span>
          </div>
          <div className="mt-4">
            <div className={LABEL}>Savings rate</div>
            <div className="h-28">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid vertical={false} stroke={grid} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: axis }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} ticks={[0, 20, 50, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: axis }} axisLine={false} tickLine={false} />
                  <ReferenceLine y={20} stroke={axis} strokeDasharray="3 3" label={{ value: '20% rule', fontSize: 10, fill: axis, position: 'insideBottomRight' }} />
                  <Tooltip content={({ active, payload }) => (active && payload?.length ? <TipBox>{(payload[0].payload as (typeof data)[number]).month}: {pct((payload[0].payload as (typeof data)[number]).savings_rate)}</TipBox> : null)} />
                  <Line type="monotone" dataKey="savings_rate" stroke={series[2]} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: isDark ? '#0f172a' : '#fff' }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function SpendingSection({ metrics, report, hidden, isDark }: { metrics: FinancialHealthMetrics; report: FinancialAIReport; hidden: boolean; isDark: boolean }) {
  const series = isDark ? SERIES_DARK : SERIES_LIGHT
  const typeColor = (t: SpendType) => series[SPEND_ORDER.indexOf(t)]
  const types = new Map(report.content.spending_types.map((s) => [s.category, s.type]))
  const split = new Map(report.content.spend_split.map((s) => [s.type, s]))
  const needsIncome = split.get('need')?.share_of_income_pct ?? 0
  const wantsIncome = split.get('want')?.share_of_income_pct ?? 0
  const savedIncome = metrics.avg_savings_rate ?? 0
  const maxShare = Math.max(...metrics.categories.map((c) => c.share_of_spend_pct), 1)

  const rule = [
    { label: 'Needs', value: needsIncome, target: 50, good: needsIncome <= 50, hint: 'aim ≤ 50% of income', color: typeColor('need') },
    { label: 'Wants', value: wantsIncome, target: 30, good: wantsIncome <= 30, hint: 'aim ≤ 30% of income', color: typeColor('want') },
    { label: 'Saved', value: savedIncome, target: 20, good: savedIncome >= 20, hint: 'aim ≥ 20% of income', color: typeColor('saving') },
  ]

  return (
    <div className={CARD}>
      <CardHeader icon={LayoutGrid} title="Where the money goes" subtitle="AI sorted your categories into needs and wants, checked against the 50/30/20 rule." />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {rule.map((r) => (
          <div key={r.label} className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span className="flex items-center gap-1.5"><Swatch color={r.color} />{r.label}</span>
              <span className={r.good ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>{r.good ? '✓ on target' : '! over'}</span>
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{pct(r.value)}</div>
            <div className="mt-1.5"><Meter value={r.value} color={r.color} target={r.target} /></div>
            <div className="mt-1 text-[10px] text-slate-400">{r.hint}</div>
          </div>
        ))}
      </div>

      <div className="mt-5 space-y-2.5">
        {metrics.categories.map((c) => {
          const type = types.get(c.category) ?? 'want'
          return (
            <div key={c.category}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-semibold text-slate-800 dark:text-slate-200">{c.category}</span>
                  <span className="rounded-full px-1.5 py-px text-[10px] font-semibold text-white" style={{ backgroundColor: typeColor(type) }}>{SPEND_LABEL[type]}</span>
                </div>
                <div className="flex shrink-0 items-center gap-3 font-mono tabular-nums">
                  <span className="text-slate-500">{moneyShort(c.avg_monthly, hidden)}/mo</span>
                  <span className="w-11 text-right text-slate-900 dark:text-white">{pct(c.share_of_spend_pct)}</span>
                  <span
                    className={['w-14 text-right', c.change_vs_avg_pct === null ? 'text-slate-400' : c.change_vs_avg_pct > 15 ? 'text-rose-600 dark:text-rose-400' : c.change_vs_avg_pct < -15 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'].join(' ')}
                    title="Last month vs earlier average"
                  >
                    {signedPct(c.change_vs_avg_pct)}
                  </span>
                </div>
              </div>
              <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-1.5 rounded-full" style={{ width: `${(c.share_of_spend_pct / maxShare) * 100}%`, backgroundColor: typeColor(type) }} />
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-2 text-right text-[10px] text-slate-400">last column = last month vs the months before</div>
      {report.content.spending_insight ? <AIQuote>{report.content.spending_insight}</AIQuote> : null}
    </div>
  )
}

function SurplusPlan({ metrics, report, hidden, isDark }: { metrics: FinancialHealthMetrics; report: FinancialAIReport; hidden: boolean; isDark: boolean }) {
  const series = isDark ? SERIES_DARK : SERIES_LIGHT
  const colorOf = (b: SurplusBucket) => series[BUCKET_ORDER.indexOf(b)]
  const plan = report.content.surplus_plan
  return (
    <div className={CARD}>
      <CardHeader icon={Sparkles} title="What to do with your monthly surplus" subtitle={`AI's suggested split of your average ${moneyShort(metrics.avg_surplus, hidden)} left over each month.`} />
      {plan.length === 0 ? (
        <div className="text-sm text-slate-400">No surplus to plan yet.</div>
      ) : (
        <>
          <div className="flex h-10 w-full overflow-hidden rounded-lg" style={{ gap: 2 }}>
            {plan.map((p) => (
              <div key={p.bucket} className="flex h-full items-center justify-center first:rounded-l-lg last:rounded-r-lg" style={{ width: `${p.pct}%`, backgroundColor: colorOf(p.bucket) }} title={`${BUCKET_LABEL[p.bucket]} ${pct(p.pct)}`}>
                {p.pct >= 12 ? <span className="text-[11px] font-semibold text-white">{pct(p.pct)}</span> : null}
              </div>
            ))}
          </div>
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {plan.map((p) => (
              <div key={p.bucket} className="flex items-start justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white"><Swatch color={colorOf(p.bucket)} />{BUCKET_LABEL[p.bucket]}</div>
                  <div className="mt-0.5 pl-[18px] text-xs text-slate-500 dark:text-slate-400">{p.reason}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">{moneyShort(p.monthly_amount, hidden)}<span className="text-xs font-normal text-slate-400">/mo</span></div>
                  <div className="text-[11px] text-slate-400">{pct(p.pct)}</div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-slate-400">AI chose the percentages; WealthPilot calculated the ₹ figures from your own average (the AI never sees amounts). Not financial advice.</p>
        </>
      )}
    </div>
  )
}

function NetWorthSection({ metrics, hidden, isDark }: { metrics: FinancialHealthMetrics; hidden: boolean; isDark: boolean }) {
  const series = isDark ? SERIES_DARK : SERIES_LIGHT
  const debtPct = metrics.total_assets ? (metrics.total_liabilities / metrics.total_assets) * 100 : 0
  return (
    <div className={CARD}>
      <CardHeader icon={TrendingUp} title="Net worth" subtitle="What you own, what you owe." />
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <div className={LABEL}>Net worth</div>
          <div className="text-3xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white">{moneyShort(metrics.net_worth, hidden)}</div>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Assets {moneyShort(metrics.total_assets, hidden)} · Owed {moneyShort(metrics.total_liabilities, hidden)} ({pct(debtPct, 1)} of assets)
        </div>
      </div>
      <div className="mt-4">
        <div className={LABEL}>Assets</div>
        <div className="mt-2 flex h-9 w-full overflow-hidden rounded-lg" style={{ gap: 2 }}>
          {metrics.asset_mix.map((a, i) => (
            <div key={a.key} className="flex h-full items-center justify-center first:rounded-l-lg last:rounded-r-lg" style={{ width: `${a.pct}%`, backgroundColor: series[i] }} title={`${a.label} ${pct(a.pct)}`}>
              {a.pct >= 12 ? <span className="text-[11px] font-semibold text-white">{pct(a.pct)}</span> : null}
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          {metrics.asset_mix.map((a, i) => (
            <span key={a.key} className="flex items-center gap-1.5"><Swatch color={series[i]} />{a.label} <span className="font-mono text-slate-900 dark:text-white">{moneyShort(a.value, hidden)}</span></span>
          ))}
        </div>
      </div>
      {metrics.investment_exposure.length ? (
        <div className="mt-5">
          <div className={LABEL}>Market investments by exposure (AI-classified)</div>
          <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full" style={{ gap: 2 }}>
            {metrics.investment_exposure.map((e, i) => (
              <div key={e.key} className="h-full" style={{ width: `${e.pct}%`, backgroundColor: series[(i + 4) % series.length] }} title={`${e.label} ${pct(e.pct)}`} />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            {metrics.investment_exposure.map((e, i) => (
              <span key={e.key} className="flex items-center gap-1.5"><Swatch color={series[(i + 4) % series.length]} />{e.label} {pct(e.pct)}</span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function CreditSection({ metrics, hidden }: { metrics: FinancialHealthMetrics; hidden: boolean }) {
  const utilColor = (u: number) => (u <= 30 ? '#0ca30c' : u <= 50 ? '#eda100' : '#d03b3b')
  return (
    <div className={CARD}>
      <CardHeader icon={CreditCard} title="Credit card use" subtitle={`Overall ${pct(metrics.card_utilization_pct)} of your limits used · keep each card under 30%`} />
      {metrics.cards.length === 0 ? (
        <div className="text-sm text-slate-400">No credit cards added.</div>
      ) : (
        <div className="space-y-4">
          {metrics.cards.map((c) => (
            <div key={c.ref}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-slate-800 dark:text-slate-200">{c.name}</span>
                <span className="shrink-0 font-mono tabular-nums text-slate-900 dark:text-white">{pct(c.utilization_pct)}</span>
              </div>
              <div className="mt-1.5"><Meter value={c.utilization_pct} color={utilColor(c.utilization_pct)} target={30} /></div>
              <div className="mt-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{moneyShort(c.used, hidden)} of {moneyShort(c.limit, hidden)}</span>
                <span>
                  {c.due > 0 ? `${moneyShort(c.due, hidden)} due ${c.due_date ? new Date(c.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}` : 'Nothing due'}
                  {c.status === 'overdue' ? ' · OVERDUE' : ''}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function GoalsSection({ metrics, report, hidden }: { metrics: FinancialHealthMetrics; report: FinancialAIReport; hidden: boolean }) {
  const notes = new Map(report.content.goal_notes.map((n) => [n.goal_ref, n.note]))
  return (
    <div className={CARD}>
      <CardHeader icon={Target} title="Goals" subtitle="Progress and how much of your monthly surplus each goal needs." />
      {metrics.goals.length === 0 ? (
        <div className="text-sm text-slate-400">No active goals. Add one on the Goals page to get it planned here.</div>
      ) : (
        <div className="space-y-5">
          {metrics.goals.map((g) => {
            const need = g.required_pct_of_surplus
            const color = need === null ? '#2a78d6' : need <= 50 ? '#0ca30c' : need <= 100 ? '#eda100' : '#d03b3b'
            return (
              <div key={g.ref}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{g.name}</span>
                  <span className="text-xs capitalize text-slate-500">{g.status.replace('_', ' ')}{g.months_remaining !== null ? ` · ${g.months_remaining} months left` : ''}</span>
                </div>
                <div className="mt-1.5"><Meter value={g.progress_pct} color="#2a78d6" height="h-2.5" /></div>
                <div className="mt-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{moneyShort(g.current, hidden)} of {moneyShort(g.target, hidden)} ({pct(g.progress_pct)})</span>
                  {g.required_monthly !== null ? (
                    <span style={{ color }} className="font-semibold">needs {moneyShort(g.required_monthly, hidden)}/mo · {pct(need)} of surplus</span>
                  ) : null}
                </div>
                {notes.get(g.ref) ? <AIQuote>{notes.get(g.ref)}</AIQuote> : null}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── page ─────────────────────────────────────────────────────────────────────

export default function AIAnalyticsView({ metrics, report, running, error, hidden, isDark, onRefresh, onClassic }: {
  metrics: FinancialHealthMetrics
  report: FinancialAIReport
  running: boolean
  error: string | null
  hidden: boolean
  isDark: boolean
  onRefresh: () => void
  onClassic: () => void
}) {
  return (
    <div className="space-y-5">
      <Hero metrics={metrics} report={report} running={running} onRefresh={onRefresh} onClassic={onClassic} error={error} />
      <PillarCards metrics={metrics} report={report} />
      <Priorities report={report} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <CashflowSection metrics={metrics} hidden={hidden} isDark={isDark} />
        <SpendingSection metrics={metrics} report={report} hidden={hidden} isDark={isDark} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <SurplusPlan metrics={metrics} report={report} hidden={hidden} isDark={isDark} />
        <GoalsSection metrics={metrics} report={report} hidden={hidden} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <NetWorthSection metrics={metrics} hidden={hidden} isDark={isDark} />
        <CreditSection metrics={metrics} hidden={hidden} />
      </div>
      <div className="space-y-0.5 text-[11px] text-slate-400">
        {metrics.data_gaps.map((gap) => <div key={gap}>ⓘ {gap}</div>)}
        <div>
          {report.model_id} · {new Date(report.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
          {report.score_at_generation !== metrics.score ? ` · your score changed from ${report.score_at_generation} to ${metrics.score} since this analysis, refresh to update it` : ''}
          {' · '}The AI saw only percentages and anonymous labels (Card A, Goal 1), never ₹ amounts or names. Scores are calculated by WealthPilot, not the AI.
        </div>
      </div>
    </div>
  )
}
