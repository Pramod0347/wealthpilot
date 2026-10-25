import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  createChart,
  ColorType,
  LineStyle,
  CandlestickSeries,
  AreaSeries,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  type IPriceLine,
  type CandlestickData,
  type AreaData,
  type HistogramData,
  type SeriesOptionsMap,
  type Time,
} from 'lightweight-charts'
import { useTheme } from '../../context/ThemeContext'
import { Icon } from '../Icon'
import { apiFetch } from '../../lib/api'
import { formatNativeMoney } from '../../lib/format'

// ─── Public Utility Exports ────────────────────────────────────────────────────

export function getCleanStockSymbol(symbol: string): string {
  return (symbol || '')
    .replace(/\.(NS|BO|BSE|NSE)$/i, '')
    .trim()
    .toUpperCase()
}

export function getTradingViewSymbol(params: {
  symbol: string
  exchangeSymbol?: string | null
  exchange?: string | null
  country?: string
}): string {
  const { symbol, exchangeSymbol, exchange, country } = params
  const clean = getCleanStockSymbol(symbol)
  if (country === 'US') {
    const ex = (exchange || '').toUpperCase()
    if (ex === 'NYSE') return `NYSE:${clean}`
    if (ex === 'AMEX') return `AMEX:${clean}`
    return `NASDAQ:${clean}`
  }
  const ex = (exchange || '').toUpperCase()
  const exSym = (exchangeSymbol || '').toUpperCase()
  if (ex === 'BSE' || exSym.endsWith('.BO')) return `BSE:${clean}`
  return `NSE:${clean}`
}

export function getTickertapeUrl(symbol: string): string {
  return `https://www.tickertape.in/search?q=${encodeURIComponent(getCleanStockSymbol(symbol))}`
}

export function getTradingViewUrl(tvSymbol: string): string {
  return `https://www.tradingview.com/symbols/${tvSymbol.replace(':', '-')}/`
}

export function getGoogleFinanceUrl(symbol: string, country = 'IN'): string {
  const clean = getCleanStockSymbol(symbol)
  const exchange = country === 'US' ? 'NASDAQ' : 'NSE'
  return `https://www.google.com/finance/quote/${clean}:${exchange}`
}

// ─── Types ────────────────────────────────────────────────────────────────────

