import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  History,
  Lightbulb,
  Pencil,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserCheck,
  type LucideIcon,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
} from 'recharts'
import {
  generateSectorInsights,
  getClassificationOptions,
  overrideClassification,
  rebuildHoldingHistory,
  refreshClassifications,
  type AllocationSlice,
  type ConcentrationLevel,
  type HoldingSlice,
  type SectorInsights,
  type SectorTake,
  type StocksAIView as StocksAIViewData,
} from '../../lib/api'
import { formatINR, formatINRShort } from '../../lib/format'
import { usePrivacyMode } from '../../context/PrivacyContext'
import { useTheme } from '../../context/ThemeContext'
import { useSectorInsightsQuery, useStocksAIViewQuery } from '../../queries/hooks'
import { queryKeys } from '../../queries/queryKeys'

// ── Palette: validated categorical order (light / dark steps) ────────────────
const SERIES_LIGHT = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6']
const SERIES_DARK = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9']
const NEUTRAL = { light: '#a8a7a0', dark: '#6b6a64' }
const MAX_SLICES = SERIES_LIGHT.length
const OTHER_LABEL = 'Other'

// Fixed colours for economic exposure, so "Debt" is always the same colour everywhere.
const EXPOSURE_ORDER = ['Indian Equity', 'International Equity', 'Hybrid', 'Debt', 'Gold', 'Other']

// Diverging gain/loss steps for the treemap (light → strong).
const GAIN_STEPS = ['#d1fae5', '#6ee7b7', '#10b981', '#047857']
const LOSS_STEPS = ['#ffe4e6', '#fda4af', '#f43f5e', '#be123c']

const REUSE_WINDOW_MS = 12 * 60 * 60 * 1000

const CARD = 'rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-6'
const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400'

const LEVEL_META: Record<ConcentrationLevel, { label: string; icon: LucideIcon; className: string }> = {
  well_diversified: {
    label: 'Well diversified',
    icon: CheckCircle2,
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300',
  },
  moderately_concentrated: {
    label: 'Moderately concentrated',
    icon: AlertTriangle,
    className: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300',
  },
  concentrated: {
    label: 'Concentrated',
    icon: ShieldAlert,
    className: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300',
  },
}

const STANCE_META: Record<SectorTake['stance'], string> = {
  overweight: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300',
  balanced: 'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300',
  underweight: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300',
}

const OUTLOOK_META: Record<SectorTake['outlook'], { label: string; icon: LucideIcon; className: string }> = {
  positive: { label: 'Positive', icon: TrendingUp, className: 'text-emerald-600 dark:text-emerald-400' },
  neutral: { label: 'Neutral', icon: History, className: 'text-slate-500 dark:text-slate-400' },
  cautious: { label: 'Cautious', icon: TrendingDown, className: 'text-rose-600 dark:text-rose-400' },
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function pct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) return '—'
  return `${value.toFixed(digits)}%`
}

function signedPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) return '—'
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`
}

function signedPp(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  if (Math.abs(value) < 0.05) return '0.0 pp'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)} pp`
}

function trendClass(value: number | null | undefined): string {
  if (value === null || value === undefined || value === 0) return 'text-slate-500 dark:text-slate-400'
  return value > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
}

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

function returnColor(ret: number | null): { fill: string; ink: string } {
  if (ret === null || Math.abs(ret) < 1) return { fill: '#e2e8f0', ink: '#0f172a' }
  const steps = ret > 0 ? GAIN_STEPS : LOSS_STEPS
  const magnitude = Math.abs(ret)
  const index = magnitude < 5 ? 0 : magnitude < 12 ? 1 : magnitude < 25 ? 2 : 3
  return { fill: steps[index], ink: index >= 2 ? '#ffffff' : '#0f172a' }
}

/** Colour follows the entity (label), assigned once from a fixed order; overflow folds to neutral. */
function useColorMap(labels: string[], isDark: boolean) {
  return useMemo(() => {
    const series = isDark ? SERIES_DARK : SERIES_LIGHT
    const neutral = isDark ? NEUTRAL.dark : NEUTRAL.light
    const named = labels.slice(0, labels.length > MAX_SLICES ? MAX_SLICES - 1 : MAX_SLICES)
    const map = new Map(named.map((label, index) => [label, series[index]]))
    return { named, colorOf: (label: string) => map.get(label) ?? neutral }
  }, [labels, isDark])
}

// ── Building blocks ──────────────────────────────────────────────────────────

function Kpi({ label, value, detail, valueClass = '' }: { label: string; value: string; detail?: string; valueClass?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
      <div className={LABEL}>{label}</div>
      <div className={['mt-2 text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white', valueClass].join(' ')}>{value}</div>
      {detail ? <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{detail}</div> : null}
    </div>
  )
}

function CardHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p> : null}
      </div>
      {right}
    </div>
  )
}

type TipPayload = Array<{ payload: unknown; name?: string; value?: number; color?: string }>

function ChartTooltip({ active, payload, label, render }: {
  active?: boolean
  payload?: TipPayload
  label?: string
  render: (payload: TipPayload, label?: string) => ReactNode
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-40 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
      {render(payload, label)}
    </div>
  )
}

