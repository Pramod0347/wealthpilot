import { useState } from 'react'
import { createPortal } from 'react-dom'
import { usePrivacyMode } from '../context/PrivacyContext'
import { formatINR, formatSignedPct } from '../lib/format'
import { useDayChangeQuery } from '../queries/hooks'
import { formatSnapshotDate } from '../utils/snapshotDelta'
import BottomSheet from './ui/BottomSheet'

const signedMoney = (value: number) => `${value > 0 ? '+' : ''}${formatINR(value)}`

/** Header chip: how the user's stocks moved since the previous close. Tap for each stock. */
export default function DayChangeChip() {
  const [open, setOpen] = useState(false)
  const { privacyMode } = usePrivacyMode()
  const { data } = useDayChangeQuery()
  const show = (text: string) => (privacyMode ? '••••' : text)
  const color = (value: number) =>
    privacyMode || value === 0 ? 'text-slate-900 dark:text-white' : value > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'

  if (data && data.items.length === 0 && data.missing.length === 0) return null
  const amount = data?.change_amount == null ? null : Number(data.change_amount)
  const day = data?.market_date ? formatSnapshotDate(data.market_date) : null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={!data}
        title="Change since the previous market close. Click to see each stock."
        className="shrink-0 rounded-xl border border-teal-600/40 bg-teal-50/60 px-3 py-1.5 text-left transition-colors hover:border-teal-600 dark:border-teal-500/40 dark:bg-teal-500/10 dark:hover:border-teal-400"
      >
        <span className="block whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">My stocks{day ? ` · ${day}` : ''}</span>
        <span className={`mt-0.5 block whitespace-nowrap font-mono text-xs font-semibold tabular-nums ${color(amount ?? 0)}`}>
          {amount === null ? '—' : <>{show(signedMoney(amount))} {show(formatSignedPct(Number(data?.change_pct ?? 0)))}</>}
        </span>
      </button>
      {/* The header's blur would trap a fixed element, so this renders on the body. */}
      {open ? createPortal(<BottomSheet open={open} onClose={() => setOpen(false)} title="Stock change since last close" subtitle={day ? `Latest market day: ${day}. Mutual funds are not included.` : undefined} className="sm:max-w-lg">
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {data?.items.map((item) => (
            <li key={item.symbol} className="flex items-center justify-between gap-4 py-2.5">
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">{item.symbol}</span>
                <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                  {item.name}{item.market_date !== data.market_date ? ` · ${formatSnapshotDate(item.market_date)}` : ''}
                </span>
              </span>
              <span className={`shrink-0 text-right font-mono text-sm font-semibold tabular-nums ${color(Number(item.change_amount))}`}>
                {show(signedMoney(Number(item.change_amount)))}
                <span className="block text-xs">{formatSignedPct(Number(item.change_pct))}</span>
              </span>
            </li>
          ))}
        </ul>
        {data && data.missing.length > 0 ? <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">No reliable last close for {data.missing.join(', ')}, so not counted.</p> : null}
      </BottomSheet>, document.body) : null}
    </>
  )
}
