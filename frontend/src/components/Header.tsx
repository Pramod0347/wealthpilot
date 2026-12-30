import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTheme } from '../context/ThemeContext'
import { usePrivacyMode } from '../context/PrivacyContext'
import { Icon } from './Icon'
import Logo from './Logo'
import DayChangeChip from './DayChangeChip'
import { apiFetch, type MarketOverviewItem } from '../lib/api'
import { useMarketOverviewQuery } from '../queries/hooks'
import { queryKeys } from '../queries/queryKeys'

const MARKETS = [
  { symbol: '^NSEI', label: 'NIFTY 50' },
  { symbol: '^BSESN', label: 'SENSEX' },
  { symbol: 'GC=F', label: 'GOLD 24K' },
  { symbol: 'SI=F', label: 'SILVER 1KG' },
]

function formatMarketValue(numVal: number, currency: string, label: string) {
  if (label === 'NIFTY 50' || label === 'SENSEX') {
    return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(numVal)
  }
  if (currency === 'USD') {
    return `$${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(numVal)}`
  }
  if (currency === 'INR') {
    return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(numVal)}`
  }
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(numVal)
}

/** Shows a dash when there is no live price, never a stand-in number. */
function MarketChip({ label, item }: { label: string; item: MarketOverviewItem | undefined }) {
  const price = item && !item.error ? item.price : null
  const change = price === null ? null : item?.change_pct ?? null
  const updated = price === null ? '' : formatMarketTimestamp(item?.last_updated ?? null)
  return (
    <div
      title={price === null ? 'No live price right now' : updated ? `Updated ${updated}` : undefined}
      className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
        {price === null ? '—' : formatMarketValue(price, item?.currency ?? 'INR', label)}
        {change !== null ? (
          <span className={change >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
            {change > 0 ? '+' : ''}{change.toFixed(2)}%
          </span>
        ) : null}
      </div>
    </div>
  )
}

function formatMarketTimestamp(value: string | null) {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  })
    .format(parsed)
    .replace('AM', 'am')
    .replace('PM', 'pm')
}

const iconButton = "grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-white"

export default function Header({
  className = '',
  title = 'Dashboard',
  subtitle,
  onLogout,
}: {
  className?: string
  title?: string
  subtitle?: ReactNode
  onLogout?: () => void
}) {
  const { isDark, toggleTheme } = useTheme()
  const { privacyMode, togglePrivacyMode } = usePrivacyMode()
  const queryClient = useQueryClient()
  const [snapshot, setSnapshot] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const markets = useMarketOverviewQuery().data ?? []

  async function recordSnapshot() {
    if (snapshot === 'saving') return
    setSnapshot('saving')
    try {
      await apiFetch('/api/portfolio/snapshots/today', { method: 'POST' })
      setSnapshot('saved')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['portfolio', 'performance'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary }),
        queryClient.invalidateQueries({ queryKey: queryKeys.analyticsSummary }),
        queryClient.invalidateQueries({ queryKey: queryKeys.portfolioIntelligence }),
      ])
    } catch (error) {
      console.error('Failed to record snapshot', error)
      setSnapshot('failed')
    }
    window.setTimeout(() => setSnapshot('idle'), 4000)
  }

  const snapshotLabel = { idle: 'Record snapshot', saving: 'Saving…', saved: 'Snapshot saved', failed: "Couldn't save, retry" }[snapshot]
  const chips = MARKETS.map(({ symbol, label }) => <MarketChip key={symbol} label={label} item={markets.find((item) => item.symbol === symbol)} />)

  return (
    <header
      className={`sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/95 lg:px-6 xl:px-8 ${className}`}
    >
      <div className="flex min-h-[64px] items-center gap-3 py-2.5 lg:min-h-[68px]">
        <div className="lg:hidden"><Logo mobile /></div>
        <div className="min-w-[120px] flex-1">
          <h1 className="truncate text-base font-semibold tracking-[-0.01em] text-slate-900 dark:text-white lg:text-xl">{title}</h1>
          {subtitle ? <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">{subtitle}</p> : null}
        </div>

        <div className="no-scrollbar hidden min-w-0 items-center gap-2 overflow-x-auto min-[1440px]:flex"><DayChangeChip />{chips}</div>

        <button
          type="button"
          onClick={recordSnapshot}
          disabled={snapshot === 'saving'}
          title="Save today's portfolio value"
          aria-label={snapshotLabel}
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-white transition-colors disabled:opacity-70 sm:px-3.5 ${snapshot === 'failed' ? 'bg-rose-600 hover:bg-rose-500' : 'bg-teal-700 hover:bg-teal-600'}`}
        >
          <Icon name={snapshot === 'saving' ? 'refresh' : snapshot === 'saved' ? 'paid' : 'add'} className={`h-4 w-4 ${snapshot === 'saving' ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline" aria-live="polite">{snapshotLabel}</span>
        </button>
        <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
          <button type="button" onClick={togglePrivacyMode} className={iconButton} aria-label={privacyMode ? 'Show amounts' : 'Hide amounts'} title={privacyMode ? 'Show amounts' : 'Hide amounts'}>
            <Icon name={privacyMode ? 'viewOff' : 'view'} className="h-4 w-4" />
          </button>
          <button type="button" onClick={toggleTheme} className={iconButton} aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'} title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>
            <Icon name={isDark ? 'sun' : 'moon'} className="h-4 w-4" />
          </button>
          {onLogout ? (
            <button type="button" onClick={onLogout} className="hidden h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:hover:border-slate-700 lg:block">
              Logout
            </button>
          ) : null}
        </div>
      </div>

      <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-slate-100 py-2 dark:border-slate-800/80 min-[1440px]:hidden"><DayChangeChip />{chips}</div>
    </header>
  )
}