function Swatch({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} />
}

function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-1.5">
          <Swatch color={item.color} />
          {item.label}
          {item.value ? <span className="font-mono tabular-nums text-slate-900 dark:text-white">{item.value}</span> : null}
        </span>
      ))}
    </div>
  )
}

function EmptyChart({ text }: { text: string }) {
  return <div className="grid h-48 place-items-center text-sm text-slate-400">{text}</div>
}

/** One whole split into a few parts: tall segmented bar, labelled inside when the segment is wide enough. */
function SegmentedBar({ slices, colorOf, height = 'h-9', useShare = false }: {
  slices: AllocationSlice[]
  colorOf: (label: string) => string
  height?: string
  useShare?: boolean
}) {
  return (
    <div className={['flex w-full overflow-hidden rounded-lg', height].join(' ')} style={{ gap: 2 }}>
      {slices.map((s) => {
        const width = useShare ? s.share_pct : s.weight_pct
        return (
          <div
            key={s.key}
            title={`${s.label}: ${pct(width)}`}
            className="flex h-full min-w-[4px] items-center justify-center overflow-hidden first:rounded-l-lg last:rounded-r-lg"
            style={{ width: `${width}%`, backgroundColor: colorOf(s.label) }}
          >
            {width >= 12 ? <span className="truncate px-1 text-[11px] font-semibold text-white">{pct(width, 0)}</span> : null}
          </div>
        )
      })}
    </div>
  )
}

// ── Sections ─────────────────────────────────────────────────────────────────

