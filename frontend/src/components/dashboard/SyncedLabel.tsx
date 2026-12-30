import { latestTimestamp } from '../../lib/dashboard'
import { useBankAccountsQuery, useCreditCardsQuery, useHoldingsQuery } from '../../queries/hooks'

/** "Synced 30 Dec, 10:25 pm": the newest price refresh or balance edit. */
export default function SyncedLabel() {
  const holdings = useHoldingsQuery().data ?? []
  const cards = useCreditCardsQuery().data ?? []
  const banks = useBankAccountsQuery().data ?? []
  const latest = latestTimestamp([
    ...holdings.flatMap((item) => [item.updated_at, item.last_price_refreshed_at]),
    ...cards.map((item) => item.updated_at),
    ...banks.map((item) => item.updated_at),
  ])
  if (!latest) return <>Your money at a glance</>
  const text = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(latest)
  return <>Synced {text}</>
}
