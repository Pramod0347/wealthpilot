import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Bookmark,
  Building2,
  Check,
  Clock,
  Edit3,
  FileText,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react'
import {
  addResearchWatchlistItem,
  createResearchWatchlist,
  createSavedResearchNote,
  deleteResearchWatchlist,
  deleteResearchWatchlistItem,
  deleteSavedResearchNote,
  getCompanyResearchBundle,
  getMarketNewsFeed,
  getResearchHomeData,
  updateSavedResearchNote,
  type SavedResearchNote,
  type SavedResearchNotePayload,
} from '../lib/api'
import { formatINR, formatSignedPct } from '../lib/format'
import {
  useCompanyResearchBundleQuery,
  useMarketNewsQuery,
  useResearchHomeQuery,
  useResearchSearchQuery,
  useResearchWatchlistsQuery,
  useSavedResearchNotesQuery,
} from '../queries/hooks'
import { queryKeys } from '../queries/queryKeys'
import { primaryButtonClass, secondaryButtonClass } from '../styles/buttonStyles'
import { Icon } from './Icon'
import AssetView from './research/AssetView'
import DiscoverHome from './research/DiscoverHome'
import IPOWatch from './research/IPOWatch'
import BottomSheet from './ui/BottomSheet'
import { getCleanStockSymbol } from './ui/TradingViewChart'

// ─── Design Tokens ────────────────────────────────────────────────────────────
const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500'
const CARD_CONTAINER =
  'rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-7'
const INNER_TILE =
  'rounded-2xl border border-slate-100 bg-slate-50/80 p-4 sm:p-5 transition-colors dark:border-slate-800/60 dark:bg-slate-800/40'
const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 outline-none transition-colors focus:border-teal-500 focus:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:focus:border-teal-400'

const POPULAR_TICKERS = [
  { symbol: 'RELIANCE.NS', display: 'RELIANCE', name: 'Reliance' },
  { symbol: 'TCS.NS', display: 'TCS', name: 'TCS' },
  { symbol: 'HDFCBANK.NS', display: 'HDFCBANK', name: 'HDFC Bank' },
  { symbol: 'INFY.NS', display: 'INFY', name: 'Infosys' },
  { symbol: 'ICICIBANK.NS', display: 'ICICIBANK', name: 'ICICI Bank' },
  { symbol: 'ETERNAL.NS', display: 'ETERNAL', name: 'Eternal (Zomato)' },
  { symbol: 'NIFTYBEES.NS', display: 'NIFTYBEES', name: 'Nifty 50 ETF' },
  { symbol: 'GOLDBEES.NS', display: 'GOLDBEES', name: 'Gold ETF' },
  { symbol: 'ITBEES.NS', display: 'ITBEES', name: 'IT ETF' },
  { symbol: 'MON100.NS', display: 'MON100', name: 'Nasdaq 100 ETF' },
]