type OHLCVBar = {
  time: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

type NavBar = {
  time: string
  value: number
}

type RangeKey = '1W' | '1M' | '3M' | '6M' | '1Y' | '3Y' | '5Y' | 'ALL'

const RANGE_OPTIONS: { label: string; value: RangeKey }[] = [
  { label: '1W', value: '1W' },
  { label: '1M', value: '1M' },
  { label: '3M', value: '3M' },
  { label: '6M', value: '6M' },
  { label: '1Y', value: '1Y' },
  { label: '3Y', value: '3Y' },
  { label: '5Y', value: '5Y' },
  { label: 'All', value: 'ALL' },
]

// ─── Component Props ──────────────────────────────────────────────────────────

export type TradingViewChartProps = {
  holdingId?: number | null
  symbol?: string
  exchangeSymbol?: string | null
  exchange?: string | null
  country?: string
  currency?: string
  assetType?: string
  avgBuyPrice?: number | string | null
  currentPrice?: number | string | null
  height?: number | string
  className?: string
  showToolbar?: boolean
  allowSymbolChange?: boolean  // kept for API compat, unused in this implementation
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildChartColors(isDark: boolean) {
  return {
    background: isDark ? '#0f172a' : '#ffffff',        // slate-950 / white
    grid: isDark ? '#1e293b' : '#f1f5f9',              // slate-800 / slate-100
    text: isDark ? '#94a3b8' : '#64748b',              // slate-400 / slate-500
    crosshair: isDark ? '#475569' : '#cbd5e1',         // slate-600 / slate-300
    upColor: '#10b981',                                // emerald-500
    downColor: '#f43f5e',                              // rose-500
    upWick: '#10b981',
    downWick: '#f43f5e',
    areaLine: '#14b8a6',                               // teal-500
    areaTop: isDark ? 'rgba(20,184,166,0.3)' : 'rgba(20,184,166,0.18)',
    areaBottom: 'rgba(20,184,166,0)',
    volume: isDark ? 'rgba(148,163,184,0.18)' : 'rgba(100,116,139,0.12)',
  }
}

// ─── Main Component ───────────────────────────────────────────────────────────

export const TradingViewChart: React.FC<TradingViewChartProps> = ({
  holdingId,
  symbol = '',
  exchangeSymbol,
  exchange,
  country = 'IN',
  currency,
  assetType = 'stock',
  avgBuyPrice,
  currentPrice,
  height = 420,
  className = '',
  showToolbar = true,
}) => {
  const { isDark } = useTheme()
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const areaSeriesRef = useRef<ISeriesApi<'Area'> | null>(null)
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const candlePriceLineRef = useRef<IPriceLine | null>(null)
  const areaPriceLineRef = useRef<IPriceLine | null>(null)

  const [range, setRange] = useState<RangeKey>('1Y')
  const [chartType, setChartType] = useState<'candle' | 'area'>('area')
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'success'>('idle')
  const [errorMsg, setErrorMsg] = useState<string>('')
  const [ohlcvData, setOhlcvData] = useState<OHLCVBar[]>([])
  const [navData, setNavData] = useState<NavBar[]>([])

  const isMutualFund = assetType === 'mutual_fund'

  const tvSymbol = getTradingViewSymbol({ symbol, exchangeSymbol, exchange, country })
  const tickertapeUrl = getTickertapeUrl(symbol)
  const tradingViewUrl = getTradingViewUrl(tvSymbol)
  const googleFinanceUrl = getGoogleFinanceUrl(symbol, country)

  // ── Fetch data from our backend ────────────────────────────────────────────
  const fetchData = useCallback(async (selectedRange: RangeKey) => {
    if (!holdingId) return
    setStatus('loading')
    setErrorMsg('')
    try {
      const data = await apiFetch(`/api/holdings/${holdingId}/price-history?range=${selectedRange}`)
      if (isMutualFund) {
        setNavData(data as NavBar[])
      } else {
        setOhlcvData(data as OHLCVBar[])
      }
      setStatus('success')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load price data'
      setErrorMsg(msg)
      setStatus('error')
    }
  }, [holdingId, isMutualFund])

  // ── Trigger fetch when range or holding changes ────────────────────────────
  useEffect(() => {
    void fetchData(range)
  }, [fetchData, range])

  // ── Create/destroy chart when container mounts/unmounts ───────────────────
  useEffect(() => {
    if (!chartContainerRef.current) return
    const colors = buildChartColors(isDark)
    const containerHeight = typeof height === 'number' ? height : parseInt(String(height), 10) || 420

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: colors.background },
        textColor: colors.text,
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, Roboto, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: colors.grid, style: 1 },
        horzLines: { color: colors.grid, style: 1 },
      },
      crosshair: {
        vertLine: { color: colors.crosshair, labelBackgroundColor: isDark ? '#334155' : '#e2e8f0' },
        horzLine: { color: colors.crosshair, labelBackgroundColor: isDark ? '#334155' : '#e2e8f0' },
      },
      rightPriceScale: {
        borderColor: colors.grid,
        scaleMargins: { top: 0.1, bottom: 0.25 },
      },
      timeScale: {
        borderColor: colors.grid,
        timeVisible: false,
        secondsVisible: false,
        rightOffset: 5,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      handleScroll: true,
      handleScale: true,
      width: chartContainerRef.current.clientWidth,
      height: containerHeight - 2,
    })
    chartRef.current = chart

    // Candlestick series (v5 API: chart.addSeries(CandlestickSeries, options))
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: colors.upColor,
      downColor: colors.downColor,
      borderUpColor: colors.upColor,
      borderDownColor: colors.downColor,
      wickUpColor: colors.upWick,
      wickDownColor: colors.downWick,
      visible: false,
    })
    candleSeriesRef.current = candleSeries

    // Area series
    const areaSeries = chart.addSeries(AreaSeries, {
      lineColor: colors.areaLine,
      topColor: colors.areaTop,
      bottomColor: colors.areaBottom,
      lineWidth: 2,
      visible: true,
    })
    areaSeriesRef.current = areaSeries

    // Volume histogram series (bottom)
    const volumeSeries = chart.addSeries(HistogramSeries, {
      color: colors.volume,
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    })
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
    })
    volumeSeriesRef.current = volumeSeries

    // Responsive resize
    const resizeObserver = new ResizeObserver(() => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth })
      }
    })
    resizeObserver.observe(chartContainerRef.current)

    return () => {
      resizeObserver.disconnect()
      chart.remove()
      chartRef.current = null
      candleSeriesRef.current = null
      areaSeriesRef.current = null
      volumeSeriesRef.current = null
      candlePriceLineRef.current = null
      areaPriceLineRef.current = null
    }
  }, [isDark, height])

  // ── Apply data to chart when ohlcvData/navData changes ───────────────────
  useEffect(() => {
    if (!chartRef.current || status !== 'success') return
    const colors = buildChartColors(isDark)

    if (isMutualFund) {
      // MF: area chart with "value" key
      if (areaSeriesRef.current && navData.length > 0) {
        areaSeriesRef.current.setData(
          navData.map(r => ({ time: r.time as Time, value: r.value })) as AreaData[]
        )
        areaSeriesRef.current.applyOptions({ visible: true })
        candleSeriesRef.current?.applyOptions({ visible: false })
        volumeSeriesRef.current?.setData([])
        chartRef.current.timeScale().fitContent()
      }
      return
    }

    if (ohlcvData.length === 0) return

    const candleData: CandlestickData[] = ohlcvData.map(r => ({
      time: r.time as Time,
      open: r.open,
      high: r.high,
      low: r.low,
      close: r.close,
    }))

    const areaChartData: AreaData[] = ohlcvData.map(r => ({
      time: r.time as Time,
      value: r.close,
    }))

    const volumeData = ohlcvData.map(r => ({
      time: r.time as Time,
      value: r.volume,
      color: r.close >= r.open ? colors.upColor + '44' : colors.downColor + '44',
    }))

    if (chartType === 'candle') {
      candleSeriesRef.current?.setData(candleData)
      candleSeriesRef.current?.applyOptions({ visible: true })
      areaSeriesRef.current?.applyOptions({ visible: false })
    } else {
      areaSeriesRef.current?.setData(areaChartData)
      areaSeriesRef.current?.applyOptions({ visible: true })
      candleSeriesRef.current?.applyOptions({ visible: false })
    }

    volumeSeriesRef.current?.setData(volumeData)
    chartRef.current.timeScale().fitContent()
  }, [ohlcvData, navData, chartType, isDark, status, isMutualFund])

  // ── Update colours when theme changes (without full chart rebuild) ─────────
  useEffect(() => {
    if (!chartRef.current) return
    const colors = buildChartColors(isDark)
    chartRef.current.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: colors.background },
        textColor: colors.text,
      },
      grid: {
        vertLines: { color: colors.grid },
        horzLines: { color: colors.grid },
      },
    })
    areaSeriesRef.current?.applyOptions({
      lineColor: colors.areaLine,
      topColor: colors.areaTop,
      bottomColor: colors.areaBottom,
    })
    candleSeriesRef.current?.applyOptions({
      upColor: colors.upColor,
      downColor: colors.downColor,
      borderUpColor: colors.upColor,
      borderDownColor: colors.downColor,
    })
  }, [isDark])

  // ── Purchase price highlight line on chart ─────────────────────────────────
  const numericAvgBuy = Number(avgBuyPrice ?? 0)

  useEffect(() => {
    if (!numericAvgBuy || numericAvgBuy <= 0) {
      if (candlePriceLineRef.current && candleSeriesRef.current) {
        try {
          candleSeriesRef.current.removePriceLine(candlePriceLineRef.current)
        } catch {}
        candlePriceLineRef.current = null
      }
      if (areaPriceLineRef.current && areaSeriesRef.current) {
        try {
          areaSeriesRef.current.removePriceLine(areaPriceLineRef.current)
        } catch {}
        areaPriceLineRef.current = null
      }
      return
    }

    const priceLineOptions = {
      price: numericAvgBuy,
      color: isDark ? '#fbbf24' : '#d97706',
      lineWidth: 2 as const,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'Avg Buy',
    }

    if (candleSeriesRef.current) {
      if (candlePriceLineRef.current) {
        candlePriceLineRef.current.applyOptions(priceLineOptions)
      } else {
        candlePriceLineRef.current = candleSeriesRef.current.createPriceLine(priceLineOptions)
      }
    }

    if (areaSeriesRef.current) {
      if (areaPriceLineRef.current) {
        areaPriceLineRef.current.applyOptions(priceLineOptions)
      } else {
        areaPriceLineRef.current = areaSeriesRef.current.createPriceLine(priceLineOptions)
      }
    }
  }, [numericAvgBuy, isDark, ohlcvData, navData])

  const containerHeight = typeof height === 'number' ? `${height}px` : height

  return (
    <div className={`flex flex-col gap-2.5 ${className}`}>
      {/* Toolbar: Range + Purchase Highlight + Chart type toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Range pills */}
        <div className="flex items-center gap-1">
          {RANGE_OPTIONS.map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRange(opt.value)}
              className={[
                'rounded-lg px-2.5 py-1 text-xs font-semibold transition-all',
                range === opt.value
                  ? 'bg-teal-500/15 text-teal-600 dark:bg-teal-500/20 dark:text-teal-400'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
              ].join(' ')}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {/* Purchase value highlight indicator */}
          {numericAvgBuy > 0 && (
            <div
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:border-amber-500/20 dark:text-amber-300"
              title={`Purchase price (Avg Buy): ${formatNativeMoney(numericAvgBuy, currency || (country === 'US' ? 'USD' : 'INR'))}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              <span className="text-[11px] font-medium opacity-80">Avg Buy:</span>
              <span className="font-mono font-bold">
                {formatNativeMoney(numericAvgBuy, currency || (country === 'US' ? 'USD' : 'INR'))}
              </span>
            </div>
          )}

          {/* Chart type toggle (only for stocks/ETFs) */}
          {!isMutualFund && (
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setChartType('area')}
                title="Area / Line"
                className={[
                  'flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all',
                  chartType === 'area'
                    ? 'bg-white text-teal-600 shadow-2xs dark:bg-slate-800 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400',
                ].join(' ')}
              >
                Area
              </button>
              <button
                type="button"
                onClick={() => setChartType('candle')}
                title="Candlestick"
                className={[
                  'flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all',
                  chartType === 'candle'
                    ? 'bg-white text-teal-600 shadow-2xs dark:bg-slate-800 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400',
                ].join(' ')}
              >
                <Icon name="chart" className="h-3.5 w-3.5" />
                Candle
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Chart container */}
      <div
        className="relative w-full overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800"
        style={{ height: containerHeight }}
      >
        {/* Loading overlay */}
        {status === 'loading' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-50/80 backdrop-blur-xs dark:bg-slate-900/80">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Icon name="refresh" className="h-4 w-4 animate-spin text-teal-500" />
              <span>Loading {getCleanStockSymbol(symbol)} data…</span>
            </div>
          </div>
        )}

        {/* Error state */}
        {status === 'error' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-50 p-4 dark:bg-slate-950">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500">
              <Icon name="warning" className="h-5 w-5" />
            </div>
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              {errorMsg || 'Could not load price history.'}
            </p>
            <button
              type="button"
              onClick={() => void fetchData(range)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              Retry
            </button>
          </div>
        )}

        {/* No holdingId guard */}
        {!holdingId && status === 'idle' && (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            Select a holding to view chart
          </div>
        )}

        {/* Lightweight Charts canvas */}
        <div ref={chartContainerRef} className="h-full w-full" />
      </div>

      {/* Research links toolbar */}
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 text-slate-400">
            <span className="font-semibold">Data:</span>
            <span className="font-mono text-slate-600 dark:text-slate-300">
              {isMutualFund ? 'MFAPI (AMFI NAV)' : 'Yahoo Finance via yfinance'}
            </span>
            {!isMutualFund && (
              <>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span>Chart: lightweight-charts</span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {country !== 'US' && (
              <a
                href={tickertapeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Tickertape <Icon name="externalLink" className="h-3 w-3 opacity-50" />
              </a>
            )}
            <a
              href={tradingViewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              TradingView <Icon name="externalLink" className="h-3 w-3 opacity-50" />
            </a>
            <a
              href={googleFinanceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Google Finance <Icon name="externalLink" className="h-3 w-3 opacity-50" />
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
