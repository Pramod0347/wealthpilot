import type { ReactNode } from 'react'
import { usePrivacyMode } from '../../context/PrivacyContext'
import { formatINR, formatINRShort, formatSignedPct } from '../../lib/format'

export type Tone = 'teal' | 'rose' | 'amber' | 'sky' | 'purple' | 'slate'

export const toneText: Record<Tone, string> = {
  teal: 'text-teal-600 dark:text-teal-300',
  rose: 'text-rose-600 dark:text-rose-300',
  amber: 'text-amber-600 dark:text-amber-300',
  sky: 'text-sky-600 dark:text-sky-300',
  purple: 'text-purple-600 dark:text-purple-300',
  slate: 'text-slate-900 dark:text-white',
}

const pillTone: Record<Tone, string> = {
  teal: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  sky: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  purple: 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
}

const tileBorder: Partial<Record<Tone, string>> = {
  rose: 'border-rose-300 dark:border-rose-500/45',
  amber: 'border-amber-300 dark:border-amber-500/45',
}

export const MASK = '••••'
export const mutedText = 'text-slate-500 dark:text-slate-400'
export const labelText = `text-[11px] font-semibold uppercase tracking-[0.1em] ${mutedText}`

/** Formats the user's own figures, or hides them while privacy mode is on. */
export function useFigures() {
  const { privacyMode } = usePrivacyMode()
  const hide = (text: string) => (privacyMode ? MASK : text)
  const plain = (value: number) => (Math.abs(value) >= 100_000 ? formatINRShort(value) : formatINR(value))
  return {
    privacyMode,
    hide,
    money: (value: number) => hide(plain(value)),
    signedMoney: (value: number) => hide(`${value > 0 ? '+' : ''}${plain(value)}`),
    signedPct: (value: number) => hide(formatSignedPct(value)),
    /** Gain/loss colour, dropped in privacy mode because the colour alone gives it away. */
    trend: (value: number): Tone => (privacyMode || value === 0 ? 'slate' : value > 0 ? 'teal' : 'rose'),
  }
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/50 dark:shadow-none sm:p-6 ${className}`}>
      {children}
    </section>
  )
}

export function CardHeader({ title, note, action, tone = 'slate' }: { title: string; note?: ReactNode; action?: ReactNode; tone?: Tone }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className={`text-base font-semibold ${toneText[tone]}`}>{title}</h2>
        {note ? <p className={`mt-0.5 text-[13px] ${mutedText}`}>{note}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function Tile({ children, tone, className = '', onClick }: { children: ReactNode; tone?: Tone; className?: string; onClick?: () => void }) {
  const base = `min-w-0 rounded-xl border p-3.5 text-left sm:p-4 bg-slate-50/70 dark:bg-slate-800/35 ${(tone && tileBorder[tone]) || 'border-slate-200 dark:border-slate-800'} ${className}`
  if (!onClick) return <div className={base}>{children}</div>
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${base} transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 dark:hover:border-slate-600 dark:hover:bg-slate-800/70`}
    >
      {children}
    </button>
  )
}

export function Stat({ label, value, note, tone = 'slate' }: { label: string; value: string; note?: string; tone?: Tone }) {
  return (
    <Tile>
      <div className={labelText}>{label}</div>
      <div className={`mt-1 truncate font-mono text-lg font-semibold tabular-nums sm:text-xl ${toneText[tone]}`}>{value}</div>
      {note ? <div className={`mt-0.5 text-[13px] ${mutedText}`}>{note}</div> : null}
    </Tile>
  )
}

export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${pillTone[tone]}`}>{children}</span>
}

export function Bar({ pct, color, thick = false }: { pct: number; color: string; thick?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700/50 ${thick ? 'h-2.5' : 'h-2'}`}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: color }} />
    </div>
  )
}

export function QuietButton({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:hover:bg-slate-800"
    >
      {children}
    </button>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className={`py-6 text-center text-sm ${mutedText}`}>{children}</p>
}

export function Loading({ className = 'h-24' }: { className?: string }) {
  return <div aria-label="Loading" className={`animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60 ${className}`} />
}

export const tooltipBox = 'rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900'
