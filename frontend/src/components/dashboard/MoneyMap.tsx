import { useState } from 'react'
import type { WealthBucketItem } from '../../lib/api'
import { num } from '../../lib/dashboard'
import { formatUSD } from '../../lib/format'
import WealthBucketModal from '../ui/WealthBucketModal'
import { Card, CardHeader, Empty, Loading, Tile, mutedText, useFigures } from './ui'

export type Bucket = { key: string; label: string; value: number; percentage: number; color: string; items: WealthBucketItem[] }

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

export default function MoneyMap({ buckets, liabilities, usdRate, loading }: { buckets: Bucket[]; liabilities: number; usdRate: number; loading: boolean }) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  const { hide, money } = useFigures()
  const items = buckets.reduce((sum, bucket) => sum + bucket.items.length, 0)

  const detail = (bucket: Bucket) => {
    if (bucket.key === 'us_stocks' && usdRate > 0) return `${hide(formatUSD(bucket.value / usdRate))} at ₹${usdRate.toFixed(1)}`
    if (bucket.key === 'deposits') return 'refundable'
    if (bucket.items.length === 0) return null
    if (bucket.key === 'banks' || bucket.key === 'epf') return plural(bucket.items.length, 'account')
    if (bucket.key === 'mutual_funds') return plural(bucket.items.length, 'fund')
    if (bucket.key === 'ind_stocks') return plural(bucket.items.length, 'holding')
    return plural(bucket.items.length, 'item')
  }

  return (
    <Card>
      <CardHeader
        title="Where your money is"
        action={buckets.length > 0 ? (
          <span className={`text-[13px] ${mutedText}`}>
            <span className="hidden sm:inline">{plural(items, 'item')} across {plural(buckets.length, 'bucket')} · </span>Liabilities {money(liabilities)}
          </span>
        ) : null}
      />
      {loading ? <Loading /> : buckets.length === 0 ? <Empty>Add a bank account or a holding to see your split.</Empty> : (
        <>
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {buckets.map((bucket) => <div key={bucket.key} style={{ width: `${bucket.percentage}%`, backgroundColor: bucket.color }} className="min-w-1" />)}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
            {buckets.map((bucket) => {
              const note = detail(bucket)
              return (
                <Tile key={bucket.key} onClick={() => setOpenKey(bucket.key)}>
                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-slate-700 dark:text-slate-100">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: bucket.color }} />
                    <span className="truncate">{bucket.label}</span>
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{money(bucket.value)}</div>
                  <div className={`mt-0.5 text-[13px] ${mutedText}`}>{hide(`${bucket.percentage.toFixed(1)}%`)}{note ? ` · ${note}` : ''}</div>
                </Tile>
              )
            })}
          </div>
        </>
      )}
      <WealthBucketModal bucket={buckets.find((bucket) => bucket.key === openKey) ?? null} onClose={() => setOpenKey(null)} />
    </Card>
  )
}
