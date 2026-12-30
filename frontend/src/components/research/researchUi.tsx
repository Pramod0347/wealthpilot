import type { ReactNode } from 'react'
import { ExternalLink, Sparkles } from 'lucide-react'
import type { AIResearchSource } from '../../lib/api'
import type { Tone } from '../../lib/researchLabels'

export const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500'
export const CARD =
  'rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-6'
export const TILE =
  'rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800/60 dark:bg-slate-800/40'

const TONE_BADGE: Record<Tone, string> = {
  good: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  warn: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  bad: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  none: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
}

export function ToneBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-block shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${TONE_BADGE[tone]}`}>
      {children}
    </span>
  )
}

/** Green for a rise, red for a fall, grey for no change or unknown. */
export function changeClass(value: number | null | undefined) {
  if (!value) return 'text-slate-500 dark:text-slate-400'
  return value > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{children}</h3>
      {aside}
    </div>
  )
}

/** One-line AI explanation above a set of figures. Nothing is shown when there isn't one. */
export function AINote({ text }: { text: string | null | undefined }) {
  if (!text) return null
  return (
    <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" aria-label="AI explanation" />
      <span>{text}</span>
    </p>
  )
}

export function FigureList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
      {rows.map(([name, value]) => (
        <div key={name} className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-slate-500 dark:text-slate-400">{name}</dt>
          <dd
            className={
              value.startsWith('Not ')
                ? 'text-right text-slate-400 dark:text-slate-500'
                : 'text-right font-mono font-semibold text-slate-900 dark:text-white'
            }
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function Segmented<T extends string>({
  options, value, onChange, label,
}: {
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs dark:border-slate-800 dark:bg-slate-800"
    >
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={[
            'rounded-lg px-3 py-1.5 font-semibold transition-colors',
            value === key
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white'
              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
          ].join(' ')}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

const DATA_SOURCES: Record<string, string> = {
  fundamentals: 'Company figures',
  market: 'Price & risk figures',
  analysts: 'Analyst ratings',
}

export function shortDate(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export function SourceLinks({ ids, sources }: { ids: string[]; sources: Map<string, AIResearchSource> }) {
  const items = ids.map((id) => sources.get(id)).filter((source): source is AIResearchSource => Boolean(source))
  if (items.length === 0) return null
  return (
    <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400 dark:text-slate-500">
      {items.map((source) => {
        const label = DATA_SOURCES[source.id] ?? [source.name, shortDate(source.data_as_of)].filter(Boolean).join(', ')
        return source.url ? (
          <a
            key={source.id}
            href={source.url}
            target="_blank"
            rel="noreferrer"
            title={source.title ?? undefined}
            className="inline-flex items-center gap-1 hover:text-teal-600 dark:hover:text-teal-300"
          >
            {label} <ExternalLink className="h-2.5 w-2.5" />
          </a>
        ) : (
          <span key={source.id}>{label}</span>
        )
      })}
    </span>
  )
}
