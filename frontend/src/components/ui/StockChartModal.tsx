import React, { useEffect, useState } from 'react'
import type { Holding as ApiHolding } from '../../lib/api'
import { formatINR, formatNativeMoney, formatSignedPct, getTrendClass } from '../../lib/format'
import { Icon } from '../Icon'
import { TradingViewChart, getCleanStockSymbol, getTradingViewSymbol } from './TradingViewChart'

export type StockChartModalProps = {
  holding: ApiHolding | null
  isOpen: boolean
  onClose: () => void
  onEdit?: (holding: ApiHolding) => void
}

function toNumber(value: string | number | null | undefined): number {
  return Number(value ?? 0)
}

export const StockChartModal: React.FC<StockChartModalProps> = ({
  holding,
  isOpen,
  onClose,
  onEdit,
}) => {
  const [historyPrice, setHistoryPrice] = useState<number | null>(null)

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  useEffect(() => {
    setHistoryPrice(null)
  }, [holding?.id])

  if (!isOpen || !holding) return null

  const cleanSymbol = getCleanStockSymbol(holding.symbol)
  const tvSymbol = getTradingViewSymbol({
    symbol: holding.symbol,
    exchangeSymbol: holding.exchange_symbol,
    exchange: holding.exchange,
    country: holding.country,
  })
  const currentPrice = toNumber(holding.current_price)
  // Closed positions are no longer refreshed, so the chart has the newer price there.
  const displayPrice = toNumber(holding.quantity) > 0 ? currentPrice : historyPrice ?? currentPrice
  const avgBuyPrice = toNumber(holding.avg_buy_price)
  const returnPct = avgBuyPrice > 0 ? ((displayPrice - avgBuyPrice) / avgBuyPrice) * 100 : toNumber(holding.return_pct)
  const pnl = displayPrice - avgBuyPrice

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-6"
      aria-modal="true"
      role="dialog"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog Card */}
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col rounded-3xl border border-slate-200/90 bg-white shadow-2xl transition-all dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <span
              className={[
                'h-9 w-1.5 shrink-0 rounded-full',
                pnl >= 0 ? 'bg-emerald-500' : 'bg-rose-500',
              ].join(' ')}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                  {cleanSymbol}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {holding.country === 'US' ? 'US · ' : 'IN · '}
                  {tvSymbol}
                </span>
                <span className="rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 dark:bg-teal-500/15 dark:text-teal-400">
                  {holding.asset_type.toUpperCase()}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {holding.company_name} {holding.sector ? `· ${holding.sector}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Price & Return display */}
            <div className="text-right">
              <div className="font-mono text-base font-bold text-slate-900 dark:text-white">
                {formatNativeMoney(displayPrice, holding.currency)}
                {holding.country === 'US' && (
                  <span className="ml-1.5 text-xs font-normal text-slate-400">
                    ({formatINR(displayPrice * toNumber(holding.effective_fx_rate_to_inr))})
                  </span>
                )}
              </div>
              <div className="flex items-center justify-end gap-2">
                {toNumber(holding.avg_buy_price) > 0 && (
                  <span className="font-mono text-[11px] font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-md" title="Average Buy Price">
                    Buy: {formatNativeMoney(toNumber(holding.avg_buy_price), holding.currency)}
                  </span>
                )}
                <span className={['font-mono text-xs font-semibold', getTrendClass(pnl)].join(' ')}>
                  {formatSignedPct(returnPct)} return
                </span>
              </div>
            </div>

            {/* Manage / Edit Button */}
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onEdit(holding)
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                title="Manage or Edit this investment position"
              >
                <Icon name="edit" className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>
            )}

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
              aria-label="Close chart dialog"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body / Chart */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <TradingViewChart
            holdingId={holding.id}
            symbol={holding.symbol}
            exchangeSymbol={holding.exchange_symbol}
            exchange={holding.exchange}
            country={holding.country}
            currency={holding.currency}
            assetType={holding.asset_type}
            avgBuyPrice={holding.avg_buy_price}
            currentPrice={displayPrice}
            onLatestPriceChange={setHistoryPrice}
            height={560}
            showToolbar={true}
          />
        </div>
      </div>
    </div>
  )
}