function PortfolioDNA({ data, isDark, privacyMode }: { data: StocksAIViewData; isDark: boolean; privacyMode: boolean }) {
  const exposureLabels = useMemo(
    () => [...data.exposures].sort((a, b) => EXPOSURE_ORDER.indexOf(a.label) - EXPOSURE_ORDER.indexOf(b.label)).map((e) => e.label),
    [data.exposures],
  )
  const exposureColors = useColorMap(exposureLabels, isDark)
  const instrumentColors = useColorMap(data.instruments.map((s) => s.label), isDark)
  const capColors = useColorMap(data.market_caps.map((s) => s.label), isDark)
  const styleColors = useColorMap(data.styles.map((s) => s.label), isDark)
  const exposures = exposureLabels.map((label) => data.exposures.find((e) => e.label === label)!)

  return (
    <div className={CARD}>
      <CardHeader
        title="Where your money really is"
        subtitle="AI-classified from each holding's public profile and official fund category, not the sector you typed in."
      />

      <div className={LABEL}>Economic exposure</div>
      <div className="mt-2">
        <SegmentedBar slices={exposures} colorOf={exposureColors.colorOf} height="h-11" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {exposures.map((e) => (
          <div key={e.key} className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <Swatch color={exposureColors.colorOf(e.label)} />
              {e.label}
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{pct(e.weight_pct)}</div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">{privacyMode ? '•••' : formatINRShort(e.value)}</span>
              <span className={trendClass(e.return_pct)}>{signedPct(e.return_pct)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <MiniMix title="How you hold it" subtitle="% of portfolio" slices={data.instruments} colorOf={instrumentColors.colorOf} />
        <MiniMix title="Equity by company size" subtitle="% of your equity" slices={data.market_caps} colorOf={capColors.colorOf} useShare />
        <MiniMix title="Equity by behaviour" subtitle="% of your equity" slices={data.styles} colorOf={styleColors.colorOf} useShare />
      </div>
    </div>
  )
}

function MiniMix({ title, subtitle, slices, colorOf, useShare = false }: {
  title: string
  subtitle: string
  slices: AllocationSlice[]
  colorOf: (label: string) => string
  useShare?: boolean
}) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{title}</span>
        <span className="text-[10px] text-slate-400">{subtitle}</span>
      </div>
      <SegmentedBar slices={slices} colorOf={colorOf} height="h-3" useShare={useShare} />
      <Legend items={slices.map((s) => ({ label: s.label, color: colorOf(s.label), value: pct(useShare ? s.share_pct : s.weight_pct, 0) }))} />
    </div>
  )
}

function EquitySectors({ data, colorOf, named, isDark, takes }: {
  data: StocksAIViewData
  colorOf: (label: string) => string
  named: string[]
  isDark: boolean
  takes: Map<string, SectorTake>
}) {
  const slices = useMemo(() => {
    const main = data.sectors.filter((s) => named.includes(s.label))
    const rest = data.sectors.filter((s) => !named.includes(s.label))
    if (!rest.length) return main
    const value = rest.reduce((sum, s) => sum + s.value, 0)
    const invested = rest.reduce((sum, s) => sum + s.invested, 0)
    return [
      ...main,
      {
        ...rest[0],
        key: OTHER_LABEL,
        label: OTHER_LABEL,
        value,
        invested,
        pnl: value - invested,
        return_pct: invested > 0 ? ((value - invested) / invested) * 100 : null,
        weight_pct: rest.reduce((sum, s) => sum + s.weight_pct, 0),
        share_pct: rest.reduce((sum, s) => sum + s.share_pct, 0),
        holdings_count: rest.reduce((sum, s) => sum + s.holdings_count, 0),
        symbols: rest.flatMap((s) => s.symbols),
        weight_change_1m_pp: null,
        weight_change_3m_pp: null,
      },
    ]
  }, [data.sectors, named])

  const surface = isDark ? '#0f172a' : '#ffffff'
  const maxShare = Math.max(...data.sectors.map((s) => s.share_pct), 1)

  return (
    <div className={CARD}>
      <CardHeader title="What your equity is made of" subtitle="Sectors of the equity part only. Broad funds and index ETFs count as Diversified Equity." />
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[200px_minmax(0,1fr)]">
        <div className="relative mx-auto h-[200px] w-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={slices} dataKey="value" nameKey="label" innerRadius={62} outerRadius={92} paddingAngle={1} stroke={surface} strokeWidth={2} isAnimationActive={false}>
                {slices.map((slice) => <Cell key={slice.key} fill={colorOf(slice.label)} />)}
              </Pie>
              <Tooltip
                content={
                  <ChartTooltip
                    render={(payload) => {
                      const s = payload[0].payload as AllocationSlice
                      return (
                        <>
                          <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white"><Swatch color={colorOf(s.label)} />{s.label}</div>
                          <div className="text-slate-600 dark:text-slate-300">{pct(s.share_pct)} of equity · {pct(s.weight_pct)} of portfolio</div>
                          <div className="text-slate-500">{s.symbols.join(', ')}</div>
                        </>
                      )
                    }}
                  />
                }
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <div className={LABEL}>Equity</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">{data.sectors.length}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">sectors</div>
          </div>
        </div>

        <div className="space-y-2.5">
          {data.sectors.map((s) => {
            const take = takes.get(s.label)
            return (
              <div key={s.key}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <Swatch color={colorOf(s.label)} />
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-200">{s.label}</span>
                    {take ? (
                      <span className={['rounded-full px-1.5 py-px text-[10px] font-semibold capitalize ring-1 ring-inset', STANCE_META[take.stance]].join(' ')}>{take.stance}</span>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-3 font-mono tabular-nums">
                    <span className="text-slate-900 dark:text-white">{pct(s.share_pct)}</span>
                    <span className={['w-14 text-right', trendClass(s.return_pct)].join(' ')}>{signedPct(s.return_pct)}</span>
                  </div>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-1.5 rounded-full" style={{ width: `${(s.share_pct / maxShare) * 100}%`, backgroundColor: colorOf(s.label) }} />
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-400">{s.symbols.join(' · ')}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// Only plain fields: Recharts spreads node data onto SVG elements, so keys like `style` must never be passed.
type TreeNode = {
  id: number
  symbol: string
  industry: string
  sector: string
  value: number
  return_pct: number | null
  weight_pct: number
  size: number
}

function HoldingsTreemap({ data, privacyMode }: { data: StocksAIViewData; privacyMode: boolean }) {
  const nodes: TreeNode[] = data.holdings.map((h) => ({
    id: h.id,
    symbol: h.symbol,
    industry: h.industry,
    sector: h.sector,
    value: h.value,
    return_pct: h.return_pct,
    weight_pct: h.weight_pct,
    size: Math.max(h.value, 1),
  }))

  const renderCell = (props: { x?: number; y?: number; width?: number; height?: number; symbol?: string; return_pct?: number | null; weight_pct?: number }) => {
    const { x = 0, y = 0, width = 0, height = 0, symbol, return_pct = null, weight_pct = 0 } = props
    if (!symbol || width <= 0 || height <= 0) return <g />
    const { fill, ink } = returnColor(return_pct)
    const showText = width > 46 && height > 30
    return (
      <g>
        <rect x={x} y={y} width={width} height={height} rx={6} fill={fill} stroke="currentColor" strokeOpacity={0} />
        <rect x={x} y={y} width={width} height={height} rx={6} fill="none" className="stroke-white dark:stroke-slate-900" strokeWidth={2} />
        {showText ? (
          <>
            <text x={x + 8} y={y + 18} fill={ink} fontSize={12} fontWeight={700}>{symbol.length > width / 8 ? `${symbol.slice(0, Math.max(3, Math.floor(width / 8) - 1))}…` : symbol}</text>
            {height > 46 ? (
              <text x={x + 8} y={y + 34} fill={ink} fontSize={11} opacity={0.85}>{`${signedPct(return_pct, 0)} · ${pct(weight_pct, 0)}`}</text>
            ) : null}
          </>
        ) : null}
      </g>
    )
  }

  return (
    <div className={CARD}>
      <CardHeader title="Portfolio map" subtitle="Box size = share of portfolio. Colour = gain (green) or loss (red) since purchase." />
      <div className="h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <Treemap data={nodes} dataKey="size" nameKey="symbol" isAnimationActive={false} content={renderCell as never}>
            <Tooltip
              content={
                <ChartTooltip
                  render={(payload) => {
                    const h = payload[0].payload as TreeNode
                    return (
                      <>
                        <div className="font-semibold text-slate-900 dark:text-white">{h.symbol}</div>
                        <div className="text-slate-500">{h.industry} · {h.sector}</div>
                        <div className="text-slate-600 dark:text-slate-300">{pct(h.weight_pct)} of portfolio · {privacyMode ? '•••' : formatINR(h.value)}</div>
                        <div className={trendClass(h.return_pct)}>{signedPct(h.return_pct)} return</div>
                      </>
                    )
                  }}
                />
              }
            />
          </Treemap>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Loss</span>
        {[...LOSS_STEPS].reverse().map((c) => <span key={c} className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: c }} />)}
        <span className="h-2.5 w-5 rounded-sm bg-slate-200" />
        {GAIN_STEPS.map((c) => <span key={c} className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: c }} />)}
        <span>Gain</span>
      </div>
    </div>
  )
}

function AIAnalysisCard({ data, report, running, error, onRun }: {
  data: StocksAIViewData
  report: SectorInsights | null | undefined
  running: boolean
  error: string | null
  onRun: () => void
}) {
  const level = LEVEL_META[data.concentration.level]
  const LevelIcon = level.icon
  const takes = new Map(report?.content.sectors.map((t) => [t.sector, t]) ?? [])

  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className={LABEL}>AI sector analysis</div>
            <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
              {report ? report.content.headline : running ? 'Analysing your sector mix…' : 'Sector analysis'}
            </h3>
            {report?.content.summary ? <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">{report.content.summary}</p> : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={['inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset', level.className].join(' ')}>
            <LevelIcon className="h-3.5 w-3.5" />
            {level.label}
          </span>
          <button
            type="button"
            onClick={onRun}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-slate-300 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={['h-3.5 w-3.5', running ? 'animate-spin' : ''].join(' ')} />
            {report ? 'Refresh' : 'Generate'}
          </button>
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-300">
        {data.concentration.reasons.map((reason) => <li key={reason} className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">{reason}</li>)}
      </ul>

      {error ? (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>
      ) : null}

      {!report && running ? (
        <div className="mt-5 space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}</div>
      ) : null}

      {report ? (
        <>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {data.sectors.map((sector) => {
              const take = takes.get(sector.label)
              if (!take) return null
              const outlook = OUTLOOK_META[take.outlook]
              const OutlookIcon = outlook.icon
              return (
                <div key={sector.key} className="rounded-2xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{sector.label}</div>
                    <span className="font-mono text-xs tabular-nums text-slate-500">{pct(sector.share_pct, 0)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className={['rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ring-1 ring-inset', STANCE_META[take.stance]].join(' ')}>{take.stance}</span>
                    <span className={['inline-flex items-center gap-1 text-[11px] font-semibold', outlook.className].join(' ')}>
                      <OutlookIcon className="h-3.5 w-3.5" />
                      {outlook.label}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{take.comment}</p>
                </div>
              )
            })}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <NoteList title="Risks to watch" icon={AlertTriangle} tone="text-amber-600 dark:text-amber-400" items={report.content.risks} />
            <NoteList title="Ideas to consider" icon={Lightbulb} tone="text-sky-600 dark:text-sky-400" items={report.content.ideas} />
          </div>

          {report.content.missing_sectors.length ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500 dark:text-slate-400">No direct exposure to:</span>
              {report.content.missing_sectors.map((s) => (
                <span key={s} className="rounded-full border border-dashed border-slate-300 px-2.5 py-0.5 text-slate-600 dark:border-slate-600 dark:text-slate-300">{s}</span>
              ))}
            </div>
          ) : null}

          <p className="mt-4 text-[11px] text-slate-400">
            {report.model_id} · {new Date(report.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
            {' · '}Only percentages and tickers were shared with the AI, never ₹ amounts. Sector outlooks are general AI opinion, not news-based. Not investment advice.
          </p>
        </>
      ) : null}
    </div>
  )
}

function NoteList({ title, icon: IconComp, tone, items }: { title: string; icon: LucideIcon; tone: string; items: { title: string; detail: string }[] }) {
  if (!items.length) return null
  return (
    <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50">
      <div className={['mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide', tone].join(' ')}>
        <IconComp className="h-3.5 w-3.5" />
        {title}
      </div>
      <ul className="space-y-2.5">
        {items.map((item) => (
          <li key={item.title}>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</div>
            <div className="text-xs text-slate-600 dark:text-slate-300">{item.detail}</div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ClassificationTable({ data, onUpdate }: { data: StocksAIViewData; onUpdate: (view: StocksAIViewData) => void }) {
  const [expanded, setExpanded] = useState<number | null>(null)
  const [editing, setEditing] = useState<HoldingSlice | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function rerun() {
    setBusy(true)
    setError(null)
    try {
      onUpdate(await refreshClassifications())
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={CARD}>
      <CardHeader
        title="How the AI categorised your holdings"
        subtitle={`${data.classification.classified} of ${data.classification.total} classified. Click a row to see why; use the pencil to correct a category (your choice is never overwritten).`}
        right={
          <button
            type="button"
            onClick={() => void rerun()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:border-slate-300 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Sparkles className={['h-3.5 w-3.5', busy ? 'animate-pulse' : ''].join(' ')} />
            {busy ? 'Classifying…' : 'Re-run AI classification'}
          </button>
        }
      />
      {error || data.classification.error ? (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
          {error ?? `Some holdings could not be classified: ${data.classification.error}`}
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-xs">
          <thead>
            <tr className="text-left text-slate-500 dark:text-slate-400">
              {['Holding', 'Exposure', 'Sector', 'Industry', 'Size', 'Behaviour', 'Theme', ''].map((h) => (
                <th key={h} className="pb-2 pr-3 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.holdings.map((h) => (
              <ClassificationRow
                key={h.id}
                holding={h}
                expanded={expanded === h.id}
                onToggle={() => setExpanded(expanded === h.id ? null : h.id)}
                onEdit={() => setEditing(h)}
              />
            ))}
          </tbody>
        </table>
      </div>
      {editing ? <OverrideDialog holding={editing} onClose={() => setEditing(null)} onSaved={(view) => { onUpdate(view); setEditing(null) }} /> : null}
    </div>
  )
}

function ClassificationRow({ holding: h, expanded, onToggle, onEdit }: { holding: HoldingSlice; expanded: boolean; onToggle: () => void; onEdit: () => void }) {
  return (
    <>
      <tr className="cursor-pointer align-top hover:bg-slate-50 dark:hover:bg-slate-800/40" onClick={onToggle}>
        <td className="py-2.5 pr-3">
          <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
            <ChevronDown className={['h-3.5 w-3.5 text-slate-400 transition', expanded ? 'rotate-180' : ''].join(' ')} />
            {h.symbol}
            {h.classified_by === 'user' ? <span title="Set by you"><UserCheck className="h-3.5 w-3.5 text-teal-500" /></span> : null}
          </div>
          <div className="ml-5 max-w-[220px] truncate text-[11px] text-slate-400">{h.name}</div>
        </td>
        <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">{h.asset_class}</td>
        <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">{h.sector}</td>
        <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{h.industry}</td>
        <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{h.market_cap}</td>
        <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{h.style}</td>
        <td className="py-2.5 pr-3">
          {h.theme ? <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">{h.theme}</span> : <span className="text-slate-300">—</span>}
        </td>
        <td className="py-2.5 text-right">
          {h.classified_by !== 'pending' ? (
            <button
              type="button"
              onClick={(event) => { event.stopPropagation(); onEdit() }}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label={`Edit category for ${h.symbol}`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </td>
      </tr>
      {expanded ? (
        <tr>
          <td colSpan={8} className="pb-3 pl-5 pr-3 text-[11px] text-slate-500 dark:text-slate-400">
            {h.classified_by === 'user' ? 'You set this category manually. ' : null}
            {h.rationale ?? 'No explanation recorded.'}
          </td>
        </tr>
      ) : null}
    </>
  )
}

function OverrideDialog({ holding, onClose, onSaved }: { holding: HoldingSlice; onClose: () => void; onSaved: (view: StocksAIViewData) => void }) {
  const optionsQuery = useQuery({ queryKey: ['portfolio', 'classification-options'], queryFn: ({ signal }) => getClassificationOptions(signal), staleTime: Infinity })
  const [sector, setSector] = useState(holding.sector)
  const [industry, setIndustry] = useState(holding.industry)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(reset: boolean) {
    setSaving(true)
    setError(null)
    try {
      onSaved(await overrideClassification(holding.market_symbol, reset ? { reset_to_ai: true } : { sector, industry }))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Correct category: {holding.symbol}</h3>
        <p className="mt-1 text-xs text-slate-500">The AI will not overwrite your choice. "Reset" hands it back to the AI.</p>
        <label className="mt-4 block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Sector
          <select value={sector} onChange={(e) => setSector(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700 dark:text-white">
            {(optionsQuery.data?.sector ?? [holding.sector]).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="mt-3 block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Industry
          <input value={industry} onChange={(e) => setIndustry(e.target.value)} maxLength={80} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-transparent px-3 text-sm dark:border-slate-700 dark:text-white" />
        </label>
        {error ? <div className="mt-3 text-xs text-rose-600">{error}</div> : null}
        <div className="mt-5 flex items-center justify-between gap-2">
          <button type="button" disabled={saving} onClick={() => void save(true)} className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">Reset to AI</button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">Cancel</button>
            <button type="button" disabled={saving} onClick={() => void save(false)} className="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60">
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function MixOverTimeChart({ data, isDark, sectorColors }: { data: StocksAIViewData; isDark: boolean; sectorColors: { named: string[]; colorOf: (l: string) => string } }) {
  const [mode, setMode] = useState<'exposures' | 'sectors'>('exposures')
  const exposureLabels = useMemo(
    () => EXPOSURE_ORDER.filter((label) => data.history.some((p) => (p.exposures[label] ?? 0) > 0)),
    [data.history],
  )
  const exposureColors = useColorMap(exposureLabels, isDark)
  const { named, colorOf } = mode === 'exposures' ? exposureColors : sectorColors

  const { rows, keys } = useMemo(() => {
    const field = mode
    const hasOther = data.history.some((p) => Object.keys(p[field]).some((k) => !named.includes(k)))
    const keyList = hasOther ? [...named, OTHER_LABEL] : named
    const out = data.history.map((point) => {
      const bucket = point[field]
      const base = mode === 'exposures' ? point.value : Object.values(bucket).reduce((a, b) => a + b, 0)
      const row: Record<string, number | string> = { date: point.date }
      let other = 0
      for (const [key, value] of Object.entries(bucket)) {
        if (named.includes(key)) row[key] = base ? (value / base) * 100 : 0
        else other += value
      }
      if (hasOther) row[OTHER_LABEL] = base ? (other / base) * 100 : 0
      return row
    })
    return { rows: out, keys: keyList }
  }, [data.history, mode, named])

  const axis = isDark ? '#64748b' : '#898781'
  const grid = isDark ? '#1e293b' : '#e1e0d9'

  return (
    <div className={CARD}>
      <CardHeader
        title="How your mix has shifted"
        subtitle={mode === 'exposures' ? 'Equity / debt / gold as % of the whole portfolio.' : 'Equity sectors as % of your equity.'}
        right={
          <div className="flex rounded-xl bg-slate-100 p-1 text-xs dark:bg-slate-800">
            {(['exposures', 'sectors'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={['rounded-lg px-2.5 py-1 font-semibold', mode === m ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-500'].join(' ')}
              >
                {m === 'exposures' ? 'Asset mix' : 'Equity sectors'}
              </button>
            ))}
          </div>
        }
      />
      {rows.length < 2 ? (
        <EmptyChart text="Not enough history yet." />
      ) : (
        <>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
                <CartesianGrid vertical={false} stroke={grid} />
                <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: axis }} axisLine={false} tickLine={false} minTickGap={40} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: axis }} axisLine={false} tickLine={false} />
                <Tooltip
                  content={
                    <ChartTooltip
                      render={(payload, label) => (
                        <>
                          <div className="mb-1 font-semibold text-slate-900 dark:text-white">{label ? shortDate(label) : ''}</div>
                          {[...payload].reverse().map((p) => (
                            <div key={p.name} className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300">
                              <span className="flex items-center gap-1.5"><Swatch color={p.color ?? ''} />{p.name}</span>
                              <span className="font-mono tabular-nums">{pct(p.value)}</span>
                            </div>
                          ))}
                        </>
                      )}
                    />
                  }
                />
                {keys.map((key) => (
                  <Area key={key} type="monotone" dataKey={key} stackId="1" stroke={isDark ? '#0f172a' : '#ffffff'} strokeWidth={1} fill={colorOf(key)} fillOpacity={0.9} isAnimationActive={false} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <Legend items={keys.map((k) => ({ label: k, color: colorOf(k) }))} />
        </>
      )}
    </div>
  )
}

function ValueHistoryChart({ data, privacyMode, isDark }: { data: StocksAIViewData; privacyMode: boolean; isDark: boolean }) {
  const blue = isDark ? '#3987e5' : '#2a78d6'
  const ink = isDark ? '#94a3b8' : '#52514e'
  const axis = isDark ? '#64748b' : '#898781'
  const grid = isDark ? '#1e293b' : '#e1e0d9'
  return (
    <div className={CARD}>
      <CardHeader title="Portfolio value vs money invested" subtitle={data.history_since ? `Daily since ${shortDate(data.history_since)}` : undefined} />
      {data.history.length < 2 ? (
        <EmptyChart text="Not enough history yet." />
      ) : (
        <>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.history} margin={{ top: 4, right: 4, bottom: 0, left: privacyMode ? -40 : 0 }}>
                <defs>
                  <linearGradient id="aiValueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={blue} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={blue} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={grid} />
                <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: axis }} axisLine={false} tickLine={false} minTickGap={40} />
                <YAxis tickFormatter={(v) => (privacyMode ? '' : formatINRShort(v))} tick={{ fontSize: 11, fill: axis }} axisLine={false} tickLine={false} width={privacyMode ? 20 : 64} domain={['auto', 'auto']} />
                <Tooltip
                  content={
                    <ChartTooltip
                      render={(payload, label) => {
                        const p = payload[0].payload as StocksAIViewData['history'][number]
                        const gain = p.invested ? ((p.value - p.invested) / p.invested) * 100 : null
                        return (
                          <>
                            <div className="mb-1 font-semibold text-slate-900 dark:text-white">{label ? shortDate(label) : ''}</div>
                            <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-300"><span>Value</span><span className="font-mono">{privacyMode ? '•••' : formatINR(p.value)}</span></div>
                            <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-300"><span>Invested</span><span className="font-mono">{privacyMode ? '•••' : formatINR(p.invested)}</span></div>
                            <div className={['flex justify-between gap-4', trendClass(gain)].join(' ')}><span>Return</span><span className="font-mono">{signedPct(gain)}</span></div>
                          </>
                        )
                      }}
                    />
                  }
                />
                <Area type="stepAfter" dataKey="invested" name="Invested" stroke={ink} strokeDasharray="4 3" strokeWidth={1.5} fill="none" isAnimationActive={false} />
                <Area type="monotone" dataKey="value" name="Value" stroke={blue} strokeWidth={2} fill="url(#aiValueFill)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <Legend items={[{ label: 'Portfolio value', color: blue }, { label: 'Money invested (dashed)', color: ink }]} />
        </>
      )}
    </div>
  )
}

function SectorReturnsChart({ data, isDark }: { data: StocksAIViewData; isDark: boolean }) {
  const rows = [...data.sectors]
    .filter((s) => s.return_pct !== null)
    .map((s) => ({ label: s.label, value: s.return_pct ?? 0, share: s.share_pct }))
    .sort((a, b) => b.value - a.value)
  const axis = isDark ? '#64748b' : '#898781'
  const gain = isDark ? '#10b981' : '#059669'
  const loss = isDark ? '#f43f5e' : '#e11d48'
  return (
    <div className={CARD}>
      <CardHeader title="Return by equity sector" subtitle="Gain or loss since purchase, per AI sector." />
      <div style={{ height: Math.max(rows.length * 30 + 20, 160) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 44, bottom: 0, left: 8 }} barCategoryGap={6}>
            <XAxis type="number" hide domain={['dataMin', 'dataMax']} />
            <YAxis type="category" dataKey="label" width={150} tick={{ fontSize: 11, fill: axis }} axisLine={false} tickLine={false} />
            <ReferenceLine x={0} stroke={isDark ? '#334155' : '#c3c2b7'} />
            <Tooltip
              cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
              content={
                <ChartTooltip
                  render={(payload) => {
                    const r = payload[0].payload as (typeof rows)[number]
                    return (
                      <>
                        <div className="font-semibold text-slate-900 dark:text-white">{r.label}</div>
                        <div className={trendClass(r.value)}>{signedPct(r.value)} return</div>
                        <div className="text-slate-500">{pct(r.share)} of equity</div>
                      </>
                    )
                  }}
                />
              }
            />
            <Bar dataKey="value" radius={4} isAnimationActive={false} label={{ position: 'right', fontSize: 11, fill: axis, formatter: (v: unknown) => signedPct(Number(v)) }}>
              {rows.map((r) => <Cell key={r.label} fill={r.value >= 0 ? gain : loss} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function PnlContributionChart({ data, privacyMode, isDark }: { data: StocksAIViewData; privacyMode: boolean; isDark: boolean }) {
  // Plain fields only (Recharts spreads row data onto SVG bars; a `style` string would crash React).
  const rows = data.holdings
    .map((h) => ({ id: h.id, symbol: h.symbol, industry: h.industry, pnl: h.pnl, return_pct: h.return_pct }))
    .sort((a, b) => b.pnl - a.pnl)
  const axis = isDark ? '#64748b' : '#898781'
  const gain = isDark ? '#10b981' : '#059669'
  const loss = isDark ? '#f43f5e' : '#e11d48'
  return (
    <div className={CARD}>
      <CardHeader title="Who is helping, who is hurting" subtitle="Each holding's gain or loss since purchase." />
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 16, right: 4, bottom: 0, left: privacyMode ? -40 : 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={isDark ? '#1e293b' : '#e1e0d9'} />
            <XAxis dataKey="symbol" tick={{ fontSize: 10, fill: axis }} axisLine={false} tickLine={false} interval={0} angle={-35} textAnchor="end" height={56} />
            <YAxis tickFormatter={(v) => (privacyMode ? '' : formatINRShort(v))} tick={{ fontSize: 11, fill: axis }} axisLine={false} tickLine={false} width={privacyMode ? 20 : 56} />
            <ReferenceLine y={0} stroke={isDark ? '#334155' : '#c3c2b7'} />
            <Tooltip
              cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
              content={
                <ChartTooltip
                  render={(payload) => {
                    const h = payload[0].payload as (typeof rows)[number]
                    return (
                      <>
                        <div className="font-semibold text-slate-900 dark:text-white">{h.symbol}</div>
                        <div className="text-slate-500">{h.industry}</div>
                        <div className={trendClass(h.pnl)}>{privacyMode ? '•••' : `${h.pnl >= 0 ? '+' : ''}${formatINR(h.pnl)}`}</div>
                        <div className={trendClass(h.return_pct)}>{signedPct(h.return_pct)} on cost</div>
                      </>
                    )
                  }}
                />
              }
            />
            <Bar dataKey="pnl" radius={4} isAnimationActive={false}>
              {rows.map((h) => <Cell key={h.id} fill={h.pnl >= 0 ? gain : loss} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function StocksAIView() {
  const { privacyMode } = usePrivacyMode()
  const { isDark } = useTheme()
  const queryClient = useQueryClient()
  const viewQuery = useStocksAIViewQuery()
  const insightsQuery = useSectorInsightsQuery()
  const [rebuilding, setRebuilding] = useState(false)
  const [rebuildError, setRebuildError] = useState<string | null>(null)
  const [aiRunning, setAiRunning] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const autoRan = useRef(false)

  const data = viewQuery.data
  const report = insightsQuery.data
  const sectorColors = useColorMap(useMemo(() => (data?.sectors ?? []).map((s) => s.label), [data?.sectors]), isDark)
  const takes = useMemo(() => new Map(report?.content.sectors.map((t) => [t.sector, t]) ?? []), [report])

  function setView(view: StocksAIViewData) {
    queryClient.setQueryData(queryKeys.stocksAIView, view)
  }

  async function runAI(refresh: boolean) {
    setAiRunning(true)
    setAiError(null)
    try {
      queryClient.setQueryData(queryKeys.sectorInsights, await generateSectorInsights(refresh))
    } catch (err) {
      setAiError(errorMessage(err))
    } finally {
      setAiRunning(false)
    }
  }

  useEffect(() => {
    if (autoRan.current || !data || data.holdings.length === 0 || insightsQuery.isLoading || insightsQuery.isError) return
    const stale = !report || Date.now() - new Date(report.created_at).getTime() > REUSE_WINDOW_MS
    if (stale) {
      autoRan.current = true
      void runAI(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, insightsQuery.isLoading, insightsQuery.isError, report])

  async function handleRebuild() {
    setRebuilding(true)
    setRebuildError(null)
    try {
      setView(await rebuildHoldingHistory())
    } catch (err) {
      setRebuildError(errorMessage(err))
    } finally {
      setRebuilding(false)
    }
  }

  if (viewQuery.isLoading) {
    return (
      <div className="space-y-5">
        <div className="text-sm text-slate-500 dark:text-slate-400">
          Classifying your holdings and rebuilding their history… the first load can take 10–15 seconds.
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />)}
        </div>
        <div className="h-64 animate-pulse rounded-3xl bg-slate-100 dark:bg-slate-800" />
      </div>
    )
  }

  if (viewQuery.isError || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
        Could not load the AI view: {errorMessage(viewQuery.error)}
      </div>
    )
  }

  if (data.holdings.length === 0) {
    return <div className={CARD}><EmptyChart text="Add some investments to see your AI analytics." /></div>
  }

  const c = data.concentration

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-6">
        <Kpi label="Portfolio value" value={privacyMode ? '•••' : formatINRShort(data.total_value)} detail={`${c.holdings_count} open positions`} />
        <Kpi label="Overall return" value={signedPct(data.total_return_pct)} valueClass={trendClass(data.total_return_pct)} detail={privacyMode ? undefined : `${data.total_pnl >= 0 ? '+' : ''}${formatINRShort(data.total_pnl)}`} />
        <Kpi label="In single stocks" value={pct(c.direct_equity_pct, 0)} detail="rest in funds & gold" />
        <Kpi label="Largest stock" value={c.largest_stock ?? '—'} detail={c.largest_stock ? `${pct(c.top1_weight_pct)} of portfolio` : undefined} />
        <Kpi label="Top 5 stocks" value={pct(c.top5_weight_pct, 0)} detail="of the whole portfolio" />
        <Kpi label="Stocks act like" value={c.effective_holdings ? `${c.effective_holdings}` : '—'} detail="equal-sized positions" />
      </div>

      <PortfolioDNA data={data} isDark={isDark} privacyMode={privacyMode} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <EquitySectors data={data} colorOf={sectorColors.colorOf} named={sectorColors.named} isDark={isDark} takes={takes} />
        <HoldingsTreemap data={data} privacyMode={privacyMode} />
      </div>

      <AIAnalysisCard data={data} report={report} running={aiRunning} error={aiError} onRun={() => void runAI(Boolean(report))} />

      <ClassificationTable data={data} onUpdate={setView} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <MixOverTimeChart data={data} isDark={isDark} sectorColors={sectorColors} />
        <ValueHistoryChart data={data} privacyMode={privacyMode} isDark={isDark} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <SectorReturnsChart data={data} isDark={isDark} />
        <PnlContributionChart data={data} privacyMode={privacyMode} isDark={isDark} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
        <div className="space-y-0.5">
          {data.history_notes.map((note) => <div key={note}>⚠ {note}</div>)}
          <div>History is rebuilt from your transaction ledger and daily closing prices. US cost uses each trade's own exchange rate.</div>
        </div>
        <button
          type="button"
          onClick={() => void handleRebuild()}
          disabled={rebuilding}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold text-slate-500 hover:text-slate-800 disabled:opacity-60 dark:hover:text-slate-200"
        >
          <History className={['h-3.5 w-3.5', rebuilding ? 'animate-spin' : ''].join(' ')} />
          {rebuilding ? 'Rebuilding…' : 'Rebuild history'}
        </button>
        {rebuildError ? <div className="w-full text-rose-500">{rebuildError}</div> : null}
      </div>
    </div>
  )
}
