import { useState } from 'react'
import { RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import type {
  MarketIndexItem, MarketMoveExplainer, MarketNewsFeed, MarketNewsItem, ResearchHomeData, ResearchWatchlist,
} from '../../lib/api'
import { formatINR, formatSignedPct } from '../../lib/format'
import { secondaryButtonClass } from '../../styles/buttonStyles'
import { getCleanStockSymbol } from '../ui/TradingViewChart'
import { CARD, Segmented, SectionTitle, changeClass } from './researchUi'

const NEWS_SHOWN = 6
const INDEX_NAMES: Record<string, string> = {
  'BSE SENSEX': 'Sensex',
  'BANK NIFTY': 'Bank Nifty',
  'NIFTY IT': 'Nifty IT',
  'DOMESTIC GOLD (10g)': 'Gold (10g)',
  'NASDAQ 100': 'Nasdaq 100',
}
const MOVERS = [['gainers', 'Gainers'], ['losers', 'Losers'], ['active', 'Most traded']] as const

function IndexTile({ index, onSelect }: { index: MarketIndexItem; onSelect: (symbol: string) => void }) {
  // Index levels are points, not money. Gold is a price.
  const level = index.price == null
    ? '—'
    : index.symbol === 'GC=F'
      ? formatINR(Math.round(index.price))
      : index.price.toLocaleString('en-IN', { maximumFractionDigits: 0 })
  const etf = index.matching_etf
  return (
    <button
      type="button"
      disabled={!etf}
      onClick={() => etf && onSelect(etf)}
      title={etf ? `Open ${getCleanStockSymbol(etf)}, a related ETF` : undefined}
      className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-left shadow-sm transition-colors enabled:hover:border-teal-500/50 dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{INDEX_NAMES[index.name] ?? index.name}</div>
      <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">{level}</div>
      <div className={`mt-0.5 font-mono text-xs font-semibold ${changeClass(index.change_pct)}`}>
        {index.change_pct == null ? 'Change unavailable' : formatSignedPct(index.change_pct)}
      </div>
    </button>
  )
}

function TodaysMarket({ explainer, news, isLoading }: {
  explainer: MarketMoveExplainer | null
  news: MarketNewsItem[]
  isLoading: boolean
}) {
  if (!explainer) {
    return (
      <section className={CARD}>
        <SectionTitle>Today's market</SectionTitle>
        <p className="mt-2 text-xs text-slate-400">
          {isLoading ? "Reading today's headlines…" : 'Market news isn\'t loading right now.'}
        </p>
      </section>
    )
  }
  const byId = new Map(news.map((item) => [item.id, item]))
  const DirectionIcon = explainer.direction === 'UP' ? TrendingUp : explainer.direction === 'DOWN' ? TrendingDown : null
  const tone = explainer.direction === 'UP' ? 1 : explainer.direction === 'DOWN' ? -1 : 0
  return (
    <section className={CARD}>
      <div className="flex items-center gap-2.5">
        {DirectionIcon ? <DirectionIcon className={`h-5 w-5 shrink-0 ${changeClass(tone)}`} /> : null}
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{explainer.headline}</h2>
      </div>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{explainer.summary}</p>
      {explainer.reasons.length > 0 ? (
        <ul className="mt-4 grid gap-x-8 gap-y-3 md:grid-cols-2">
          {explainer.reasons.map((reason) => {
            const source = reason.source_ids.map((id) => byId.get(id)).find(Boolean)
            return (
              <li key={reason.text} className="border-l-2 border-slate-200 pl-3 text-[13px] leading-relaxed text-slate-700 dark:border-slate-700 dark:text-slate-200">
                {reason.text}
                {source?.url ? (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    title={source.title}
                    className="block text-[11px] text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-300"
                  >
                    {source.source}, {source.published_at}
                  </a>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      <p className="mt-4 text-[11px] text-slate-400 dark:text-slate-500">
        {explainer.generated_by === 'AI' ? "AI summary of today's headlines" : "Taken from today's headlines"}
      </p>
    </section>
  )
}

function StockRow({ name, symbol, price, change, onSelect }: {
  name: string
  symbol: string
  price: number | null | undefined
  change: number | null | undefined
  onSelect: (symbol: string) => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(symbol)}
        className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
      >
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-slate-900 dark:text-white">{name}</span>
          <span className="block font-mono text-[11px] text-slate-400 dark:text-slate-500">{getCleanStockSymbol(symbol)}</span>
        </span>
        <span className="shrink-0 text-right font-mono tabular-nums">
          <span className="block text-[13px] font-semibold text-slate-900 dark:text-white">
            {price == null ? 'No price' : formatINR(price)}
          </span>
          <span className={`block text-xs font-semibold ${changeClass(change)}`}>
            {change == null ? '—' : formatSignedPct(change)}
          </span>
        </span>
      </button>
    </li>
  )
}

export default function DiscoverHome({
  home, isLoading, hasError, news, isNewsLoading, watchlist, isRefreshing, onRefresh, onSelect, onManageWatchlist,
}: {
  home: ResearchHomeData | undefined
  isLoading: boolean
  hasError: boolean
  news: MarketNewsFeed | undefined
  isNewsLoading: boolean
  watchlist: ResearchWatchlist | null
  isRefreshing: boolean
  onRefresh: () => void
  onSelect: (symbol: string) => void
  onManageWatchlist: () => void
}) {
  const [moversTab, setMoversTab] = useState<(typeof MOVERS)[number][0]>('gainers')
  const [allNews, setAllNews] = useState(false)
  const movers = home ? { gainers: home.top_gainers, losers: home.top_losers, active: home.most_active }[moversTab] : []
  const items = news?.items ?? []
  const watched = watchlist?.items ?? []

  return (
    <div className="space-y-5">
      {hasError ? (
        <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          Couldn't refresh market data. {home ? `These figures are from ${home.last_updated}.` : 'Try again in a minute.'}
        </div>
      ) : null}

      <section>
        <div className="mb-3 flex items-center justify-between gap-3 px-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {home ? `Market on ${home.last_updated}. Prices may be delayed.` : isLoading ? 'Loading the market…' : 'Market data unavailable'}
          </p>
          <button type="button" onClick={onRefresh} disabled={isRefreshing} className={`${secondaryButtonClass} !px-3 !py-1.5 !text-xs`}>
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {home
            ? home.indices.map((index) => <IndexTile key={index.name} index={index} onSelect={onSelect} />)
            : isLoading
              ? Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="h-[92px] animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
                ))
              : null}
        </div>
      </section>

      <TodaysMarket explainer={news?.explainer ?? null} news={items} isLoading={isNewsLoading} />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={CARD}>
          <SectionTitle
            aside={
              <button type="button" onClick={onManageWatchlist} className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300">
                See all
              </button>
            }
          >
            Your watchlist
          </SectionTitle>
          {watched.length > 0 ? (
            <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800/60">
              {watched.slice(0, 5).map((item) => (
                <StockRow key={item.id} name={item.name} symbol={item.symbol} price={item.current_price} change={item.change_percent} onSelect={onSelect} />
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Open a stock and choose "Add to watchlist" to follow it here.</p>
          )}
        </section>

        <section className={CARD}>
          <SectionTitle aside={<Segmented label="Movers" options={MOVERS} value={moversTab} onChange={setMoversTab} />}>
            Big movers
          </SectionTitle>
          {movers.length > 0 ? (
            <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800/60">
              {movers.map((item) => (
                <StockRow key={item.symbol} name={item.name} symbol={item.symbol} price={item.price} change={item.change_pct} onSelect={onSelect} />
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-slate-400">{isLoading ? 'Loading…' : 'Nothing to show.'}</p>
          )}
        </section>
      </div>

      {items.length > 0 ? (
        <section className={CARD}>
          <SectionTitle>Market news</SectionTitle>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800/60">
            {(allNews ? items : items.slice(0, NEWS_SHOWN)).map((item) => (
              <li key={item.id}>
                <a
                  href={item.url ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                >
                  <span className="text-[13px] leading-snug text-slate-800 group-hover:text-teal-700 dark:text-slate-200 dark:group-hover:text-teal-300">
                    {item.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">{item.source}, {item.published_at}</span>
                </a>
              </li>
            ))}
          </ul>
          {items.length > NEWS_SHOWN ? (
            <button
              type="button"
              onClick={() => setAllNews(!allNews)}
              className="mt-2 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300"
            >
              {allNews ? 'Show less' : `Show ${items.length - NEWS_SHOWN} more`}
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
