import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Bookmark,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit3,
  ExternalLink,
  FileText,
  Flame,
  Globe,
  Info,
  Layers,
  Newspaper,
  Percent,
  PieChart,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingDown,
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
  generateAIResearchReport,
  getCompanyResearchBundle,
  getMarketNewsFeed,
  getResearchHomeData,
  updateSavedResearchNote,
  type AIResearchReport,
  type SavedResearchNote,
  type SavedResearchNotePayload,
} from '../lib/api'
import { formatCrores, formatINR, formatNativeMoney, formatSignedPct } from '../lib/format'
import {
  useAIResearchReportsQuery,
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
import AIResearchReportView from './research/AIResearchReportView'
import IPOWatch from './research/IPOWatch'
import BottomSheet from './ui/BottomSheet'
import {
  TradingViewChart,
  getCleanStockSymbol,
  getGoogleFinanceUrl,
  getTickertapeUrl,
  getTradingViewUrl,
} from './ui/TradingViewChart'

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
  { symbol: 'ZOMATO.NS', display: 'ZOMATO', name: 'Zomato' },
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
  const [isGeneratingAIResearch, setIsGeneratingAIResearch] = useState(false)
  const [aiResearchError, setAIResearchError] = useState<string | null>(null)
  const [selectedAIReportId, setSelectedAIReportId] = useState<number | null>(null)

  const [marketMoversTab, setMarketMoversTab] = useState<'gainers' | 'losers' | 'active'>('gainers')
  const [newsFilter, setNewsFilter] = useState<string>('ALL')
  const [assetTab, setAssetTab] = useState<
    'overview' | 'fundamentals' | 'technicals' | 'valuation' | 'risk' | 'ai_research'
  >('overview')
  const [statementPeriod, setStatementPeriod] = useState<'annual' | 'quarterly'>('annual')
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
  const fundamentals = researchBundle?.fundamentals
  const technicals = researchBundle?.technicals
  const valuation = researchBundle?.valuation
  const risk = researchBundle?.risk
  const { data: watchlists = [], isLoading: isWatchlistsLoading } = useResearchWatchlistsQuery()
  const { data: savedNotes = [] } = useSavedResearchNotesQuery()
  const { data: aiReports = [], isLoading: isAIReportsLoading } = useAIResearchReportsQuery(
    selectedSymbol || '',
    Boolean(selectedSymbol) && globalView === 'discover' && assetTab === 'ai_research',
  )
  const selectedAIReport = aiReports.find((report) => report.id === selectedAIReportId) || aiReports[0] || null

  useEffect(() => {
    setSelectedAIReportId(null)
    setAIResearchError(null)
  }, [selectedSymbol])

  const showNotice = (message: string, tone: 'emerald' | 'rose' | 'amber' = 'emerald') => {
    setBannerTone(tone)
    setStatusMessage(message)
  }

  const generateAIResearch = async (refresh = false) => {
    if (!selectedSymbol) return
    setIsGeneratingAIResearch(true)
    setAIResearchError(null)
    try {
      const report = await generateAIResearchReport(selectedSymbol, refresh)
      setSelectedAIReportId(report.id)
      queryClient.setQueryData<AIResearchReport[]>(queryKeys.aiResearchReports(selectedSymbol), (existing = []) => [
        report,
        ...existing.filter((item) => item.id !== report.id),
      ])
    } catch (error) {
      setAIResearchError(error instanceof Error ? error.message : 'Could not generate the research report.')
    } finally {
      setIsGeneratingAIResearch(false)
    }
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

  const handleSelectSymbol = (sym: string, targetSubTab?: typeof assetTab) => {
    setSelectedSymbol(sym)
    setSearchQuery('')
    setIsSearchDropdownOpen(false)
    setGlobalView('discover')
    setAssetTab(targetSubTab ?? 'overview')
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
  const isPositive = (overview?.change || 0) >= 0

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

  const filteredNews = useMemo(() => {
    const items = marketNews?.items ?? []
    if (newsFilter === 'ALL') return items
    return items.filter((n) => n.category.toUpperCase() === newsFilter.toUpperCase())
  }, [marketNews?.items, newsFilter])

  const newsById = useMemo(
    () => new Map((marketNews?.items ?? []).map((n) => [n.id, n])),
    [marketNews?.items],
  )
  const marketExplainer = marketNews?.explainer ?? null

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

          {/* ── A: MARKET DISCOVERY HOME VIEW ── */}
          {selectedSymbol === null ? (
            <div className="space-y-6 lg:space-y-8">
              {homeError ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300"
                >
                  Could not refresh market data.{' '}
                  {homeData
                    ? `Showing the last available session (${homeData.last_updated}).`
                    : 'No market snapshot is available yet.'}
                </div>
              ) : null}

              {/* 1. Benchmark Market Indices */}
              <div className={CARD_CONTAINER}>
                <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
                      <Globe className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                        Benchmark Market Indices
                      </h2>
                      <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                        Yahoo Finance quotes may be delayed · Market date: {homeData?.last_updated || 'Unavailable'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshMarketData()}
                    disabled={isRefreshingMarketData}
                    className={[
                      'inline-flex items-center gap-1.5 self-start rounded-xl px-3 py-1.5 text-xs font-semibold shadow-sm transition-all sm:self-auto',
                      secondaryButtonClass,
                    ].join(' ')}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingMarketData ? 'animate-spin' : ''}`} />
                    <span>{isRefreshingMarketData ? 'Refreshing...' : 'Refresh Data'}</span>
                  </button>
                </div>

                {isHomeLoading && !homeData ? (
                  <div className="py-12 text-center">
                    <Icon name="refresh" className="mx-auto h-6 w-6 animate-spin text-teal-500" />
                    <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                      Loading market snapshot…
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-6">
                    {homeData?.indices.map((idx) => {
                      const isIdxPos = (idx.change ?? 0) >= 0
                      return (
                        <div
                          key={idx.name}
                          onClick={() => {
                            if (idx.matching_etf) handleSelectSymbol(idx.matching_etf)
                          }}
                          className={[
                            INNER_TILE,
                            idx.matching_etf
                              ? 'group cursor-pointer hover:border-teal-500/40 hover:shadow-sm'
                              : '',
                          ].join(' ')}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                              {idx.name}
                            </span>
                            <span className={LABEL}>{idx.status}</span>
                          </div>
                          <div className="mt-2 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white sm:text-lg">
                            {idx.price !== null ? formatNativeMoney(idx.price, idx.currency) : '—'}
                          </div>
                          {idx.change !== null && idx.change_pct !== null ? (
                            <div
                              className={[
                                'mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
                                isIdxPos
                                  ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                                  : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
                              ].join(' ')}
                            >
                              {isIdxPos ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                              <span>{formatSignedPct(idx.change_pct)}</span>
                            </div>
                          ) : (
                            <div className="mt-1.5 text-[11px] text-slate-400">Change unavailable</div>
                          )}
                          {idx.matching_etf ? (
                            <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px] font-semibold text-teal-600 group-hover:underline dark:border-slate-700/60 dark:text-teal-400">
                              <span>Analyze ETF</span>
                              <span className="font-mono">{idx.matching_etf.replace('.NS', '')} →</span>
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* 2. Market Pulse & Latest Financial News */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]">
                {/* Left: Market Pulse */}
                <div className={`${CARD_CONTAINER} flex flex-col justify-between`}>
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 place-items-center rounded-2xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
                          <Sparkles className="h-5 w-5" />
                        </span>
                        <div>
                          <h2 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                            Market Pulse
                          </h2>
                          <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                            Rule-based session summary
                          </p>
                        </div>
                      </div>
                      <span
                        className={[
                          'rounded-full border px-2.5 py-0.5 text-[10px] font-bold',
                          homeData?.ai_pulse.sentiment === 'BULLISH'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : homeData?.ai_pulse.sentiment === 'BEARISH'
                              ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                              : 'border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-400',
                        ].join(' ')}
                      >
                        {homeData?.ai_pulse.sentiment || 'UNAVAILABLE'}
                      </span>
                    </div>

                    <h3 className="mt-5 text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                      {homeData?.ai_pulse.headline}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {homeData?.ai_pulse.summary}
                    </p>

                    <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <div className={`${LABEL} mb-2.5`}>Index Moves</div>
                      <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                        {homeData?.ai_pulse.key_drivers.map((driver, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                            <span className="leading-relaxed">{driver}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-6 rounded-2xl border border-teal-100 bg-teal-50/70 p-4 dark:border-teal-500/20 dark:bg-teal-500/10">
                    <div className="flex items-start gap-2.5 text-xs">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                      <span className="text-teal-800/90 dark:text-teal-200/90">
                        Based on the latest available index quotes; market data may be delayed.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: Latest Financial News */}
                <div className={CARD_CONTAINER}>
                  <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
                        <Newspaper className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                          Latest Financial News
                        </h2>
                        <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                          Market headlines and sector catalysts
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {['ALL', 'MARKETS', 'EARNINGS', 'BANKING', 'AUTO', 'COMMODITIES'].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setNewsFilter(cat)}
                          className={[
                            'rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all',
                            newsFilter === cat
                              ? 'bg-teal-500 text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                          ].join(' ')}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {marketExplainer ? (
                    <div
                      className={[
                        'mt-5 rounded-2xl border p-4',
                        marketExplainer.direction === 'UP'
                          ? 'border-emerald-500/25 bg-emerald-500/5'
                          : marketExplainer.direction === 'DOWN'
                            ? 'border-rose-500/25 bg-rose-500/5'
                            : 'border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40',
                      ].join(' ')}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                          {marketExplainer.direction === 'UP' ? (
                            <TrendingUp className="h-4 w-4 text-emerald-500" />
                          ) : marketExplainer.direction === 'DOWN' ? (
                            <TrendingDown className="h-4 w-4 text-rose-500" />
                          ) : (
                            <Activity className="h-4 w-4 text-slate-400" />
                          )}
                          <span>{marketExplainer.headline}</span>
                        </h3>
                        <span className="shrink-0 rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-900/70">
                          {marketExplainer.generated_by === 'AI' ? 'AI summary' : 'From headlines'}
                        </span>
                      </div>

                      {marketExplainer.index_moves.length > 0 ? (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {marketExplainer.index_moves.map((move) => (
                            <span
                              key={move}
                              className={[
                                'rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold',
                                move.includes('-')
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                              ].join(' ')}
                            >
                              {move}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {marketExplainer.summary}
                      </p>

                      {marketExplainer.reasons.length > 0 ? (
                        <ul className="mt-2.5 space-y-1.5">
                          {marketExplainer.reasons.map((reason, idx) => {
                            const source = newsById.get(reason.source_ids[0])
                            return (
                              <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                <span
                                  className={[
                                    'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                                    marketExplainer.direction === 'DOWN' ? 'bg-rose-500' : 'bg-emerald-500',
                                  ].join(' ')}
                                />
                                <span>
                                  {reason.text}
                                  {source ? (
                                    <a
                                      href={source.url ?? undefined}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="ml-1.5 text-[11px] font-semibold text-teal-600 hover:underline dark:text-teal-400"
                                    >
                                      {source.source} ↗
                                    </a>
                                  ) : null}
                                </span>
                              </li>
                            )
                          })}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800/60">
                    {isMarketNewsLoading ? (
                      <div className="py-10 text-center text-xs text-slate-400">Loading today&apos;s market news…</div>
                    ) : filteredNews.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-400">
                        {newsFilter === 'ALL'
                          ? 'No market headlines could be loaded right now. Try refreshing in a few minutes.'
                          : `No ${newsFilter.toLowerCase()} headlines today.`}
                      </div>
                    ) : (
                      filteredNews.map((news) => (
                        <div key={news.id} className="py-3.5 first:pt-0 last:pb-0">
                          <div className="flex items-start justify-between gap-3">
                            <h4 className="text-xs font-semibold leading-snug text-slate-900 dark:text-white sm:text-sm">
                              {news.url ? (
                                <a
                                  href={news.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="transition-colors hover:text-teal-600 dark:hover:text-teal-400"
                                >
                                  {news.title}
                                </a>
                              ) : (
                                news.title
                              )}
                            </h4>
                            <span
                              className={[
                                'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                                news.sentiment === 'BULLISH'
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : news.sentiment === 'BEARISH'
                                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                              ].join(' ')}
                            >
                              {news.sentiment}
                            </span>
                          </div>

                          {news.summary ? (
                            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                              {news.summary}
                            </p>
                          ) : null}

                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span className="font-semibold text-slate-500 dark:text-slate-300">{news.source}</span>
                            <span>· {news.published_at}</span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              {news.category}
                            </span>

                            {news.related_symbols && news.related_symbols.length > 0 ? (
                              <div className="ml-auto flex items-center gap-1.5">
                                <span className="text-slate-400">Assets:</span>
                                {news.related_symbols.map((sym) => (
                                  <button
                                    key={sym}
                                    type="button"
                                    onClick={() => handleSelectSymbol(sym)}
                                    className="rounded-md bg-teal-500/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-teal-600 hover:bg-teal-500/20 dark:text-teal-400"
                                  >
                                    {sym.replace('.NS', '')}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Market Movers */}
              <div className={CARD_CONTAINER}>
                <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                      <Flame className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                        Market Movers
                      </h2>
                      <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                        Top gainers, losers, and volume leaders in the tracked universe
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMarketMoversTab('gainers')}
                      className={[
                        'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all',
                        marketMoversTab === 'gainers'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                      ].join(' ')}
                    >
                      <TrendingUp className="h-3.5 w-3.5" />
                      <span>Top Gainers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarketMoversTab('losers')}
                      className={[
                        'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all',
                        marketMoversTab === 'losers'
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                      ].join(' ')}
                    >
                      <TrendingDown className="h-3.5 w-3.5" />
                      <span>Top Losers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarketMoversTab('active')}
                      className={[
                        'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all',
                        marketMoversTab === 'active'
                          ? 'bg-teal-500 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                      ].join(' ')}
                    >
                      <Activity className="h-3.5 w-3.5" />
                      <span>Most Active</span>
                    </button>
                  </div>
                </div>

                {(() => {
                  const movers =
                    marketMoversTab === 'gainers'
                      ? homeData?.top_gainers
                      : marketMoversTab === 'losers'
                        ? homeData?.top_losers
                        : homeData?.most_active

                  return (
                    <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                          <tr>
                            <th className="px-4 py-3.5">Stock / Asset</th>
                            <th className="px-4 py-3.5">Sector</th>
                            <th className="px-4 py-3.5 text-right font-mono">Price (₹)</th>
                            <th className="px-4 py-3.5 text-right font-mono">Day Change</th>
                            <th className="px-4 py-3.5 text-right font-mono">Volume</th>
                            <th className="px-4 py-3.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                          {movers?.map((item) => {
                            const isMoverPos = (item.change || 0) >= 0
                            return (
                              <tr
                                key={item.symbol}
                                onClick={() => handleSelectSymbol(item.symbol)}
                                className="cursor-pointer transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                              >
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-white">{item.name}</span>
                                    <span className="rounded-md bg-teal-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-teal-600 dark:text-teal-400">
                                      {item.display_symbol}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-slate-500 dark:text-slate-400">{item.sector || '—'}</td>
                                <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                                  {item.price ? formatINR(item.price) : '—'}
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono font-semibold">
                                  <span className={isMoverPos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                                    {isMoverPos ? '+' : ''}
                                    {item.change ? item.change.toFixed(2) : ''} ({formatSignedPct(item.change_pct || 0)})
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-slate-500">
                                  {item.volume_display || '—'}
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleSelectSymbol(item.symbol)
                                    }}
                                    className="rounded-xl bg-teal-500/10 px-3 py-1.5 text-[11px] font-semibold text-teal-700 transition-colors hover:bg-teal-500/20 dark:text-teal-300"
                                  >
                                    Analyze →
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )
                })()}
              </div>

              {/* 4. From Your Watchlist */}
              {activeWatchlist && activeWatchlist.items && activeWatchlist.items.length > 0 ? (
                <div className={CARD_CONTAINER}>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        <Bookmark className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
                          From Your Watchlist ({activeWatchlist.name})
                        </h2>
                        <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                          Quick jump to tracked equities and target prices
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGlobalView('watchlist')}
                      className={['rounded-xl px-3 py-1.5 text-xs', secondaryButtonClass].join(' ')}
                    >
                      Manage Watchlists →
                    </button>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
                    {activeWatchlist.items.slice(0, 8).map((it) => {
                      const itClean = getCleanStockSymbol(it.symbol)
                      const itPos = (it.change || 0) >= 0
                      return (
                        <div
                          key={it.id}
                          onClick={() => handleSelectSymbol(it.symbol)}
                          className={`${INNER_TILE} cursor-pointer hover:border-teal-500/40 hover:shadow-sm`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">{itClean}</span>
                            <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                              {it.asset_type}
                            </span>
                          </div>
                          <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{it.name}</div>
                          <div className="mt-3 flex items-center justify-between font-mono">
                            <span className="text-base font-bold text-slate-900 dark:text-white">
                              {it.current_price ? formatINR(it.current_price) : '—'}
                            </span>
                            {it.change_percent !== null && it.change_percent !== undefined ? (
                              <span
                                className={[
                                  'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                  itPos
                                    ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                                    : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
                                ].join(' ')}
                              >
                                {formatSignedPct(it.change_percent)}
                              </span>
                            ) : null}
                          </div>
                          {it.target_price ? (
                            <div className="mt-3 flex justify-between border-t border-slate-200/70 pt-2 text-[11px] text-slate-400 dark:border-slate-700/60">
                              <span>Target</span>
                              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                                {formatINR(Number(it.target_price))}
                              </span>
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            /* ── B: INDIVIDUAL ASSET ANALYSIS ── */
            <div className="space-y-6">
              {/* Top Asset Action Bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:flex-row sm:items-center sm:justify-between lg:px-6 lg:py-3.5">
                <button
                  type="button"
                  onClick={() => setSelectedSymbol(null)}
                  className={['inline-flex items-center gap-1.5 self-start rounded-xl px-3 py-1.5 text-xs', secondaryButtonClass].join(' ')}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Discovery</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshResearchQuote()}
                    disabled={isRefreshingResearch}
                    className={['inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs', secondaryButtonClass].join(' ')}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingResearch ? 'animate-spin' : ''}`} />
                    <span>{isRefreshingResearch ? 'Refreshing...' : 'Refresh Quote'}</span>
                  </button>

                  {isAlreadyInActiveWatchlist ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex cursor-default items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3.5 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>In Watchlist</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsAddToWatchlistOpen(true)}
                      className={['inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs', primaryButtonClass].join(' ')}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      <span>Add to Watchlist</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenCreateNote()}
                    className={['inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs', secondaryButtonClass].join(' ')}
                  >
                    <Edit3 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Write Thesis</span>
                  </button>
                </div>
              </div>

              {isResearchLoading && !overview ? (
                <div className={CARD_CONTAINER}>
                  <div className="py-16 text-center">
                    <Icon name="refresh" className="mx-auto h-6 w-6 animate-spin text-teal-500" />
                    <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                      Loading {cleanSym} research bundle…
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Fetching quote, fundamentals, technicals, and valuation
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Hero Asset Header */}
                  <div className={CARD_CONTAINER}>
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-start gap-4">
                        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-500/15 font-mono text-sm font-bold uppercase text-teal-600 dark:text-teal-400">
                          {cleanSym.slice(0, 3)}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white sm:text-2xl">
                              {overview?.name || cleanSym}
                            </h2>
                            <span className="rounded-full border border-teal-500/25 bg-teal-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-teal-700 dark:text-teal-300">
                              {cleanSym}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {overview?.exchange || 'NSE'}
                            </span>
                            <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                              {overview?.asset_type || 'STOCK'}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            {overview?.sector ? <span>{overview.sector}</span> : null}
                            {overview?.industry ? <span>· {overview.industry}</span> : null}
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Clock className="h-3 w-3 text-teal-500" />
                              Updated {overview?.last_updated || 'Waiting for quote'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-100 bg-slate-50/80 px-5 py-3.5 dark:border-slate-800/60 dark:bg-slate-800/40 sm:text-right">
                        <div className={LABEL}>Last Traded Price</div>
                        <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white sm:text-3xl">
                          {overview?.current_price ? formatINR(overview.current_price) : '—'}
                        </div>
                        {overview?.change !== null && overview?.change !== undefined ? (
                          <div
                            className={[
                              'mt-1 inline-flex items-center gap-1 font-mono text-xs font-semibold',
                              isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
                            ].join(' ')}
                          >
                            {isPositive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                            <span>
                              {isPositive ? '+' : ''}
                              {overview.change} ({formatSignedPct(overview.change_percent || 0)})
                            </span>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {/* External Tools */}
                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                      <span className={LABEL}>External Tools</span>
                      <a
                        href={getTickertapeUrl(cleanSym)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        <span>Tickertape</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={getTradingViewUrl(`NSE:${cleanSym}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        <span>TradingView</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={getGoogleFinanceUrl(cleanSym, 'IN')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        <span>Google Finance</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {overview?.website ? (
                        <a
                          href={overview.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto inline-flex items-center gap-1 rounded-xl bg-teal-500/10 px-3 py-1 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-500/20 dark:text-teal-300"
                        >
                          <span>Official Website</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {/* Analysis Sub-Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 w-fit">
                    {(
                      [
                        { key: 'overview', label: 'Overview', icon: TrendingUp },
                        { key: 'fundamentals', label: 'Fundamentals', icon: PieChart },
                        { key: 'technicals', label: 'Technicals', icon: Activity },
                        { key: 'valuation', label: 'Valuation', icon: DollarSign },
                        { key: 'risk', label: 'Risk', icon: ShieldAlert },
                        { key: 'ai_research', label: 'AI Research', icon: Sparkles },
                      ] as const
                    ).map(({ key, label, icon: SubIcon }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setAssetTab(key)}
                        className={[
                          'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all',
                          assetTab === key
                            ? 'bg-teal-500 text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white',
                        ].join(' ')}
                      >
                        <SubIcon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {/* ── SUB-TAB 1: OVERVIEW ── */}
                  {assetTab === 'overview' && (
                    <div className="space-y-6">
                      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-5">
                        <TradingViewChart
                          symbol={overview?.symbol || selectedSymbol}
                          currentPrice={overview?.current_price}
                          height={420}
                          showToolbar={true}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
                        {[
                          { label: 'Day High', value: overview?.day_high ? formatINR(overview.day_high) : '—' },
                          { label: 'Day Low', value: overview?.day_low ? formatINR(overview.day_low) : '—' },
                          {
                            label: '52-Week High',
                            value: overview?.fifty_two_week_high ? formatINR(overview.fifty_two_week_high) : '—',
                          },
                          {
                            label: '52-Week Low',
                            value: overview?.fifty_two_week_low ? formatINR(overview.fifty_two_week_low) : '—',
                          },
                          { label: 'Market Cap', value: formatCrores(fundamentals?.market_cap_cr) },
                          {
                            label: '30D Avg Volume',
                            value: overview?.avg_volume ? overview.avg_volume.toLocaleString('en-IN') : '—',
                          },
                        ].map((stat) => (
                          <div key={stat.label} className={INNER_TILE}>
                            <div className={LABEL}>{stat.label}</div>
                            <div className="mt-1.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
                              {stat.value}
                            </div>
                          </div>
                        ))}
                      </div>

                      {overview?.description ? (
                        <div className={CARD_CONTAINER}>
                          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                            <Building2 className="h-4 w-4 text-teal-500" />
                            <span>About {overview.name}</span>
                          </h3>
                          <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {overview.description}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* ── SUB-TAB 2: FUNDAMENTALS ── */}
                  {assetTab === 'fundamentals' && (
                    <div className="space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
                        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                          <Info className="h-4 w-4 shrink-0 text-teal-500" />
                          <span>
                            Source:{' '}
                            <strong className="text-slate-900 dark:text-white">
                              {fundamentals?.source || 'Exchange Disclosures'}
                            </strong>{' '}
                            · Period:{' '}
                            <strong className="text-slate-900 dark:text-white">
                              {fundamentals?.reporting_period || 'Latest Disclosed Period'}
                            </strong>
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Last Validated: {fundamentals?.last_updated || 'Recent'}
                        </div>
                      </div>

                      {fundamentals?.data_quality_notes && fundamentals.data_quality_notes.length > 0 ? (
                        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 text-xs text-amber-700 dark:text-amber-300">
                          <div className="mb-1 flex items-center gap-1.5 font-semibold">
                            <AlertCircle className="h-4 w-4" />
                            <span>Data Quality Validation Notes</span>
                          </div>
                          <ul className="list-inside list-disc space-y-0.5 text-[11px]">
                            {fundamentals.data_quality_notes.map((note, idx) => (
                              <li key={idx}>{note}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
                        <div className={CARD_CONTAINER}>
                          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                            <DollarSign className="h-4 w-4" />
                            <span>Valuation</span>
                          </div>
                          <div className="space-y-3 text-xs">
                            {[
                              ['Trailing P/E', fundamentals?.pe_trailing ? `${fundamentals.pe_trailing}x` : 'N/A'],
                              ['Forward P/E', fundamentals?.pe_forward ? `${fundamentals.pe_forward}x` : 'N/A'],
                              ['Price to Book (P/B)', fundamentals?.price_to_book ? `${fundamentals.price_to_book}x` : 'N/A'],
                              ['EV / EBITDA', fundamentals?.ev_to_ebitda ? `${fundamentals.ev_to_ebitda}x` : 'N/A'],
                              ['PEG Ratio', fundamentals?.peg_ratio ? `${fundamentals.peg_ratio}x` : 'N/A'],
                            ].map(([k, v]) => (
                              <div key={k} className="flex items-center justify-between border-b border-slate-100 py-1.5 last:border-0 dark:border-slate-800">
                                <span className="text-slate-500">{k}</span>
                                <span className="font-mono font-bold text-slate-900 dark:text-white">{v}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className={CARD_CONTAINER}>
                          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            <TrendingUp className="h-4 w-4" />
                            <span>Profitability</span>
                          </div>
                          <div className="space-y-3 text-xs">
                            {[
                              ['Return on Equity (ROE)', fundamentals?.roe != null ? `${fundamentals.roe}%` : 'N/A', 'text-emerald-600 dark:text-emerald-400'],
                              ['ROCE (Capital Employed)', fundamentals?.roce != null ? `${fundamentals.roce}%` : 'N/A', 'text-teal-600 dark:text-teal-400'],
                              ['Operating Margin', fundamentals?.operating_margin != null ? `${fundamentals.operating_margin}%` : 'N/A', 'text-slate-900 dark:text-white'],
                              ['Net Profit Margin', fundamentals?.profit_margin != null ? `${fundamentals.profit_margin}%` : 'N/A', 'text-slate-900 dark:text-white'],
                              ['Revenue Growth (YoY)', fundamentals?.revenue_growth_yoy != null ? `${fundamentals.revenue_growth_yoy}%` : 'N/A', 'text-slate-900 dark:text-white'],
                            ].map(([k, v, tone]) => (
                              <div key={k} className="flex items-center justify-between border-b border-slate-100 py-1.5 last:border-0 dark:border-slate-800">
                                <span className="text-slate-500">{k}</span>
                                <span className={`font-mono font-bold ${tone}`}>{v}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className={CARD_CONTAINER}>
                          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                            <ShieldAlert className="h-4 w-4" />
                            <span>Financial Health</span>
                          </div>
                          <div className="space-y-3 text-xs">
                            {[
                              ['Total Debt', formatCrores(fundamentals?.total_debt_cr)],
                              ['Total Cash & Equiv.', formatCrores(fundamentals?.total_cash_cr)],
                              [
                                'Debt-to-Equity',
                                fundamentals?.debt_to_equity_ratio
                                  ? `${fundamentals.debt_to_equity_ratio}x`
                                  : fundamentals?.debt_to_equity
                                    ? `${fundamentals.debt_to_equity}%`
                                    : 'N/A',
                              ],
                              ['Current Ratio', fundamentals?.current_ratio ? `${fundamentals.current_ratio}x` : 'N/A'],
                              ['Interest Coverage', fundamentals?.interest_coverage ? `${fundamentals.interest_coverage}x` : 'N/A'],
                            ].map(([k, v]) => (
                              <div key={k} className="flex items-center justify-between border-b border-slate-100 py-1.5 last:border-0 dark:border-slate-800">
                                <span className="text-slate-500">{k}</span>
                                <span className="font-mono font-bold text-slate-900 dark:text-white">{v}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className={CARD_CONTAINER}>
                          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                            <Percent className="h-4 w-4" />
                            <span>Dividends & Earnings</span>
                          </div>
                          <div className="space-y-3 text-xs">
                            {[
                              ['Dividend Yield', fundamentals?.dividend_yield != null ? `${fundamentals.dividend_yield}%` : 'N/A'],
                              ['Dividend Per Share', fundamentals?.dividend_rate ? `₹${fundamentals.dividend_rate}` : 'N/A'],
                              ['Trailing EPS', fundamentals?.eps_trailing ? `₹${fundamentals.eps_trailing}` : 'N/A'],
                              ['Forward EPS', fundamentals?.eps_forward ? `₹${fundamentals.eps_forward}` : 'N/A'],
                              ['Book Value / Share', fundamentals?.book_value ? `₹${fundamentals.book_value}` : 'N/A'],
                            ].map(([k, v]) => (
                              <div key={k} className="flex items-center justify-between border-b border-slate-100 py-1.5 last:border-0 dark:border-slate-800">
                                <span className="text-slate-500">{k}</span>
                                <span className="font-mono font-bold text-slate-900 dark:text-white">{v}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Financial Statements */}
                      <div className={CARD_CONTAINER}>
                        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-3">
                            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                              <Layers className="h-5 w-5" />
                            </span>
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                                Audited Financial Statements (in ₹ Crores)
                              </h3>
                              <p className="text-xs text-slate-400">
                                Historical trends consolidated from official annual reports and quarterly filings
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs dark:border-slate-800 dark:bg-slate-800">
                            <button
                              type="button"
                              onClick={() => setStatementPeriod('annual')}
                              className={[
                                'rounded-lg px-3 py-1.5 font-semibold transition-all',
                                statementPeriod === 'annual'
                                  ? 'bg-teal-500 text-white shadow-sm'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                              ].join(' ')}
                            >
                              Annual Filings
                            </button>
                            <button
                              type="button"
                              onClick={() => setStatementPeriod('quarterly')}
                              className={[
                                'rounded-lg px-3 py-1.5 font-semibold transition-all',
                                statementPeriod === 'quarterly'
                                  ? 'bg-teal-500 text-white shadow-sm'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                              ].join(' ')}
                            >
                              Quarterly Reports
                            </button>
                          </div>
                        </div>

                        {(() => {
                          const rows =
                            statementPeriod === 'annual'
                              ? fundamentals?.annual_statements
                              : fundamentals?.quarterly_statements
                          if (!rows || rows.length === 0 || !rows[0] || !rows[0].period) {
                            return (
                              <div className="py-10 text-center text-xs text-slate-400">
                                Historical multi-period statements are not yet published for this symbol.
                              </div>
                            )
                          }
                          return (
                            <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                              <table className="w-full text-left text-xs">
                                <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                                  <tr>
                                    <th className="px-4 py-3.5">Financial Period</th>
                                    <th className="px-4 py-3.5 text-right font-mono">Revenue</th>
                                    <th className="px-4 py-3.5 text-right font-mono">Operating Profit</th>
                                    <th className="px-4 py-3.5 text-right font-mono">Net Income</th>
                                    <th className="px-4 py-3.5 text-right font-mono">EPS</th>
                                    <th className="px-4 py-3.5 text-right font-mono">Free Cash Flow</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                  {rows.map((row) => (
                                    <tr key={row.period} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                      <td className="px-4 py-3.5 font-semibold text-slate-800 dark:text-slate-200">
                                        {row.period}
                                      </td>
                                      <td className="px-4 py-3.5 text-right font-mono text-slate-900 dark:text-white">
                                        {formatCrores(row.revenue)}
                                      </td>
                                      <td className="px-4 py-3.5 text-right font-mono text-slate-900 dark:text-white">
                                        {formatCrores(row.operating_income)}
                                      </td>
                                      <td className="px-4 py-3.5 text-right font-mono text-slate-900 dark:text-white">
                                        {formatCrores(row.net_income)}
                                      </td>
                                      <td className="px-4 py-3.5 text-right font-mono text-slate-900 dark:text-white">
                                        {row.eps ? `₹${row.eps}` : '—'}
                                      </td>
                                      <td className="px-4 py-3.5 text-right font-mono text-slate-900 dark:text-white">
                                        {formatCrores(row.free_cashflow)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )
                        })()}
                      </div>

                      {/* Peer Comparison */}
                      {fundamentals?.peers && fundamentals.peers.length > 0 ? (
                        <div className={CARD_CONTAINER}>
                          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                            <Building2 className="h-4 w-4 text-teal-500" />
                            <span>Sector Peer Comparison</span>
                          </h3>
                          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                            <table className="w-full text-left text-xs">
                              <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                                <tr>
                                  <th className="px-4 py-3.5">Company / Peer</th>
                                  <th className="px-4 py-3.5 text-right font-mono">Trailing P/E</th>
                                  <th className="px-4 py-3.5 text-right font-mono">Price to Book</th>
                                  <th className="px-4 py-3.5 text-right font-mono">ROE</th>
                                  <th className="px-4 py-3.5 text-right font-mono">Market Cap</th>
                                  <th className="px-4 py-3.5 text-right">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                {fundamentals.peers.map((peer) => (
                                  <tr key={peer.symbol} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                    <td className="px-4 py-3.5">
                                      <div className="font-semibold text-slate-900 dark:text-white">{peer.name}</div>
                                      <div className="font-mono text-[11px] text-teal-600 dark:text-teal-400">{peer.symbol}</div>
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono font-medium text-slate-900 dark:text-white">
                                      {peer.pe_trailing ? `${peer.pe_trailing}x` : '—'}
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono font-medium text-slate-900 dark:text-white">
                                      {peer.price_to_book ? `${peer.price_to_book}x` : '—'}
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                      {peer.roe ? `${peer.roe}%` : '—'}
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono font-medium text-slate-900 dark:text-white">
                                      {formatCrores(peer.market_cap_cr)}
                                    </td>
                                    <td className="px-4 py-3.5 text-right">
                                      <button
                                        type="button"
                                        onClick={() => handleSelectSymbol(peer.symbol, 'fundamentals')}
                                        className="rounded-xl bg-teal-500/10 px-3 py-1.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-500/20 dark:text-teal-300"
                                      >
                                        Analyze Peer
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* ── SUB-TAB 3: TECHNICALS ── */}
                  {assetTab === 'technicals' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className={CARD_CONTAINER}>
                          <div className={LABEL}>Short-Term Outlook</div>
                          <div className="mt-3 flex items-center gap-3">
                            <span
                              className={[
                                'rounded-xl px-3 py-1.5 text-xs font-bold',
                                technicals?.trend_short_term === 'BULLISH'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : technicals?.trend_short_term === 'BEARISH'
                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                    : 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
                              ].join(' ')}
                            >
                              {technicals?.trend_short_term || 'NEUTRAL'}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              Derived from 20 SMA &amp; 50 SMA alignment vs current price.
                            </span>
                          </div>
                        </div>

                        <div className={CARD_CONTAINER}>
                          <div className={LABEL}>Long-Term Baseline</div>
                          <div className="mt-3 flex items-center gap-3">
                            <span
                              className={[
                                'rounded-xl px-3 py-1.5 text-xs font-bold',
                                technicals?.trend_long_term === 'BULLISH'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : technicals?.trend_long_term === 'BEARISH'
                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                    : 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
                              ].join(' ')}
                            >
                              {technicals?.trend_long_term || 'NEUTRAL'}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              Based on position relative to the 200-day Simple Moving Average.
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <div className={CARD_CONTAINER}>
                          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                            <BarChart3 className="h-4 w-4 text-teal-500" />
                            <span>Key Moving Averages (SMA)</span>
                          </h3>
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {[
                              { label: '20-Day SMA (Short Term)', stat: technicals?.sma_20 },
                              { label: '50-Day SMA (Medium Term)', stat: technicals?.sma_50 },
                              { label: '200-Day SMA (Long Term Baseline)', stat: technicals?.sma_200 },
                            ].map(({ label, stat }) => (
                              <div key={label} className="flex items-center justify-between py-3 text-xs">
                                <div>
                                  <div className="font-semibold text-slate-800 dark:text-slate-200">{label}</div>
                                  <div className="font-mono text-[11px] text-slate-500">
                                    {stat?.value ? formatINR(stat.value) : 'N/A'}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  {stat?.distance_pct !== null && stat?.distance_pct !== undefined ? (
                                    <span
                                      className={`font-mono font-bold ${stat.distance_pct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
                                    >
                                      {stat.distance_pct >= 0 ? '+' : ''}
                                      {stat.distance_pct}%
                                    </span>
                                  ) : null}
                                  <span
                                    className={[
                                      'rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                                      stat?.status === 'ABOVE'
                                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                        : stat?.status === 'BELOW'
                                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800',
                                    ].join(' ')}
                                  >
                                    {stat?.status || '—'}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className={`${CARD_CONTAINER} space-y-4`}>
                          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                            <Activity className="h-4 w-4 text-teal-500" />
                            <span>Momentum Oscillators</span>
                          </h3>

                          <div className={INNER_TILE}>
                            <div className="flex items-center justify-between text-xs">
                              <div>
                                <span className="font-semibold text-slate-900 dark:text-white">14-Day RSI</span>
                                <div className="text-[11px] text-slate-500">Relative Strength Index</div>
                              </div>
                              <div className="text-right">
                                <span className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                                  {technicals?.rsi_14 !== null && technicals?.rsi_14 !== undefined ? technicals.rsi_14 : 'N/A'}
                                </span>
                                <div>
                                  <span
                                    className={[
                                      'rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                                      technicals?.rsi_condition === 'OVERBOUGHT'
                                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                        : technicals?.rsi_condition === 'OVERSOLD'
                                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                          : 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
                                    ].join(' ')}
                                  >
                                    {technicals?.rsi_condition || 'NEUTRAL'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className={INNER_TILE}>
                            <div className="mb-3 flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-900 dark:text-white">MACD (12, 26, 9)</span>
                              <span
                                className={[
                                  'rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                                  technicals?.macd_status === 'BULLISH'
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
                                ].join(' ')}
                              >
                                {technicals?.macd_status || 'NEUTRAL'}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-center text-xs">
                              <div>
                                <div className={LABEL}>MACD Line</div>
                                <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white">
                                  {technicals?.macd_line ?? '—'}
                                </div>
                              </div>
                              <div>
                                <div className={LABEL}>Signal Line</div>
                                <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white">
                                  {technicals?.macd_signal ?? '—'}
                                </div>
                              </div>
                              <div>
                                <div className={LABEL}>Histogram</div>
                                <div
                                  className={`mt-1 font-mono font-bold ${(technicals?.macd_hist || 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
                                >
                                  {technicals?.macd_hist ?? '—'}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className={CARD_CONTAINER}>
                        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                          <Scale className="h-4 w-4 text-indigo-500" />
                          <span>Support &amp; Resistance Levels (Floor Pivots)</span>
                        </h3>
                        <div className="grid grid-cols-2 gap-3 text-center text-xs sm:grid-cols-5">
                          <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-3.5">
                            <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">Resistance 2 (R2)</div>
                            <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                              {technicals?.resistance_2 ? formatINR(technicals.resistance_2) : '—'}
                            </div>
                          </div>
                          <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-3.5">
                            <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">Resistance 1 (R1)</div>
                            <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                              {technicals?.resistance_1 ? formatINR(technicals.resistance_1) : '—'}
                            </div>
                          </div>
                          <div className="rounded-2xl border border-teal-500/30 bg-teal-500/10 p-3.5">
                            <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">Pivot Point (P)</div>
                            <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                              {technicals?.pivot_point ? formatINR(technicals.pivot_point) : '—'}
                            </div>
                          </div>
                          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Support 1 (S1)</div>
                            <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                              {technicals?.support_1 ? formatINR(technicals.support_1) : '—'}
                            </div>
                          </div>
                          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Support 2 (S2)</div>
                            <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                              {technicals?.support_2 ? formatINR(technicals.support_2) : '—'}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── SUB-TAB 4: VALUATION ── */}
                  {assetTab === 'valuation' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <div className={CARD_CONTAINER}>
                          <div className={LABEL}>Current Trailing P/E</div>
                          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                            {valuation?.trailing_pe ? `${valuation.trailing_pe}x` : 'N/A'}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Trailing 12-month normalized earnings multiple.
                          </div>
                        </div>

                        <div className={CARD_CONTAINER}>
                          <div className={LABEL}>Price to Book (P/B)</div>
                          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                            {valuation?.price_to_book ? `${valuation.price_to_book}x` : 'N/A'}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Book value per share: {valuation?.book_value ? `₹${valuation.book_value}` : 'N/A'}
                          </div>
                        </div>

                        <div className="rounded-3xl border border-teal-500/30 bg-teal-500/5 p-6 shadow-sm sm:p-7">
                          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-600 dark:text-teal-400">
                            Graham Fair Value Number
                          </div>
                          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                            {valuation?.graham_number ? formatINR(valuation.graham_number) : 'N/A'}
                          </div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Classical metric: √(22.5 × EPS × BVPS).
                          </div>
                        </div>
                      </div>

                      <div className={CARD_CONTAINER}>
                        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                          <DollarSign className="h-4 w-4 text-emerald-500" />
                          <span>Fair Value Scenarios &amp; Assumptions</span>
                        </h3>
                        <p className="mb-5 text-xs text-slate-400">
                          Transparent price targets calculated directly from trailing run-rate earnings and multiple rerating scenarios.
                        </p>

                        {valuation?.scenarios && valuation.scenarios.length > 0 ? (
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            {valuation.scenarios.map((sc) => {
                              const isUp = sc.implied_upside_pct >= 0
                              return (
                                <div key={sc.scenario} className={INNER_TILE}>
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-slate-900 dark:text-white">{sc.scenario}</span>
                                    <span className="rounded-md bg-slate-200 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                      {sc.target_pe}x P/E
                                    </span>
                                  </div>
                                  <div className="mt-3">
                                    <div className={LABEL}>Target Fair Value</div>
                                    <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
                                      {formatINR(sc.target_price)}
                                    </div>
                                  </div>
                                  <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
                                    <span className="text-slate-500">Implied Return:</span>
                                    <span className={`font-mono ${isUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                      {isUp ? '+' : ''}
                                      {sc.implied_upside_pct}%
                                    </span>
                                  </div>
                                  <p className="mt-3 border-t border-slate-200/70 pt-2.5 text-[11px] leading-relaxed text-slate-500 dark:border-slate-700/60">
                                    {sc.description}
                                  </p>
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          <div className="py-10 text-center text-xs text-slate-400">
                            Valuation scenarios require positive trailing EPS to compute reliably.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ── SUB-TAB 5: RISK ── */}
                  {assetTab === 'risk' && (
                    <div className="space-y-6">
                      <div className={CARD_CONTAINER}>
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-3">
                            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                              <ShieldAlert className="h-5 w-5" />
                            </span>
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                                Quantitative Risk Assessment
                              </h3>
                              <p className="text-xs text-slate-400">
                                Audited balance sheet leverage, working capital liquidity, and historical return drawdowns
                              </p>
                            </div>
                          </div>
                          <span
                            className={[
                              'self-start rounded-xl border px-3.5 py-1.5 text-xs font-bold uppercase sm:self-auto',
                              risk?.overall_risk_rating === 'LOW'
                                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : risk?.overall_risk_rating === 'HIGH'
                                  ? 'border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                  : 'border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-400',
                            ].join(' ')}
                          >
                            {risk?.overall_risk_rating || 'MODERATE'} RISK
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className={CARD_CONTAINER}>
                          <div className={LABEL}>1Y Annualized Volatility</div>
                          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                            {risk?.volatility_1y_annualized ? `${risk.volatility_1y_annualized}%` : 'N/A'}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Standard deviation of daily log-returns scaled to 252 trading days.
                          </div>
                        </div>

                        <div className={CARD_CONTAINER}>
                          <div className={LABEL}>Max Drawdown (52W)</div>
                          <div className="mt-2 font-mono text-2xl font-bold text-rose-600 dark:text-rose-400">
                            {risk?.max_drawdown_1y ? `${risk.max_drawdown_1y}%` : 'N/A'}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Deepest peak-to-trough decline over the past 12 months.
                          </div>
                        </div>

                        <div className={CARD_CONTAINER}>
                          <div className={LABEL}>Beta vs Market</div>
                          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                            {risk?.beta ? `${risk.beta}x` : '1.00x'}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Sensitivity to broader benchmark index fluctuations.
                          </div>
                        </div>
                      </div>

                      {risk?.risk_indicators && risk.risk_indicators.length > 0 ? (
                        <div className={CARD_CONTAINER}>
                          <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                            Balance Sheet &amp; Liquidity Checklist
                          </h3>
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {risk.risk_indicators.map((ind) => (
                              <div key={ind.name} className="flex flex-col justify-between gap-2 py-3 text-xs sm:flex-row sm:items-center">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-white">{ind.name}</span>
                                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800">
                                      {ind.category}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{ind.explanation}</p>
                                </div>
                                <div className="flex items-center gap-3 self-end sm:self-center">
                                  <span className="font-mono font-bold text-slate-900 dark:text-white">{ind.value_display}</span>
                                  <span
                                    className={[
                                      'rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                                      ind.status === 'LOW'
                                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                        : ind.status === 'HIGH'
                                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                                    ].join(' ')}
                                  >
                                    {ind.status} RISK
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* ── SUB-TAB 6: AI RESEARCH ── */}
                  {assetTab === 'ai_research' && (
                    <div className="space-y-5">
                      <div className={CARD_CONTAINER}>
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-3">
                            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
                              <Sparkles className="h-5 w-5" />
                            </div>
                            <div>
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                                AI Research Report
                              </h3>
                              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                Recent news, brokerage calls, and company performance summarised from Google News headlines and Yahoo Finance data. None of your portfolio data is used.
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-2">
                            {!selectedAIReport ? (
                              <button
                                type="button"
                                disabled={isGeneratingAIResearch || !overview}
                                onClick={() => void generateAIResearch(false)}
                                className={['rounded-xl px-4 py-2 text-xs', primaryButtonClass].join(' ')}
                              >
                                <Sparkles className={`h-4 w-4 ${isGeneratingAIResearch ? 'animate-pulse' : ''}`} />
                                <span>{isGeneratingAIResearch ? 'Generating…' : 'Generate Report'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isGeneratingAIResearch || !overview}
                                onClick={() => void generateAIResearch(true)}
                                className={['rounded-xl px-3.5 py-2 text-xs', secondaryButtonClass].join(' ')}
                              >
                                <RefreshCw className={`h-3.5 w-3.5 ${isGeneratingAIResearch ? 'animate-spin' : ''}`} />
                                <span>Refresh Report</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {aiResearchError ? (
                        <div
                          role="alert"
                          className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300"
                        >
                          {aiResearchError}
                        </div>
                      ) : null}

                      {aiReports.length > 1 ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={LABEL}>Previous Reports</span>
                          {aiReports.map((report) => (
                            <button
                              key={report.id}
                              type="button"
                              onClick={() => setSelectedAIReportId(report.id)}
                              className={[
                                'rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all',
                                selectedAIReport?.id === report.id
                                  ? 'border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300'
                                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400',
                              ].join(' ')}
                            >
                              {new Date(report.created_at).toLocaleString('en-IN', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {isAIReportsLoading && !selectedAIReport ? (
                        <div className={`${CARD_CONTAINER} text-center text-xs text-slate-400`}>
                          Loading saved research…
                        </div>
                      ) : null}

                      {!isAIReportsLoading && !selectedAIReport && !isGeneratingAIResearch ? (
                        <div className={`${CARD_CONTAINER} text-center`}>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            No saved AI report for {cleanSym} yet
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            Generate one to see recent news, analyst calls, and how the company is doing.
                          </p>
                        </div>
                      ) : null}

                      {isGeneratingAIResearch ? (
                        <div aria-live="polite" className={`${CARD_CONTAINER} text-center text-xs text-teal-600 dark:text-teal-300`}>
                          Reading the latest news and analyst data…
                        </div>
                      ) : null}

                      {selectedAIReport ? <AIResearchReportView report={selectedAIReport} /> : null}
                    </div>
                  )}
                </>
              )}
            </div>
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