export default function ResearchPage() {
  const queryClient = useQueryClient()

  // Workspace state
  const [globalView, setGlobalView] = useState<'discover' | 'ipos' | 'watchlist' | 'saved_research'>('discover')
  const [isRefreshingMarketData, setIsRefreshingMarketData] = useState(false)
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null)
  const [isRefreshingResearch, setIsRefreshingResearch] = useState(false)

  const [savedSentimentFilter, setSavedSentimentFilter] = useState<'ALL' | 'BULLISH' | 'NEUTRAL' | 'BEARISH'>('ALL')

  // Search state
  const [searchQuery, setSearchQuery] = useState('')
  const [assetTypeFilter, setAssetTypeFilter] = useState<'ALL' | 'STOCK' | 'ETF'>('ALL')
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false)

  // Feedback banner
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [bannerTone, setBannerTone] = useState<'emerald' | 'rose' | 'amber'>('emerald')

  // Watchlist & note modals
  const [isAddToWatchlistOpen, setIsAddToWatchlistOpen] = useState(false)
  const [isNewWatchlistOpen, setIsNewWatchlistOpen] = useState(false)
  const [selectedWatchlistId, setSelectedWatchlistId] = useState<number | null>(null)
  const [targetPriceInput, setTargetPriceInput] = useState('')
  const [watchlistNotesInput, setWatchlistNotesInput] = useState('')
  const [newWatchlistName, setNewWatchlistName] = useState('')
  const [newWatchlistDesc, setNewWatchlistDesc] = useState('')

  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false)
  const [editingNote, setEditingNote] = useState<SavedResearchNote | null>(null)
  const [noteForm, setNoteForm] = useState<SavedResearchNotePayload>({
    symbol: '',
    company_name: '',
    title: '',
    thesis: '',
    rating: 'BULLISH',
    target_price: '',
    horizon: '6-12 Months',
  })

  // Queries
  const { data: homeData, isLoading: isHomeLoading, error: homeError } = useResearchHomeQuery(
    selectedSymbol === null && globalView === 'discover',
  )
  const { data: marketNews, isLoading: isMarketNewsLoading } = useMarketNewsQuery(
    selectedSymbol === null && globalView === 'discover',
  )
  const { data: searchResults = [], isLoading: isSearchLoading } = useResearchSearchQuery(searchQuery, assetTypeFilter)
  const { data: researchBundle, isLoading: isResearchLoading } = useCompanyResearchBundleQuery(
    selectedSymbol || '',
    Boolean(selectedSymbol) && globalView === 'discover',
  )
  const overview = researchBundle?.overview
  const { data: watchlists = [], isLoading: isWatchlistsLoading } = useResearchWatchlistsQuery()
  const { data: savedNotes = [] } = useSavedResearchNotesQuery()
  const showNotice = (message: string, tone: 'emerald' | 'rose' | 'amber' = 'emerald') => {
    setBannerTone(tone)
    setStatusMessage(message)
  }

  const [activeWatchlistId, setActiveWatchlistId] = useState<number | null>(null)

  useEffect(() => {
    if (watchlists.length > 0 && activeWatchlistId === null) {
      setActiveWatchlistId(watchlists[0].id)
    }
  }, [watchlists, activeWatchlistId])

  const activeWatchlist = useMemo(() => {
    return watchlists.find((w) => w.id === activeWatchlistId) || watchlists[0] || null
  }, [watchlists, activeWatchlistId])

  const totalWatchlistItems = useMemo(() => {
    return watchlists.reduce((acc, wl) => acc + (wl.items?.length || 0), 0)
  }, [watchlists])

  const isAlreadyInActiveWatchlist = useMemo(() => {
    if (!activeWatchlist || !selectedSymbol) return false
    const norm = selectedSymbol.toUpperCase()
    return activeWatchlist.items.some((item) => item.symbol.toUpperCase() === norm)
  }, [activeWatchlist, selectedSymbol])

  const handleSelectSymbol = (sym: string) => {
    setSelectedSymbol(sym)
    setSearchQuery('')
    setIsSearchDropdownOpen(false)
    setGlobalView('discover')
  }

  const refreshResearchQuote = async () => {
    if (!selectedSymbol) return
    setIsRefreshingResearch(true)
    try {
      const bundle = await getCompanyResearchBundle(selectedSymbol, undefined, true)
      queryClient.setQueryData(queryKeys.researchAssetBundle(selectedSymbol), bundle)
      showNotice(`Refreshed quote for ${getCleanStockSymbol(selectedSymbol)}.`, 'emerald')
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to refresh stock data', 'rose')
    } finally {
      setIsRefreshingResearch(false)
    }
  }

  const refreshWatchlists = () => {
    void queryClient.invalidateQueries({ queryKey: ['research', 'watchlists'] })
  }

  const refreshNotes = () => {
    void queryClient.invalidateQueries({ queryKey: ['research', 'notes'] })
  }

  const refreshMarketData = async () => {
    setIsRefreshingMarketData(true)
    try {
      const snapshot = await getResearchHomeData(undefined, true)
      queryClient.setQueryData(queryKeys.researchHome, snapshot)
      getMarketNewsFeed(undefined, true)
        .then((feed) => queryClient.setQueryData(queryKeys.researchMarketNews, feed))
        .catch(() => undefined)
      showNotice('Refreshed benchmark market indices and movers.', 'emerald')
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to refresh market data', 'rose')
    } finally {
      setIsRefreshingMarketData(false)
    }
  }

  const cleanSym = getCleanStockSymbol(overview?.symbol || selectedSymbol || '')

  const handleConfirmAddToWatchlist = async (event: FormEvent) => {
    event.preventDefault()
    if (!overview) return
    const wlId = selectedWatchlistId || (watchlists[0] ? watchlists[0].id : null)
    if (!wlId) return

    try {
      await addResearchWatchlistItem(wlId, {
        symbol: overview.symbol,
        name: overview.name,
        asset_type: overview.asset_type as 'STOCK' | 'ETF',
        target_price: targetPriceInput ? Number(targetPriceInput) : null,
        notes: watchlistNotesInput.trim() || null,
        added_price: overview.current_price,
      })
      setIsAddToWatchlistOpen(false)
      setTargetPriceInput('')
      setWatchlistNotesInput('')
      showNotice(`Added ${cleanSym} to watchlist.`, 'emerald')
      refreshWatchlists()
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to add item to watchlist', 'rose')
    }
  }

  const handleCreateWatchlist = async (event: FormEvent) => {
    event.preventDefault()
    if (!newWatchlistName.trim()) return

    try {
      const created = await createResearchWatchlist({
        name: newWatchlistName.trim(),
        description: newWatchlistDesc.trim() || null,
      })
      setIsNewWatchlistOpen(false)
      setNewWatchlistName('')
      setNewWatchlistDesc('')
      refreshWatchlists()
      setActiveWatchlistId(created.id)
      showNotice(`Created watchlist "${created.name}".`, 'emerald')
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to create watchlist', 'rose')
    }
  }

  const handleDeleteWatchlist = async (wlId: number) => {
    if (!window.confirm('Are you sure you want to delete this watchlist?')) return
    try {
      await deleteResearchWatchlist(wlId)
      refreshWatchlists()
      setActiveWatchlistId(null)
      showNotice('Watchlist deleted.', 'amber')
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to delete watchlist', 'rose')
    }
  }

  const handleDeleteWatchlistItem = async (wlId: number, itemId: number) => {
    try {
      await deleteResearchWatchlistItem(wlId, itemId)
      refreshWatchlists()
      showNotice('Removed item from watchlist.', 'amber')
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to remove from watchlist', 'rose')
    }
  }

  const handleOpenCreateNote = (sym?: string, name?: string) => {
    const symbolToUse = sym || overview?.symbol || selectedSymbol || 'RELIANCE.NS'
    const nameToUse = name || overview?.name || selectedSymbol || 'Reliance Industries'
    setEditingNote(null)
    setNoteForm({
      symbol: symbolToUse,
      company_name: nameToUse,
      title: '',
      thesis: '',
      rating: 'BULLISH',
      target_price: '',
      horizon: '6-12 Months',
    })
    setIsNoteModalOpen(true)
  }

  const handleOpenEditNote = (note: SavedResearchNote) => {
    setEditingNote(note)
    setNoteForm({
      symbol: note.symbol,
      company_name: note.company_name,
      title: note.title,
      thesis: note.thesis,
      rating: note.rating,
      target_price: note.target_price ? String(note.target_price) : '',
      horizon: note.horizon || '6-12 Months',
    })
    setIsNoteModalOpen(true)
  }

  const handleSubmitNote = async (event: FormEvent) => {
    event.preventDefault()
    if (!noteForm.title.trim() || !noteForm.thesis.trim()) return

    try {
      if (editingNote) {
        await updateSavedResearchNote(editingNote.id, {
          title: noteForm.title.trim(),
          thesis: noteForm.thesis.trim(),
          rating: noteForm.rating,
          target_price: noteForm.target_price ? Number(noteForm.target_price) : null,
          horizon: noteForm.horizon || null,
        })
        showNotice(`Updated thesis "${noteForm.title.trim()}".`, 'emerald')
      } else {
        await createSavedResearchNote({
          symbol: noteForm.symbol,
          company_name: noteForm.company_name,
          title: noteForm.title.trim(),
          thesis: noteForm.thesis.trim(),
          rating: noteForm.rating,
          target_price: noteForm.target_price ? Number(noteForm.target_price) : null,
          horizon: noteForm.horizon || null,
        })
        showNotice(`Saved research thesis for ${getCleanStockSymbol(noteForm.symbol)}.`, 'emerald')
      }
      setIsNoteModalOpen(false)
      refreshNotes()
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to save research thesis', 'rose')
    }
  }

  const handleDeleteNote = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this research note?')) return
    try {
      await deleteSavedResearchNote(id)
      refreshNotes()
      showNotice('Research note deleted.', 'amber')
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to delete note', 'rose')
    }
  }

  const filteredSavedNotes = useMemo(() => {
    if (savedSentimentFilter === 'ALL') return savedNotes
    return savedNotes.filter((n) => n.rating === savedSentimentFilter)
  }, [savedNotes, savedSentimentFilter])

  return (
    <div className="mx-auto min-w-0 w-full max-w-[1600px] space-y-6 lg:space-y-8 pb-12">
      {/* Toast Alert Banner */}
      {statusMessage ? (
        <div
          className={[
            'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-sm transition-all',
            bannerTone === 'emerald'
              ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : bannerTone === 'rose'
                ? 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200'
                : 'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-100',
          ].join(' ')}
        >
          <div className="flex items-center gap-2">
            <Icon
              name={bannerTone === 'emerald' ? 'paid' : bannerTone === 'rose' ? 'warning' : 'alert'}
              className="h-4 w-4 shrink-0"
            />
            <span className="font-medium">{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="shrink-0 p-1 opacity-70 hover:opacity-100"
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* ── TOP COMMAND & PULSE BAR ── */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 lg:flex-row lg:items-center lg:justify-between lg:px-6 lg:py-3.5">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-teal-500" />
            </span>
            <span className={LABEL}>Equity & ETF Research</span>
          </div>
          <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">|</span>
          <span className="text-xs text-slate-600 dark:text-slate-300">
            {homeData?.last_updated ? `Session ${homeData.last_updated}` : 'Indian equities, ETFs & IPOs'}
          </span>
          <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800/60">
              <Bookmark className="h-3 w-3 text-amber-500" />
              <span className="font-semibold text-slate-900 dark:text-white">{totalWatchlistItems}</span>
              <span className="text-slate-400">Watchlist</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1 dark:border-slate-800 dark:bg-slate-800/60">
              <FileText className="h-3 w-3 text-teal-500" />
              <span className="font-semibold text-slate-900 dark:text-white">{savedNotes.length}</span>
              <span className="text-slate-400">Theses</span>
            </div>
          </div>
        </div>

        {/* Workspace Segmented Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800 self-start lg:self-auto">
          {(
            [
              { key: 'discover', label: 'Discover', icon: Search, count: null },
              { key: 'ipos', label: 'IPOs', icon: Building2, count: null },
              { key: 'watchlist', label: 'Watchlist', icon: Bookmark, count: totalWatchlistItems },
              { key: 'saved_research', label: 'Saved Theses', icon: FileText, count: savedNotes.length },
            ] as const
          ).map(({ key, label, icon: TabIcon, count }) => {
            const isActive = globalView === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setGlobalView(key)}
                className={[
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                  isActive
                    ? 'bg-teal-500 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                ].join(' ')}
              >
                <TabIcon className="h-3.5 w-3.5" />
                <span>{label}</span>
                {count !== null && count > 0 ? (
                  <span
                    className={[
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
                    ].join(' ')}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── VIEW 2: IPO WATCH ── */}
      {globalView === 'ipos' && <IPOWatch />}

      {/* ── VIEW 1: DISCOVER ── */}
      {globalView === 'discover' && (
        <div className="space-y-6 lg:space-y-8">
          {/* Search & Quick Screener Card */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search Indian stocks (e.g. Reliance, TCS, HDFC Bank) or ETFs (e.g. NIFTYBEES, GOLDBEES)..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setIsSearchDropdownOpen(true)
                  }}
                  onFocus={() => setIsSearchDropdownOpen(true)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2.5 pl-10 pr-10 text-xs text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:border-slate-800 dark:bg-slate-800/60 dark:text-white dark:focus:border-teal-400 dark:focus:bg-slate-900 sm:text-sm"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setIsSearchDropdownOpen(false)
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}

                {isSearchDropdownOpen && (searchResults.length > 0 || isSearchLoading) && searchQuery.trim().length > 0 ? (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    {isSearchLoading && searchResults.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-slate-400">Searching assets…</div>
                    ) : (
                      searchResults.map((item) => (
                        <button
                          key={item.symbol}
                          type="button"
                          onClick={() => handleSelectSymbol(item.symbol)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500/10 font-mono text-[11px] font-bold text-teal-600 dark:text-teal-400">
                              {item.display_symbol.slice(0, 2)}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                                <span>{item.name}</span>
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800">
                                  {item.exchange}
                                </span>
                              </div>
                              <div className="font-mono text-[11px] text-slate-400">
                                {item.display_symbol} {item.sector ? `· ${item.sector}` : ''}
                              </div>
                            </div>
                          </div>
                          <span className="rounded-full bg-teal-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-teal-600 dark:text-teal-400">
                            {item.asset_type}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                ) : null}
              </div>

              {/* Asset Type Filter */}
              <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs dark:border-slate-800 dark:bg-slate-800">
                {(['ALL', 'STOCK', 'ETF'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setAssetTypeFilter(type)}
                    className={[
                      'rounded-lg px-3 py-1.5 font-semibold transition-all',
                      assetTypeFilter === type
                        ? 'bg-teal-500 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                    ].join(' ')}
                  >
                    {type === 'ALL' ? 'All Assets' : type === 'STOCK' ? 'Stocks' : 'ETFs'}
                  </button>
                ))}
              </div>
            </div>

            {/* Popular Quick Selector Pills */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
              <span className="mr-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <TrendingUp className="h-3.5 w-3.5 text-teal-500" />
                Quick Analysis:
              </span>
              {POPULAR_TICKERS.map((p) => (
                <button
                  key={p.symbol}
                  type="button"
                  onClick={() => handleSelectSymbol(p.symbol)}
                  className={[
                    'rounded-xl px-2.5 py-1 text-xs font-semibold transition-all',
                    selectedSymbol === p.symbol
                      ? 'bg-teal-500 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                  ].join(' ')}
                >
                  {p.display}
                </button>
              ))}
            </div>
          </div>

          {selectedSymbol === null ? (
            <DiscoverHome
              home={homeData}
              isLoading={isHomeLoading}
              hasError={Boolean(homeError)}
              news={marketNews}
              isNewsLoading={isMarketNewsLoading}
              watchlist={activeWatchlist}
              isRefreshing={isRefreshingMarketData}
              onRefresh={() => void refreshMarketData()}
              onSelect={handleSelectSymbol}
              onManageWatchlist={() => setGlobalView('watchlist')}
            />
          ) : (
            <AssetView
              key={selectedSymbol}
              symbol={selectedSymbol}
              bundle={researchBundle}
              isLoading={isResearchLoading}
              isRefreshing={isRefreshingResearch}
              inWatchlist={isAlreadyInActiveWatchlist}
              onBack={() => setSelectedSymbol(null)}
              onRefresh={() => void refreshResearchQuote()}
              onAddToWatchlist={() => setIsAddToWatchlistOpen(true)}
              onWriteThesis={() => handleOpenCreateNote()}
              onSelect={handleSelectSymbol}
            />
          )}
        </div>
      )}

      {/* ── VIEW 3: WATCHLIST MANAGER ── */}
      {globalView === 'watchlist' && (
        <div className={CARD_CONTAINER}>
          <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {watchlists.map((wl) => (
                <button
                  key={wl.id}
                  type="button"
                  onClick={() => setActiveWatchlistId(wl.id)}
                  className={[
                    'inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all',
                    activeWatchlist?.id === wl.id
                      ? 'bg-teal-500 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                  ].join(' ')}
                >
                  <span>{wl.name}</span>
                  <span
                    className={[
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
                      activeWatchlist?.id === wl.id
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
                    ].join(' ')}
                  >
                    {wl.items?.length || 0}
                  </span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setIsNewWatchlistOpen(true)}
                className={['rounded-xl px-3 py-1.5 text-xs', secondaryButtonClass].join(' ')}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New List</span>
              </button>
            </div>

            {activeWatchlist && !activeWatchlist.is_default ? (
              <button
                type="button"
                onClick={() => void handleDeleteWatchlist(activeWatchlist.id)}
                className="inline-flex items-center gap-1.5 self-end rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-500/20 dark:text-rose-400 dark:hover:bg-rose-500/10 sm:self-auto"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete List</span>
              </button>
            ) : null}
          </div>

          <div className="pt-6">
            {isWatchlistsLoading ? (
              <div className="py-12 text-center">
                <Icon name="refresh" className="mx-auto h-6 w-6 animate-spin text-teal-500" />
                <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Loading watchlists…</div>
              </div>
            ) : activeWatchlist && activeWatchlist.items && activeWatchlist.items.length > 0 ? (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3.5">Asset / Symbol</th>
                      <th className="px-4 py-3.5 text-right font-mono">LTP (₹)</th>
                      <th className="px-4 py-3.5 text-right font-mono">Day Change</th>
                      <th className="px-4 py-3.5 text-right font-mono">Target Price</th>
                      <th className="px-4 py-3.5">Research Status</th>
                      <th className="px-4 py-3.5">Notes</th>
                      <th className="px-4 py-3.5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {activeWatchlist.items.map((item) => {
                      const itemCleanSym = getCleanStockSymbol(item.symbol)
                      const isItemPositive = (item.change || 0) >= 0

                      return (
                        <tr
                          key={item.id}
                          onClick={() => handleSelectSymbol(item.symbol)}
                          className="cursor-pointer transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-teal-500/10 font-mono text-xs font-bold text-teal-600 dark:text-teal-400">
                                {itemCleanSym.slice(0, 2)}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                                  <span>{item.name}</span>
                                  <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                    {item.asset_type}
                                  </span>
                                </div>
                                <div className="font-mono text-[11px] text-teal-600 dark:text-teal-400">
                                  {itemCleanSym}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                            {item.current_price ? formatINR(item.current_price) : '—'}
                          </td>

                          <td className="px-4 py-3.5 text-right font-mono font-semibold">
                            {item.change !== null && item.change !== undefined ? (
                              <span className={isItemPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                                {isItemPositive ? '+' : ''}
                                {formatSignedPct(item.change_percent || 0)}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 dark:text-white">
                            {item.target_price ? formatINR(Number(item.target_price)) : '—'}
                          </td>

                          <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                            {item.has_saved_thesis ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                <Check className="h-3 w-3" />
                                Thesis Saved
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenCreateNote(item.symbol, item.name)}
                                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                              >
                                <Plus className="h-3 w-3" />
                                Add Thesis
                              </button>
                            )}
                          </td>

                          <td className="max-w-xs truncate px-4 py-3.5 text-slate-500 dark:text-slate-400">
                            {item.notes || '—'}
                          </td>

                          <td className="px-4 py-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => void handleDeleteWatchlistItem(activeWatchlist.id, item.id)}
                              className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                              title="Remove from watchlist"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-16 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <Bookmark className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                  No Assets in Watchlist
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-xs text-slate-400">
                  Search and add stocks or ETFs from the Discover tab to track target buy prices and thesis notes.
                </p>
                <button
                  type="button"
                  onClick={() => setGlobalView('discover')}
                  className={['mt-5', primaryButtonClass].join(' ')}
                >
                  <Search className="h-4 w-4" />
                  <span>Discover Stocks &amp; ETFs</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── VIEW 4: SAVED RESEARCH & THESES ── */}
      {globalView === 'saved_research' && (
        <div className={CARD_CONTAINER}>
          <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'BULLISH', 'NEUTRAL', 'BEARISH'] as const).map((sent) => (
                <button
                  key={sent}
                  type="button"
                  onClick={() => setSavedSentimentFilter(sent)}
                  className={[
                    'rounded-xl px-3 py-1.5 text-xs font-semibold transition-all',
                    savedSentimentFilter === sent
                      ? 'bg-teal-500 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                  ].join(' ')}
                >
                  {sent === 'ALL' ? `All Theses (${savedNotes.length})` : sent}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleOpenCreateNote()}
              className={['self-start rounded-xl px-3.5 py-2 text-xs sm:self-auto', primaryButtonClass].join(' ')}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Write New Thesis</span>
            </button>
          </div>

          <div className="pt-6">
            {filteredSavedNotes.length === 0 ? (
              <div className="py-16 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <FileText className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                  No Research Theses Found
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-xs text-slate-400">
                  Capture your investment theses, fundamental growth drivers, and target price horizons.
                </p>
                <button
                  type="button"
                  onClick={() => handleOpenCreateNote()}
                  className={['mt-5', primaryButtonClass].join(' ')}
                >
                  <Plus className="h-4 w-4" />
                  <span>Write Thesis</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredSavedNotes.map((note) => {
                  const noteCleanSym = getCleanStockSymbol(note.symbol)
                  const isBull = note.rating === 'BULLISH'
                  const isBear = note.rating === 'BEARISH'

                  return (
                    <article
                      key={note.id}
                      className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSelectSymbol(note.symbol)}
                                className="font-mono text-sm font-bold text-teal-600 hover:underline dark:text-teal-400"
                              >
                                {noteCleanSym}
                              </button>
                              <span
                                className={[
                                  'rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                                  isBull
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : isBear
                                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                                ].join(' ')}
                              >
                                {note.rating}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-slate-400">{note.company_name}</div>
                            <h4 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                              {note.title}
                            </h4>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditNote(note)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              title="Edit thesis"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteNote(note.id)}
                              className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                              title="Delete thesis"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="mt-3 line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {note.thesis}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs text-slate-500 dark:border-slate-800">
                        <div>
                          {note.target_price ? (
                            <span>
                              Target:{' '}
                              <strong className="font-mono text-slate-900 dark:text-white">
                                {formatINR(Number(note.target_price))}
                              </strong>
                            </span>
                          ) : (
                            <span className="text-slate-400">No target set</span>
                          )}
                        </div>
                        {note.horizon ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Clock className="h-3 w-3" />
                            {note.horizon}
                          </span>
                        ) : null}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL 1: ADD TO WATCHLIST ── */}
      <BottomSheet
        open={isAddToWatchlistOpen}
        onClose={() => setIsAddToWatchlistOpen(false)}
        title={`Add ${cleanSym} to Watchlist`}
        subtitle="Track target buy levels and notes"
        footer={
          <div className="flex items-center justify-end gap-3">
            <button type="button" onClick={() => setIsAddToWatchlistOpen(false)} className={secondaryButtonClass}>
              Cancel
            </button>
            <button type="submit" form="add-watchlist-form" className={primaryButtonClass}>
              Save to Watchlist
            </button>
          </div>
        }
      >
        <form id="add-watchlist-form" onSubmit={handleConfirmAddToWatchlist} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Choose Watchlist
            </span>
            <select
              value={selectedWatchlistId || (watchlists[0]?.id ?? '')}
              onChange={(e) => setSelectedWatchlistId(Number(e.target.value))}
              className={INPUT_CLASS}
            >
              {watchlists.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.items?.length || 0} items)
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Target Price (₹) (Optional)
            </span>
            <input
              type="number"
              step="any"
              placeholder="e.g. 3200"
              value={targetPriceInput}
              onChange={(e) => setTargetPriceInput(e.target.value)}
              className={[INPUT_CLASS, 'font-mono'].join(' ')}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tracking Notes (Optional)
            </span>
            <input
              type="text"
              placeholder="e.g. Buy on breakout above 50-DMA"
              value={watchlistNotesInput}
              onChange={(e) => setWatchlistNotesInput(e.target.value)}
              className={INPUT_CLASS}
            />
          </label>
        </form>
      </BottomSheet>

      {/* ── MODAL 2: NEW WATCHLIST ── */}
      <BottomSheet
        open={isNewWatchlistOpen}
        onClose={() => setIsNewWatchlistOpen(false)}
        title="New Watchlist"
        subtitle="Organize stocks and ETFs by strategy"
        footer={
          <div className="flex items-center justify-end gap-3">
            <button type="button" onClick={() => setIsNewWatchlistOpen(false)} className={secondaryButtonClass}>
              Cancel
            </button>
            <button type="submit" form="new-watchlist-form" className={primaryButtonClass}>
              Create List
            </button>
          </div>
        }
      >
        <form id="new-watchlist-form" onSubmit={handleCreateWatchlist} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Watchlist Name *
            </span>
            <input
              type="text"
              required
              placeholder="e.g. High Growth Tech, Dividend Yielders..."
              value={newWatchlistName}
              onChange={(e) => setNewWatchlistName(e.target.value)}
              className={INPUT_CLASS}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Description (Optional)
            </span>
            <input
              type="text"
              placeholder="Brief note on list strategy"
              value={newWatchlistDesc}
              onChange={(e) => setNewWatchlistDesc(e.target.value)}
              className={INPUT_CLASS}
            />
          </label>
        </form>
      </BottomSheet>

      {/* ── MODAL 3: WRITE / EDIT RESEARCH THESIS ── */}
      <BottomSheet
        open={isNoteModalOpen}
        onClose={() => setIsNoteModalOpen(false)}
        title={editingNote ? 'Edit Research Thesis' : `Write Thesis for ${cleanSym || 'Asset'}`}
        subtitle="Capture conviction, target price, and holding horizon"
        footer={
          <div className="flex items-center justify-end gap-3">
            <button type="button" onClick={() => setIsNoteModalOpen(false)} className={secondaryButtonClass}>
              Cancel
            </button>
            <button type="submit" form="research-note-form" className={primaryButtonClass}>
              {editingNote ? 'Update Thesis' : 'Save Thesis'}
            </button>
          </div>
        }
      >
        <form id="research-note-form" onSubmit={handleSubmitNote} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Thesis Sentiment *
              </span>
              <select
                value={noteForm.rating}
                onChange={(e) =>
                  setNoteForm({ ...noteForm, rating: e.target.value as SavedResearchNotePayload['rating'] })
                }
                className={[INPUT_CLASS, 'font-semibold'].join(' ')}
              >
                <option value="BULLISH">Bullish (Buy / Accumulate)</option>
                <option value="NEUTRAL">Neutral (Hold / Watch)</option>
                <option value="BEARISH">Bearish (Sell / Avoid)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Target Price (₹) (Optional)
              </span>
              <input
                type="number"
                step="any"
                placeholder="e.g. 3500"
                value={noteForm.target_price || ''}
                onChange={(e) => setNoteForm({ ...noteForm, target_price: e.target.value })}
                className={[INPUT_CLASS, 'font-mono'].join(' ')}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Thesis Title / Headline *
            </span>
            <input
              type="text"
              required
              placeholder="e.g. Expanding operating margins and rapid cloud deal momentum"
              value={noteForm.title}
              onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
              className={[INPUT_CLASS, 'font-semibold'].join(' ')}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Investment Thesis &amp; Key Drivers *
            </span>
            <textarea
              required
              rows={4}
              placeholder="Detail the rationale, growth catalysts, risk factors, moat, and exit conditions..."
              value={noteForm.thesis}
              onChange={(e) => setNoteForm({ ...noteForm, thesis: e.target.value })}
              className={INPUT_CLASS}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Investment Horizon
            </span>
            <input
              type="text"
              placeholder="e.g. 6-12 Months, 3-5 Years, Short Term Swing"
              value={noteForm.horizon || ''}
              onChange={(e) => setNoteForm({ ...noteForm, horizon: e.target.value })}
              className={INPUT_CLASS}
            />
          </label>
        </form>
      </BottomSheet>
    </div>
  )
}
