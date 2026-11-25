import { useState, useMemo, useEffect } from 'react'
import {
  Search,
  TrendingUp,
  TrendingDown,
  Compass,
  Plus,
  Trash2,
  Edit3,
  ExternalLink,
  Bookmark,
  Check,
  X,
  ArrowUpRight,
  ArrowDownRight,
  Building2,
  DollarSign,
  PieChart,
  ShieldAlert,
  Percent,
  Layers,
  FileText,
  Clock,
  Sparkles,
  Activity,
  BarChart3,
  Scale,
  AlertCircle,
  CheckCircle2,
  Info,
  ArrowLeft,
  Flame,
  Globe,
  Newspaper,
  RefreshCw,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import {
  useResearchSearchQuery,
  useResearchHomeQuery,
  useMarketNewsQuery,
  useCompanyResearchBundleQuery,
  useResearchWatchlistsQuery,
  useSavedResearchNotesQuery,
  useAIResearchReportsQuery,
} from '../queries/hooks'
import {
  createResearchWatchlist,
  deleteResearchWatchlist,
  addResearchWatchlistItem,
  deleteResearchWatchlistItem,
  createSavedResearchNote,
  updateSavedResearchNote,
  deleteSavedResearchNote,
  getCompanyResearchBundle,
  getResearchHomeData,
  getMarketNewsFeed,
  generateAIResearchReport,
  type ResearchSearchResult,
  type ResearchWatchlist,
  type SavedResearchNote,
  type SavedResearchNotePayload,
  type AIResearchReport,
} from '../lib/api'
import { queryKeys } from '../queries/queryKeys'
import AIResearchReportView from './research/AIResearchReportView'
import { TradingViewChart, getCleanStockSymbol, getTickertapeUrl, getTradingViewUrl, getGoogleFinanceUrl } from './ui/TradingViewChart'
import { formatINR, formatNativeMoney, formatPct, formatSignedPct, formatCrores, getTrendClass } from '../lib/format'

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

  // ── Global Research Workspace Navigation State ─────────────────────────────
  // 1. Discover: stock/ETF screening, search, and deep individual asset analysis
  // 2. Watchlist: saved assets, price information, and research status
  // 3. Saved Research: previously generated reports, investment theses, and history
  const [globalView, setGlobalView] = useState<'discover' | 'watchlist' | 'saved_research'>('discover')
  const [isRefreshingMarketData, setIsRefreshingMarketData] = useState(false)

  // Selected symbol for deep dive. When null, shows the Market Discovery Home Page!
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null)
  const [isRefreshingResearch, setIsRefreshingResearch] = useState(false)
  const [isGeneratingAIResearch, setIsGeneratingAIResearch] = useState(false)
  const [aiResearchError, setAIResearchError] = useState<string | null>(null)
  const [selectedAIReportId, setSelectedAIReportId] = useState<number | null>(null)

  // Market Movers tab on the Discovery Home Page ('gainers' | 'losers' | 'active')
  const [marketMoversTab, setMarketMoversTab] = useState<'gainers' | 'losers' | 'active'>('gainers')

  // News Category filter on the Discovery Home Page
  const [newsFilter, setNewsFilter] = useState<string>('ALL')

  // ── Individual Asset Analysis Navigation Sub-Tabs ──────────────────────────
  // Overview | Fundamentals | Technicals | Valuation | Risk | AI Research
  const [assetTab, setAssetTab] = useState<'overview' | 'fundamentals' | 'technicals' | 'valuation' | 'risk' | 'ai_research'>('overview')

  // Statement period toggle for Fundamentals tab (Annual vs Quarterly)
  const [statementPeriod, setStatementPeriod] = useState<'annual' | 'quarterly'>('annual')

  // Saved research sentiment filter
  const [savedSentimentFilter, setSavedSentimentFilter] = useState<'ALL' | 'BULLISH' | 'NEUTRAL' | 'BEARISH'>('ALL')

  // Search Input State
  const [searchQuery, setSearchQuery] = useState('')
  const [assetTypeFilter, setAssetTypeFilter] = useState<'ALL' | 'STOCK' | 'ETF'>('ALL')
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false)

  // Watchlist modal state
  const [isAddToWatchlistOpen, setIsAddToWatchlistOpen] = useState(false)
  const [isNewWatchlistOpen, setIsNewWatchlistOpen] = useState(false)
  const [selectedWatchlistId, setSelectedWatchlistId] = useState<number | null>(null)
  const [targetPriceInput, setTargetPriceInput] = useState('')
  const [watchlistNotesInput, setWatchlistNotesInput] = useState('')
  const [newWatchlistName, setNewWatchlistName] = useState('')
  const [newWatchlistDesc, setNewWatchlistDesc] = useState('')
  const [watchlistActionFeedback, setWatchlistActionFeedback] = useState<string | null>(null)

  // Saved research note modal state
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

  // Selected watchlist for the watchlist view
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

  // Check if active symbol is already saved in the active watchlist
  const isAlreadyInActiveWatchlist = useMemo(() => {
    if (!activeWatchlist || !selectedSymbol) return false
    const norm = selectedSymbol.toUpperCase()
    return activeWatchlist.items.some((item) => item.symbol.toUpperCase() === norm)
  }, [activeWatchlist, selectedSymbol])

  // Select a symbol from search, pills, peers, or watchlist
  const handleSelectSymbol = (sym: string, targetSubTab?: typeof assetTab) => {
    setSelectedSymbol(sym)
    setSearchQuery('')
    setIsSearchDropdownOpen(false)
    setGlobalView('discover')
    if (targetSubTab) {
      setAssetTab(targetSubTab)
    } else {
      setAssetTab('overview')
    }
  }

  const refreshResearchQuote = async () => {
    if (!selectedSymbol) return

    setIsRefreshingResearch(true)
    try {
      const bundle = await getCompanyResearchBundle(selectedSymbol, undefined, true)
      queryClient.setQueryData(queryKeys.researchAssetBundle(selectedSymbol), bundle)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to refresh stock data')
    } finally {
      setIsRefreshingResearch(false)
    }
  }

  const refreshWatchlists = () => {
    queryClient.invalidateQueries({ queryKey: ['research', 'watchlists'] })
  }

  const refreshNotes = () => {
    queryClient.invalidateQueries({ queryKey: ['research', 'notes'] })
  }

  const refreshMarketData = async () => {
    setIsRefreshingMarketData(true)
    try {
      const snapshot = await getResearchHomeData(undefined, true)
      queryClient.setQueryData(queryKeys.researchHome, snapshot)
      // News refresh is best-effort; a failure here shouldn't hide the fresh quotes.
      getMarketNewsFeed(undefined, true)
        .then((feed) => queryClient.setQueryData(queryKeys.researchMarketNews, feed))
        .catch(() => undefined)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to refresh market data')
    } finally {
      setIsRefreshingMarketData(false)
    }
  }

  // Handle Add to Watchlist
  const handleConfirmAddToWatchlist = async (e: React.FormEvent) => {
    e.preventDefault()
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
      setWatchlistActionFeedback(`Added ${cleanSym} to watchlist`)
      setTimeout(() => setWatchlistActionFeedback(null), 3500)
      refreshWatchlists()
    } catch (err: any) {
      alert(err.message || 'Failed to add item to watchlist')
    }
  }

  // Handle Create New Watchlist
  const handleCreateWatchlist = async (e: React.FormEvent) => {
    e.preventDefault()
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
    } catch (err: any) {
      alert(err.message || 'Failed to create watchlist')
    }
  }

  // Handle Delete Watchlist
  const handleDeleteWatchlist = async (wlId: number) => {
    if (!confirm('Are you sure you want to delete this watchlist?')) return
    try {
      await deleteResearchWatchlist(wlId)
      refreshWatchlists()
      setActiveWatchlistId(null)
    } catch (err: any) {
      alert(err.message || 'Failed to delete watchlist')
    }
  }

  // Handle Delete Watchlist Item
  const handleDeleteWatchlistItem = async (wlId: number, itemId: number) => {
    try {
      await deleteResearchWatchlistItem(wlId, itemId)
      refreshWatchlists()
    } catch (err: any) {
      alert(err.message || 'Failed to remove from watchlist')
    }
  }

  // Handle Open Create Note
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

  // Handle Open Edit Note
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

  // Handle Submit Note
  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault()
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
      }
      setIsNoteModalOpen(false)
      refreshNotes()
    } catch (err: any) {
      alert(err.message || 'Failed to save research thesis')
    }
  }

  // Handle Delete Note
  const handleDeleteNote = async (id: number) => {
    if (!confirm('Are you sure you want to delete this research note?')) return
    try {
      await deleteSavedResearchNote(id)
      refreshNotes()
    } catch (err: any) {
      alert(err.message || 'Failed to delete note')
    }
  }

  const cleanSym = getCleanStockSymbol(overview?.symbol || selectedSymbol || '')
  const isPositive = (overview?.change || 0) >= 0

  // Filtered saved notes
  const filteredSavedNotes = useMemo(() => {
    if (savedSentimentFilter === 'ALL') return savedNotes
    return savedNotes.filter((n) => n.rating === savedSentimentFilter)
  }, [savedNotes, savedSentimentFilter])

  // Filtered news items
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
    <div className="space-y-6">
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── 1. GLOBAL RESEARCH WORKSPACE NAVIGATION BAR ─────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                Market Research
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Institutional-grade Indian equity & ETF discovery, live indices, movers & thesis management.
              </p>
            </div>
          </div>
        </div>

        {/* Global Workspace Level Pills */}
        <div className="flex items-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1 shadow-inner self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setGlobalView('discover')
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              globalView === 'discover'
                ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>Discover</span>
          </button>

          <button
            type="button"
            onClick={() => setGlobalView('watchlist')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              globalView === 'watchlist'
                ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5 text-amber-500" />
            <span>Watchlist</span>
            {totalWatchlistItems > 0 && (
              <span className="rounded-full bg-slate-200 dark:bg-slate-700 px-1.5 py-0.2 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                {totalWatchlistItems}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setGlobalView('saved_research')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              globalView === 'saved_research'
                ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="h-3.5 w-3.5 text-rose-500" />
            <span>Saved Research</span>
            {savedNotes.length > 0 && (
              <span className="rounded-full bg-slate-200 dark:bg-slate-700 px-1.5 py-0.2 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                {savedNotes.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Watchlist Action Toast */}
      {watchlistActionFeedback && (
        <div className="flex items-center gap-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/80 px-4 py-2.5 text-xs font-bold text-teal-700 dark:text-teal-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-500" />
          <span>{watchlistActionFeedback}</span>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── VIEW 1: DISCOVER ────────────────────────────────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {globalView === 'discover' && (
        <div className="space-y-6">
          {/* Search & Screener Discovery Input */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs">
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              {/* Search Box */}
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search Indian stocks (e.g. Reliance, TCS, HDFC Bank) or ETFs (e.g. NIFTYBEES, GOLDBEES)..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setIsSearchDropdownOpen(true)
                  }}
                  onFocus={() => setIsSearchDropdownOpen(true)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-10 text-xs md:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setIsSearchDropdownOpen(false)
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}

                {/* Dropdown Auto-complete */}
                {isSearchDropdownOpen && searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xl">
                    {searchResults.map((item) => (
                      <button
                        key={item.symbol}
                        type="button"
                        onClick={() => handleSelectSymbol(item.symbol)}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 font-black text-[11px]">
                            {item.display_symbol.slice(0, 2)}
                          </div>
                          <div>
                            <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                              <span>{item.name}</span>
                              <span className="rounded-sm bg-slate-100 dark:bg-slate-800 px-1 text-[10px] text-slate-500">
                                {item.exchange}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {item.display_symbol} {item.sector ? `• ${item.sector}` : ''}
                            </div>
                          </div>
                        </div>
                        <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-[10px] font-bold text-teal-600">
                          {item.asset_type}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Asset Type Filter */}
              <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1 text-xs">
                {(['ALL', 'STOCK', 'ETF'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setAssetTypeFilter(type)}
                    className={`rounded-lg px-3 py-1 font-semibold transition ${
                      assetTypeFilter === type
                        ? 'bg-teal-500 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {type === 'ALL' ? 'All Assets' : type === 'STOCK' ? 'Stocks' : 'ETFs'}
                  </button>
                ))}
              </div>
            </div>

            {/* Popular Quick Selector Pills */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs pt-3 border-t border-slate-100 dark:border-slate-800/60">
              <span className="text-[11px] font-semibold text-slate-400 mr-1 flex items-center gap-1">
                <TrendingUp className="h-3 w-3 text-teal-500" />
                Quick Analysis:
              </span>
              {POPULAR_TICKERS.map((p) => (
                <button
                  key={p.symbol}
                  type="button"
                  onClick={() => handleSelectSymbol(p.symbol)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    selectedSymbol === p.symbol
                      ? 'bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/40'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {p.display}
                </button>
              ))}
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────────── */}
          {/* ── A: MARKET DISCOVERY HOME VIEW (WHEN NO ASSET IS SELECTED) ───── */}
          {/* ─────────────────────────────────────────────────────────────────── */}
          {selectedSymbol === null ? (
            <div className="space-y-6">
              {homeError && (
                <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
                  Could not refresh market data. {homeData ? `Showing the last available session (${homeData.last_updated}).` : 'No market snapshot is available yet.'}
                </p>
              )}
              {/* 1. Major Benchmark Indices Grid */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Globe className="h-4 w-4 text-teal-500" />
                    <span>Benchmark Market Indices</span>
                  </h3>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-slate-400 font-mono">
                      Market data date: {homeData?.last_updated || 'Unavailable'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void refreshMarketData()}
                      disabled={isRefreshingMarketData}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3 w-3 ${isRefreshingMarketData ? 'animate-spin' : ''}`} />
                      {isRefreshingMarketData ? 'Refreshing' : 'Refresh data'}
                    </button>
                  </div>
                </div>
                <p className="mb-2 text-[10px] text-slate-400">
                  Yahoo Finance quotes may be delayed. Movers are ranked from the stocks tracked in this app, not the full NSE market.
                </p>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                  {homeData?.indices.map((idx) => {
                    const isIdxPos = (idx.change ?? 0) >= 0
                    return (
                      <div
                        key={idx.name}
                        onClick={() => {
                          if (idx.matching_etf) {
                            handleSelectSymbol(idx.matching_etf)
                          }
                        }}
                        className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs transition hover:border-teal-500/50 ${
                          idx.matching_etf ? 'cursor-pointer group' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-600 dark:text-slate-300">{idx.name}</span>
                          <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider">
                            {idx.status}
                          </span>
                        </div>
                        <div className="mt-2 text-base font-black font-mono text-slate-900 dark:text-white">
                          {idx.price !== null ? formatNativeMoney(idx.price, idx.currency) : '—'}
                        </div>
                        {idx.change !== null && idx.change_pct !== null ? (
                          <div
                            className={`mt-1 flex items-center gap-1 text-[11px] font-bold ${
                              isIdxPos ? 'text-emerald-500' : 'text-rose-500'
                            }`}
                          >
                            {isIdxPos ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                            <span>
                              {idx.change >= 0 ? '+' : ''}{idx.change.toFixed(2)} ({formatSignedPct(idx.change_pct)})
                            </span>
                          </div>
                        ) : (
                          <div className="mt-1 text-[11px] text-slate-400">Change unavailable</div>
                        )}
                        {idx.matching_etf && (
                          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] text-teal-600 dark:text-teal-400 font-semibold group-hover:underline flex items-center justify-between">
                            <span>Analyze ETF</span>
                            <span className="font-mono">{idx.matching_etf.replace('.NS', '')} →</span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* 2. AI Market Pulse & Newsfeed Container */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* AI Daily Market Pulse Card (Left Column) */}
                <div className="rounded-2xl border border-purple-500/30 bg-gradient-to-b from-purple-500/5 via-transparent to-transparent dark:bg-slate-900/90 p-5 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
                          <Sparkles className="h-4 w-4" />
                        </div>
                        <span className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                          Market Pulse (Rule-based)
                        </span>
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${
                        homeData?.ai_pulse.sentiment === 'BULLISH'
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                          : homeData?.ai_pulse.sentiment === 'BEARISH'
                            ? 'bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-400'
                            : 'bg-slate-500/15 border-slate-500/30 text-slate-600 dark:text-slate-400'
                      }`}>
                        {homeData?.ai_pulse.sentiment || 'UNAVAILABLE'}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {homeData?.ai_pulse.headline}
                    </h4>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {homeData?.ai_pulse.summary}
                    </p>

                    <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800/80">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                        Index Moves
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                        {homeData?.ai_pulse.key_drivers.map((driver, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-purple-500 mt-1.5 shrink-0" />
                            <span className="text-[11px] leading-relaxed">{driver}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-5 rounded-xl border border-purple-500/20 bg-purple-500/5 p-2.5 text-[10px] text-purple-700 dark:text-purple-300 flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>Summary is based on the latest available index quotes; market data may be delayed.</span>
                  </div>
                </div>

                {/* Latest Market News & Sentiment (Right 2 Columns) */}
                <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Newspaper className="h-4 w-4 text-cyan-500" />
                      <span>Latest Financial News</span>
                    </h3>

                    <div className="flex items-center gap-1 text-xs">
                      {['ALL', 'MARKETS', 'EARNINGS', 'BANKING', 'AUTO', 'COMMODITIES'].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setNewsFilter(cat)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            newsFilter === cat
                              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                              : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Why the market rose / fell today */}
                  {marketExplainer && (
                    <div
                      className={`mb-4 rounded-xl border p-4 ${
                        marketExplainer.direction === 'UP'
                          ? 'border-emerald-500/30 bg-emerald-500/5'
                          : marketExplainer.direction === 'DOWN'
                            ? 'border-rose-500/30 bg-rose-500/5'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                          {marketExplainer.direction === 'UP' ? (
                            <TrendingUp className="h-4 w-4 text-emerald-500" />
                          ) : marketExplainer.direction === 'DOWN' ? (
                            <TrendingDown className="h-4 w-4 text-rose-500" />
                          ) : (
                            <Activity className="h-4 w-4 text-slate-400" />
                          )}
                          <span>{marketExplainer.headline}</span>
                        </h4>
                        <span className="shrink-0 rounded-full bg-white/70 dark:bg-slate-900/70 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                          {marketExplainer.generated_by === 'AI' ? 'AI summary of headlines' : 'From headlines'}
                        </span>
                      </div>

                      {marketExplainer.index_moves.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {marketExplainer.index_moves.map((move) => (
                            <span
                              key={move}
                              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                move.includes('-')
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {move}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="mt-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        {marketExplainer.summary}
                      </p>

                      {marketExplainer.reasons.length > 0 && (
                        <ul className="mt-2 space-y-1.5">
                          {marketExplainer.reasons.map((reason, idx) => {
                            const source = newsById.get(reason.source_ids[0])
                            return (
                              <li key={idx} className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                                <span
                                  className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                                    marketExplainer.direction === 'DOWN' ? 'bg-rose-500' : 'bg-emerald-500'
                                  }`}
                                />
                                <span>
                                  {reason.text}
                                  {source && (
                                    <a
                                      href={source.url ?? undefined}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="ml-1.5 text-[10px] font-semibold text-slate-400 hover:text-teal-600 hover:underline"
                                    >
                                      {source.source} ↗
                                    </a>
                                  )}
                                </span>
                              </li>
                            )
                          })}
                        </ul>
                      )}

                      <p className="mt-3 text-[10px] text-slate-400">
                        Based on public news headlines and index quotes, which may be delayed. Not investment advice.
                      </p>
                    </div>
                  )}

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {isMarketNewsLoading ? (
                      <p className="py-8 text-center text-xs text-slate-500">Loading today's market news…</p>
                    ) : filteredNews.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        {newsFilter === 'ALL'
                          ? 'No market headlines could be loaded right now. Try refreshing in a few minutes.'
                          : `No ${newsFilter.toLowerCase()} headlines today.`}
                      </p>
                    ) : filteredNews.map((news) => (
                      <div key={news.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <h5 className="font-bold text-xs text-slate-900 dark:text-white leading-snug">
                            {news.url ? (
                              <a href={news.url} target="_blank" rel="noreferrer" className="hover:text-teal-600 hover:underline">
                                {news.title}
                              </a>
                            ) : (
                              news.title
                            )}
                          </h5>
                          <span
                            className={`rounded-full px-2 py-0.2 text-[9px] font-bold shrink-0 ${
                              news.sentiment === 'BULLISH'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : news.sentiment === 'BEARISH'
                                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {news.sentiment}
                          </span>
                        </div>

                        {news.summary && (
                          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            {news.summary}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                          <span className="font-semibold text-slate-500">{news.source}</span>
                          <span>• {news.published_at}</span>
                          <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 text-slate-500">
                            {news.category}
                          </span>

                          {news.related_symbols && news.related_symbols.length > 0 && (
                            <div className="ml-auto flex items-center gap-1.5">
                              <span className="text-slate-400">Stocks:</span>
                              {news.related_symbols.map((sym) => (
                                <button
                                  key={sym}
                                  type="button"
                                  onClick={() => handleSelectSymbol(sym)}
                                  className="font-mono font-bold text-teal-600 dark:text-teal-400 hover:underline"
                                >
                                  {sym.replace('.NS', '')}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3. Market Movers (Top Gainers, Top Losers, Most Active) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Flame className="h-4 w-4 text-amber-500" />
                      <span>Market Movers</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Top gainers, losers and volume leaders in the tracked-stock universe.
                    </p>
                  </div>

                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setMarketMoversTab('gainers')}
                      className={`rounded-lg px-3 py-1 font-bold transition flex items-center gap-1.5 ${
                        marketMoversTab === 'gainers'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <TrendingUp className="h-3.5 w-3.5" />
                      <span>Top Gainers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarketMoversTab('losers')}
                      className={`rounded-lg px-3 py-1 font-bold transition flex items-center gap-1.5 ${
                        marketMoversTab === 'losers'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <TrendingDown className="h-3.5 w-3.5" />
                      <span>Top Losers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarketMoversTab('active')}
                      className={`rounded-lg px-3 py-1 font-bold transition flex items-center gap-1.5 ${
                        marketMoversTab === 'active'
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Activity className="h-3.5 w-3.5" />
                      <span>Most Active</span>
                    </button>
                  </div>
                </div>

                {/* Movers Table */}
                {(() => {
                  const movers =
                    marketMoversTab === 'gainers'
                      ? homeData?.top_gainers
                      : marketMoversTab === 'losers'
                      ? homeData?.top_losers
                      : homeData?.most_active

                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400">
                            <th className="py-2.5 pr-4 font-semibold">Stock / Asset</th>
                            <th className="py-2.5 px-3 font-semibold">Sector</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Price (₹)</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Day Change</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Volume</th>
                            <th className="py-2.5 pl-3 font-semibold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                          {movers?.map((item) => {
                            const isMoverPos = (item.change || 0) >= 0
                            return (
                              <tr
                                key={item.symbol}
                                onClick={() => handleSelectSymbol(item.symbol)}
                                className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer group"
                              >
                                <td className="py-2.5 pr-4">
                                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                    <span>{item.name}</span>
                                    <span className="rounded-sm bg-teal-500/10 px-1 text-[10px] font-mono font-bold text-teal-600 dark:text-teal-400">
                                      {item.display_symbol}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-slate-500">{item.sector || '—'}</td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                                  {item.price ? formatINR(item.price) : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold">
                                  <span className={isMoverPos ? 'text-emerald-500' : 'text-rose-500'}>
                                    {isMoverPos ? '+' : ''}{item.change ? item.change.toFixed(2) : ''} ({formatSignedPct(item.change_pct || 0)})
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                                  {item.volume_display || '—'}
                                </td>
                                <td className="py-2.5 pl-3 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleSelectSymbol(item.symbol)
                                    }}
                                    className="rounded-lg bg-teal-500/10 hover:bg-teal-500/20 px-2.5 py-1 text-[11px] font-bold text-teal-600 dark:text-teal-400 transition"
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

              {/* 4. "From Your Watchlist" Highlights Widget */}
              {activeWatchlist && activeWatchlist.items && activeWatchlist.items.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Bookmark className="h-4 w-4 text-amber-500" />
                      <span>From Your Research Watchlist ({activeWatchlist.name})</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setGlobalView('watchlist')}
                      className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline"
                    >
                      Manage Watchlists →
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    {activeWatchlist.items.slice(0, 8).map((it) => {
                      const itClean = getCleanStockSymbol(it.symbol)
                      const itPos = (it.change || 0) >= 0
                      return (
                        <div
                          key={it.id}
                          onClick={() => handleSelectSymbol(it.symbol)}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-teal-500/50 cursor-pointer transition bg-slate-50/50 dark:bg-slate-950/40"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs text-slate-900 dark:text-white">{itClean}</span>
                            <span className="rounded-sm bg-indigo-500/10 px-1 text-[9px] font-bold text-indigo-500">
                              {it.asset_type}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-500 truncate">{it.name}</div>
                          <div className="mt-2 flex items-center justify-between font-mono">
                            <span className="text-sm font-black text-slate-900 dark:text-white">
                              {it.current_price ? formatINR(it.current_price) : '—'}
                            </span>
                            {it.change_percent !== null && it.change_percent !== undefined && (
                              <span className={`text-xs font-bold ${itPos ? 'text-emerald-500' : 'text-rose-500'}`}>
                                {itPos ? '+' : ''}{formatSignedPct(it.change_percent)}
                              </span>
                            )}
                          </div>
                          {it.target_price && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 flex justify-between">
                              <span>Target:</span>
                              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                                {formatINR(Number(it.target_price))}
                              </span>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ─────────────────────────────────────────────────────────────────── */
            /* ── B: INDIVIDUAL ASSET ANALYSIS (WHEN ASSET IS SELECTED) ────────── */
            /* ─────────────────────────────────────────────────────────────────── */
            <div className="space-y-6">
              {/* Back to Home Button */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedSymbol(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-600 dark:hover:text-teal-400 transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Market Discovery Home</span>
                </button>
              </div>

              {/* ACTIVE ASSET HEADER */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Ticker & Metadata */}
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-teal-600 to-indigo-600 text-base font-black text-white shadow-sm">
                      {cleanSym.slice(0, 2)}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-black text-slate-900 dark:text-white leading-tight">
                          {overview?.name || cleanSym}
                        </h2>
                        <span className="rounded-md bg-teal-500/10 px-2 py-0.5 text-xs font-bold text-teal-600 dark:text-teal-400">
                          {cleanSym}
                        </span>
                        <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                          {overview?.exchange || 'NSE'}
                        </span>
                        <span className="rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                          {overview?.asset_type || 'STOCK'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {overview?.sector && <span>{overview.sector}</span>}
                        {overview?.industry && <span>• {overview.industry}</span>}
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3 text-teal-500" />
                          Yahoo Finance quote (may be delayed) • Updated {overview?.last_updated || 'Waiting for quote'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Live Price & Quick Actions */}
                  <div className="flex flex-wrap items-center gap-4 lg:self-center">
                    <div className="text-right">
                      <div className="text-2xl font-black font-mono text-slate-900 dark:text-white">
                        {overview?.current_price ? formatINR(overview.current_price) : '—'}
                      </div>
                      {overview?.change !== null && overview?.change !== undefined && (
                        <div
                          className={`flex items-center justify-end gap-1 text-xs font-bold ${
                            isPositive ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {isPositive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                          <span>{isPositive ? '+' : ''}{overview.change} ({formatSignedPct(overview.change_percent || 0)})</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void refreshResearchQuote()}
                        disabled={isRefreshingResearch}
                        title="Fetch the latest available quote"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingResearch ? 'animate-spin' : ''}`} />
                        <span>{isRefreshingResearch ? 'Refreshing' : 'Refresh quote'}</span>
                      </button>
                      {isAlreadyInActiveWatchlist ? (
                        <button
                          type="button"
                          disabled
                          title="This asset is already in your research watchlist"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3.5 py-2 text-xs font-bold text-teal-600 dark:text-teal-400 cursor-default"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>In Watchlist</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsAddToWatchlistOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition active:scale-95"
                        >
                          <Bookmark className="h-3.5 w-3.5" />
                          <span>Add to Watchlist</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenCreateNote()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-rose-500" />
                        <span>Write Thesis</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* External Tools */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[11px] text-slate-400 font-semibold uppercase">External Tools:</span>
                  <a
                    href={getTickertapeUrl(cleanSym)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 transition"
                  >
                    <span>Tickertape</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={getTradingViewUrl(`NSE:${cleanSym}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 transition"
                  >
                    <span>TradingView</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={getGoogleFinanceUrl(cleanSym, 'IN')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 transition"
                  >
                    <span>Google Finance</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  {overview?.website && (
                    <a
                      href={overview.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 ml-auto transition"
                    >
                      <span>Official Website</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* INDIVIDUAL ASSET ANALYSIS SUB-TABS */}
              <div className="flex flex-wrap items-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-800/80 p-1 w-fit gap-1">
                <button
                  type="button"
                  onClick={() => setAssetTab('overview')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition flex items-center gap-2 ${
                    assetTab === 'overview'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5 text-teal-500" />
                  <span>Overview</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAssetTab('fundamentals')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition flex items-center gap-2 ${
                    assetTab === 'fundamentals'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <PieChart className="h-3.5 w-3.5 text-indigo-500" />
                  <span>Fundamentals</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAssetTab('technicals')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition flex items-center gap-2 ${
                    assetTab === 'technicals'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5 text-cyan-500" />
                  <span>Technicals</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAssetTab('valuation')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition flex items-center gap-2 ${
                    assetTab === 'valuation'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Valuation</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAssetTab('risk')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition flex items-center gap-2 ${
                    assetTab === 'risk'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                  <span>Risk</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAssetTab('ai_research')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition flex items-center gap-2 ${
                    assetTab === 'ai_research'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-purple-500" />
                  <span>AI Research</span>
                </button>
              </div>

              {/* ── SUB-TAB 1: OVERVIEW & CHART ── */}
              {assetTab === 'overview' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs">
                    <TradingViewChart
                      symbol={overview?.symbol || selectedSymbol}
                      currentPrice={overview?.current_price}
                      height={420}
                      showToolbar={true}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3.5">
                      <div className="text-[11px] font-semibold text-slate-500">Day High</div>
                      <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {overview?.day_high ? formatINR(overview.day_high) : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3.5">
                      <div className="text-[11px] font-semibold text-slate-500">Day Low</div>
                      <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {overview?.day_low ? formatINR(overview.day_low) : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3.5">
                      <div className="text-[11px] font-semibold text-slate-500">52-Week High</div>
                      <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {overview?.fifty_two_week_high ? formatINR(overview.fifty_two_week_high) : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3.5">
                      <div className="text-[11px] font-semibold text-slate-500">52-Week Low</div>
                      <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {overview?.fifty_two_week_low ? formatINR(overview.fifty_two_week_low) : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3.5">
                      <div className="text-[11px] font-semibold text-slate-500">Market Cap</div>
                      <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {formatCrores(fundamentals?.market_cap_cr)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3.5">
                      <div className="text-[11px] font-semibold text-slate-500">30D Avg Volume</div>
                      <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {overview?.avg_volume ? overview.avg_volume.toLocaleString('en-IN') : '—'}
                      </div>
                    </div>
                  </div>

                  {overview?.description && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-2.5">
                        <Building2 className="h-4 w-4 text-teal-500" />
                        <span>About {overview.name}</span>
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {overview.description}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* ── SUB-TAB 2: FUNDAMENTALS ── */}
              {assetTab === 'fundamentals' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 text-xs">
                    <div className="flex items-center gap-2">
                      <Info className="h-4 w-4 text-teal-500 shrink-0" />
                      <span className="text-slate-600 dark:text-slate-300">
                        Source: <strong className="text-slate-900 dark:text-white">{fundamentals?.source || 'Exchange Disclosures'}</strong> • Period: <strong className="text-slate-900 dark:text-white">{fundamentals?.reporting_period || 'Latest Disclosed Period'}</strong>
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Last Validated: {fundamentals?.last_updated || 'Recent'}
                    </div>
                  </div>

                  {fundamentals?.data_quality_notes && fundamentals.data_quality_notes.length > 0 && (
                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-700 dark:text-amber-400">
                      <div className="font-bold flex items-center gap-1.5 mb-1">
                        <AlertCircle className="h-3.5 w-3.5" />
                        <span>Data Quality Validation Notes:</span>
                      </div>
                      <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                        {fundamentals.data_quality_notes.map((note, idx) => (
                          <li key={idx}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Valuation */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400 mb-4">
                        <DollarSign className="h-4 w-4" />
                        <span>Valuation</span>
                      </div>
                      <div className="space-y-3 text-xs">
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Trailing P/E</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.pe_trailing ? `${fundamentals.pe_trailing}x` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Forward P/E</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.pe_forward ? `${fundamentals.pe_forward}x` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Price to Book (P/B)</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.price_to_book ? `${fundamentals.price_to_book}x` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">EV / EBITDA</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.ev_to_ebitda ? `${fundamentals.ev_to_ebitda}x` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5">
                          <span className="text-slate-500">PEG Ratio</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.peg_ratio ? `${fundamentals.peg_ratio}x` : 'N/A'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Profitability */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-4">
                        <TrendingUp className="h-4 w-4" />
                        <span>Profitability & Returns</span>
                      </div>
                      <div className="space-y-3 text-xs">
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Return on Equity (ROE)</span>
                          <span className="font-mono font-bold text-emerald-500">
                            {fundamentals?.roe !== null && fundamentals?.roe !== undefined ? `${fundamentals.roe}%` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">ROCE (Capital Employed)</span>
                          <span className="font-mono font-bold text-teal-500">
                            {fundamentals?.roce !== null && fundamentals?.roce !== undefined ? `${fundamentals.roce}%` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Operating Margin</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.operating_margin !== null && fundamentals?.operating_margin !== undefined ? `${fundamentals.operating_margin}%` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Net Profit Margin</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.profit_margin !== null && fundamentals?.profit_margin !== undefined ? `${fundamentals.profit_margin}%` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5">
                          <span className="text-slate-500">Revenue Growth (YoY)</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.revenue_growth_yoy !== null && fundamentals?.revenue_growth_yoy !== undefined ? `${fundamentals.revenue_growth_yoy}%` : 'N/A'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Financial Health */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-4">
                        <ShieldAlert className="h-4 w-4" />
                        <span>Financial Health</span>
                      </div>
                      <div className="space-y-3 text-xs">
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Total Debt</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {formatCrores(fundamentals?.total_debt_cr)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Total Cash & Equiv.</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {formatCrores(fundamentals?.total_cash_cr)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Debt-to-Equity</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.debt_to_equity_ratio ? `${fundamentals.debt_to_equity_ratio}x` : fundamentals?.debt_to_equity ? `${fundamentals.debt_to_equity}%` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Current Ratio</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.current_ratio ? `${fundamentals.current_ratio}x` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5">
                          <span className="text-slate-500">Interest Coverage</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.interest_coverage ? `${fundamentals.interest_coverage}x` : 'N/A'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Dividends & Earnings */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-4">
                        <Percent className="h-4 w-4" />
                        <span>Dividends & Earnings</span>
                      </div>
                      <div className="space-y-3 text-xs">
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Dividend Yield</span>
                          <span className="font-mono font-bold text-amber-500">
                            {fundamentals?.dividend_yield !== null && fundamentals?.dividend_yield !== undefined ? `${fundamentals.dividend_yield}%` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Dividend Per Share</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.dividend_rate ? `₹${fundamentals.dividend_rate}` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Trailing EPS</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.eps_trailing ? `₹${fundamentals.eps_trailing}` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                          <span className="text-slate-500">Forward EPS</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.eps_forward ? `₹${fundamentals.eps_forward}` : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1.5">
                          <span className="text-slate-500">Book Value / Share</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {fundamentals?.book_value ? `₹${fundamentals.book_value}` : 'N/A'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Multi-Period Financial Statements */}
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <Layers className="h-4 w-4 text-indigo-500" />
                          <span>Audited Financial Statements (in ₹ Crores)</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Historical trends consolidated from official annual reports and quarterly exchange filings.
                        </p>
                      </div>

                      <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setStatementPeriod('annual')}
                          className={`rounded-lg px-3 py-1 font-semibold transition ${
                            statementPeriod === 'annual'
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Annual Filings
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatementPeriod('quarterly')}
                          className={`rounded-lg px-3 py-1 font-semibold transition ${
                            statementPeriod === 'quarterly'
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Quarterly Reports
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const rows = statementPeriod === 'annual' ? fundamentals?.annual_statements : fundamentals?.quarterly_statements
                      if (!rows || rows.length === 0 || !rows[0] || !rows[0].period) {
                        return (
                          <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                            Historical multi-period statements are not yet published for this symbol.
                          </div>
                        )
                      }
                      return (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400">
                                <th className="py-2.5 pr-4 font-semibold">Financial Period</th>
                                <th className="py-2.5 px-3 font-semibold text-right">Revenue</th>
                                <th className="py-2.5 px-3 font-semibold text-right">Operating Profit</th>
                                <th className="py-2.5 px-3 font-semibold text-right">Net Income</th>
                                <th className="py-2.5 px-3 font-semibold text-right">EPS</th>
                                <th className="py-2.5 px-3 font-semibold text-right">Free Cash Flow</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                              {rows.map((row) => (
                                <tr key={row.period} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                  <td className="py-2.5 pr-4 font-medium text-slate-800 dark:text-slate-200">
                                    {row.period}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono text-slate-900 dark:text-white">
                                    {formatCrores(row.revenue)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono text-slate-900 dark:text-white">
                                    {formatCrores(row.operating_income)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono text-slate-900 dark:text-white">
                                    {formatCrores(row.net_income)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono text-slate-900 dark:text-white">
                                    {row.eps ? `₹${row.eps}` : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono text-slate-900 dark:text-white">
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
                  {fundamentals?.peers && fundamentals.peers.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                        <Building2 className="h-4 w-4 text-teal-500" />
                        <span>Sector Peer Comparison</span>
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400">
                              <th className="py-2.5 pr-4 font-semibold">Company / Peer</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Trailing P/E</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Price to Book</th>
                              <th className="py-2.5 px-3 font-semibold text-right">ROE</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Market Cap</th>
                              <th className="py-2.5 pl-3 font-semibold text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                            {fundamentals.peers.map((peer) => (
                              <tr key={peer.symbol} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                <td className="py-2.5 pr-4">
                                  <div className="font-bold text-slate-900 dark:text-white">{peer.name}</div>
                                  <div className="text-[11px] text-teal-600 dark:text-teal-400 font-mono">{peer.symbol}</div>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900 dark:text-white">
                                  {peer.pe_trailing ? `${peer.pe_trailing}x` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900 dark:text-white">
                                  {peer.price_to_book ? `${peer.price_to_book}x` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-medium text-emerald-500">
                                  {peer.roe ? `${peer.roe}%` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900 dark:text-white">
                                  {formatCrores(peer.market_cap_cr)}
                                </td>
                                <td className="py-2.5 pl-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectSymbol(peer.symbol, 'fundamentals')}
                                    className="rounded-lg bg-teal-500/10 hover:bg-teal-500/20 px-2.5 py-1 text-[11px] font-bold text-teal-600 dark:text-teal-400"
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
                  )}
                </div>
              )}

              {/* ── SUB-TAB 3: TECHNICALS ── */}
              {assetTab === 'technicals' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Short-Term Outlook</div>
                      <div className="mt-2 flex items-center gap-3">
                        <span
                          className={`rounded-xl px-3 py-1.5 text-xs font-black ${
                            technicals?.trend_short_term === 'BULLISH'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : technicals?.trend_short_term === 'BEARISH'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {technicals?.trend_short_term || 'NEUTRAL'}
                        </span>
                        <span className="text-xs text-slate-500">
                          Derived from 20 SMA & 50 SMA alignment vs current price.
                        </span>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Long-Term Baseline</div>
                      <div className="mt-2 flex items-center gap-3">
                        <span
                          className={`rounded-xl px-3 py-1.5 text-xs font-black ${
                            technicals?.trend_long_term === 'BULLISH'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : technicals?.trend_long_term === 'BEARISH'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {technicals?.trend_long_term || 'NEUTRAL'}
                        </span>
                        <span className="text-xs text-slate-500">
                          Based on position relative to the 200-day Simple Moving Average.
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                        <BarChart3 className="h-4 w-4 text-cyan-500" />
                        <span>Key Moving Averages (SMA)</span>
                      </h3>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {[
                          { label: '20-Day SMA (Short Term)', stat: technicals?.sma_20 },
                          { label: '50-Day SMA (Medium Term)', stat: technicals?.sma_50 },
                          { label: '200-Day SMA (Long Term Baseline)', stat: technicals?.sma_200 },
                        ].map(({ label, stat }) => (
                          <div key={label} className="py-3 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-semibold text-slate-800 dark:text-slate-200">{label}</div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {stat?.value ? formatINR(stat.value) : 'N/A'}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {stat?.distance_pct !== null && stat?.distance_pct !== undefined && (
                                <span className={`font-mono font-bold ${stat.distance_pct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                  {stat.distance_pct >= 0 ? '+' : ''}{stat.distance_pct}%
                                </span>
                              )}
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                  stat?.status === 'ABOVE'
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : stat?.status === 'BELOW'
                                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                }`}
                              >
                                {stat?.status || '—'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Activity className="h-4 w-4 text-teal-500" />
                        <span>Momentum Oscillators</span>
                      </h3>

                      <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3.5 bg-slate-50/50 dark:bg-slate-950/40">
                        <div className="flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white">14-Day RSI</span>
                            <div className="text-[11px] text-slate-500">Relative Strength Index</div>
                          </div>
                          <div className="text-right">
                            <span className="font-mono text-base font-black text-slate-900 dark:text-white">
                              {technicals?.rsi_14 !== null && technicals?.rsi_14 !== undefined ? technicals.rsi_14 : 'N/A'}
                            </span>
                            <div>
                              <span
                                className={`rounded-full px-2 py-0.2 text-[10px] font-bold ${
                                  technicals?.rsi_condition === 'OVERBOUGHT'
                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                    : technicals?.rsi_condition === 'OVERSOLD'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {technicals?.rsi_condition || 'NEUTRAL'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3.5 bg-slate-50/50 dark:bg-slate-950/40">
                        <div className="flex items-center justify-between text-xs mb-2">
                          <span className="font-bold text-slate-900 dark:text-white">MACD (12, 26, 9)</span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              technicals?.macd_status === 'BULLISH'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {technicals?.macd_status || 'NEUTRAL'}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div>
                            <div className="text-[10px] text-slate-400">MACD Line</div>
                            <div className="font-mono font-bold text-slate-900 dark:text-white">{technicals?.macd_line ?? '—'}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400">Signal Line</div>
                            <div className="font-mono font-bold text-slate-900 dark:text-white">{technicals?.macd_signal ?? '—'}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400">Histogram</div>
                            <div className={`font-mono font-bold ${(technicals?.macd_hist || 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                              {technicals?.macd_hist ?? '—'}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
                      <Scale className="h-4 w-4 text-indigo-500" />
                      <span>Support & Resistance Levels (Floor Pivots)</span>
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-xs">
                      <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
                        <div className="text-[11px] font-bold text-rose-500">Resistance 2 (R2)</div>
                        <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {technicals?.resistance_2 ? formatINR(technicals.resistance_2) : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
                        <div className="text-[11px] font-bold text-rose-500">Resistance 1 (R1)</div>
                        <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {technicals?.resistance_1 ? formatINR(technicals.resistance_1) : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 p-3">
                        <div className="text-[11px] font-bold text-teal-600 dark:text-teal-400">Pivot Point (P)</div>
                        <div className="mt-1 font-mono text-sm font-black text-slate-900 dark:text-white">
                          {technicals?.pivot_point ? formatINR(technicals.pivot_point) : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                        <div className="text-[11px] font-bold text-emerald-500">Support 1 (S1)</div>
                        <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {technicals?.support_1 ? formatINR(technicals.support_1) : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                        <div className="text-[11px] font-bold text-emerald-500">Support 2 (S2)</div>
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
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="text-xs font-semibold text-slate-400 uppercase">Current Trailing P/E</div>
                      <div className="mt-1 text-2xl font-black font-mono text-slate-900 dark:text-white">
                        {valuation?.trailing_pe ? `${valuation.trailing_pe}x` : 'N/A'}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Trailing 12-month normalized earnings multiple.
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="text-xs font-semibold text-slate-400 uppercase">Price to Book (P/B)</div>
                      <div className="mt-1 text-2xl font-black font-mono text-slate-900 dark:text-white">
                        {valuation?.price_to_book ? `${valuation.price_to_book}x` : 'N/A'}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Book value per share: {valuation?.book_value ? `₹${valuation.book_value}` : 'N/A'}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-teal-500/30 bg-teal-500/5 p-5 shadow-xs">
                      <div className="text-xs font-bold text-teal-600 dark:text-teal-400 uppercase">Graham Fair Value Number</div>
                      <div className="mt-1 text-2xl font-black font-mono text-slate-900 dark:text-white">
                        {valuation?.graham_number ? formatINR(valuation.graham_number) : 'N/A'}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Classical metric: √(22.5 × EPS × BVPS).
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                      <DollarSign className="h-4 w-4 text-emerald-500" />
                      <span>Fair Value Scenarios & Assumptions</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                      Transparent price targets calculated directly from trailing run-rate earnings and multiple rerating scenarios.
                    </p>

                    {valuation?.scenarios && valuation.scenarios.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {valuation.scenarios.map((sc) => {
                          const isUp = sc.implied_upside_pct >= 0
                          return (
                            <div
                              key={sc.scenario}
                              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-900 dark:text-white">{sc.scenario}</span>
                                <span className="rounded-md bg-slate-200 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                                  {sc.target_pe}x P/E
                                </span>
                              </div>

                              <div className="mt-3">
                                <div className="text-[11px] text-slate-400">Target Fair Value</div>
                                <div className="text-xl font-black font-mono text-slate-900 dark:text-white">
                                  {formatINR(sc.target_price)}
                                </div>
                              </div>

                              <div className="mt-2 flex items-center gap-1.5 text-xs font-bold">
                                <span className="text-[11px] text-slate-500">Implied Return:</span>
                                <span className={`font-mono ${isUp ? 'text-emerald-500' : 'text-rose-500'}`}>
                                  {isUp ? '+' : ''}{sc.implied_upside_pct}%
                                </span>
                              </div>

                              <p className="mt-3 text-[11px] text-slate-500 leading-relaxed border-t border-slate-200 dark:border-slate-800/60 pt-2">
                                {sc.description}
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                        Valuation scenarios require positive trailing EPS to compute reliably.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── SUB-TAB 5: RISK ── */}
              {assetTab === 'risk' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <ShieldAlert className="h-4 w-4 text-amber-500" />
                          <span>Quantitative Risk Assessment</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Audited balance sheet leverage, working capital liquidity, and historical return drawdowns.
                        </p>
                      </div>
                      <div>
                        <span
                          className={`rounded-xl px-4 py-2 text-xs font-black uppercase ${
                            risk?.overall_risk_rating === 'LOW'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                              : risk?.overall_risk_rating === 'HIGH'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {risk?.overall_risk_rating || 'MODERATE'} RISK
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="text-xs font-semibold text-slate-400 uppercase">1Y Annualized Volatility</div>
                      <div className="mt-1 text-2xl font-black font-mono text-slate-900 dark:text-white">
                        {risk?.volatility_1y_annualized ? `${risk.volatility_1y_annualized}%` : 'N/A'}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Standard deviation of daily log-returns scaled to 252 trading days.
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="text-xs font-semibold text-slate-400 uppercase">Max Drawdown (52W)</div>
                      <div className="mt-1 text-2xl font-black font-mono text-rose-500">
                        {risk?.max_drawdown_1y ? `${risk.max_drawdown_1y}%` : 'N/A'}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Deepest peak-to-trough decline over the past 12 months.
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <div className="text-xs font-semibold text-slate-400 uppercase">Beta vs Market</div>
                      <div className="mt-1 text-2xl font-black font-mono text-slate-900 dark:text-white">
                        {risk?.beta ? `${risk.beta}x` : '1.00x'}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Sensitivity to broader benchmark index fluctuations.
                      </div>
                    </div>
                  </div>

                  {risk?.risk_indicators && risk.risk_indicators.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                        Balance Sheet & Liquidity Checklist
                      </h3>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {risk.risk_indicators.map((ind) => (
                          <div key={ind.name} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 dark:text-white">{ind.name}</span>
                                <span className="rounded-sm bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 text-[10px] text-slate-500">
                                  {ind.category}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">{ind.explanation}</p>
                            </div>
                            <div className="flex items-center gap-3 self-end sm:self-center">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">{ind.value_display}</span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  ind.status === 'LOW'
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : ind.status === 'HIGH'
                                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {ind.status} RISK
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── SUB-TAB 6: AI RESEARCH ── */}
              {assetTab === 'ai_research' && (
                <div className="space-y-5">
                  <div className="flex flex-col gap-4 rounded-2xl border border-purple-500/20 bg-purple-500/5 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                        <Sparkles className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-black text-slate-900 dark:text-white">AI Research Report</h3>
                        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          Recent news, brokerage calls and how the company is doing — summarised by AI from Google News headlines and Yahoo Finance data. None of your portfolio data is used.
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {!selectedAIReport && <button
                        type="button"
                        disabled={isGeneratingAIResearch || !overview}
                        onClick={() => { void generateAIResearch(false) }}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Sparkles className={`h-4 w-4 ${isGeneratingAIResearch ? 'animate-pulse' : ''}`} />
                        {isGeneratingAIResearch ? 'Generating…' : 'Generate report'}
                      </button>}
                      {selectedAIReport && (
                        <button
                          type="button"
                          disabled={isGeneratingAIResearch || !overview}
                          onClick={() => { void generateAIResearch(true) }}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${isGeneratingAIResearch ? 'animate-spin' : ''}`} /> Refresh
                        </button>
                      )}
                    </div>
                  </div>

                  {aiResearchError && (
                    <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
                      {aiResearchError}
                    </div>
                  )}

                  {aiReports.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mr-1 text-xs font-bold text-slate-500">Previous reports</span>
                      {aiReports.map((report) => (
                        <button
                          key={report.id}
                          type="button"
                          onClick={() => setSelectedAIReportId(report.id)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${selectedAIReport?.id === report.id ? 'border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300' : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'}`}
                        >
                          {new Date(report.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                        </button>
                      ))}
                    </div>
                  )}

                  {isAIReportsLoading && !selectedAIReport && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                      Loading saved research…
                    </div>
                  )}

                  {!isAIReportsLoading && !selectedAIReport && !isGeneratingAIResearch && (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100">No saved AI report for {cleanSym} yet</p>
                      <p className="mt-1 text-xs text-slate-500">Generate one to see recent news, analyst calls and how the company is doing.</p>
                    </div>
                  )}

                  {isGeneratingAIResearch && (
                    <div aria-live="polite" className="rounded-2xl border border-purple-200 bg-white p-8 text-center text-sm text-purple-700 dark:border-purple-900 dark:bg-slate-900 dark:text-purple-300">
                      Reading the latest news and analyst data…
                    </div>
                  )}

                  {selectedAIReport && <AIResearchReportView report={selectedAIReport} />}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── VIEW 2: GLOBAL WATCHLIST MANAGER ────────────────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {globalView === 'watchlist' && (
        <div className="space-y-5">
          {/* Watchlists Switcher Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {watchlists.map((wl) => (
                <button
                  key={wl.id}
                  type="button"
                  onClick={() => setActiveWatchlistId(wl.id)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition flex items-center gap-2 ${
                    activeWatchlist?.id === wl.id
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{wl.name}</span>
                  <span className="rounded-full bg-black/10 dark:bg-white/10 px-1.5 py-0.2 text-[10px]">
                    {wl.items?.length || 0}
                  </span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setIsNewWatchlistOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:border-teal-500 hover:text-teal-600 dark:hover:text-teal-400 transition"
              >
                <Plus className="h-3 w-3" />
                <span>New List</span>
              </button>
            </div>

            {activeWatchlist && !activeWatchlist.is_default && (
              <button
                type="button"
                onClick={() => handleDeleteWatchlist(activeWatchlist.id)}
                className="text-xs text-rose-500 hover:text-rose-600 font-semibold flex items-center gap-1 self-end sm:self-auto"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete List</span>
              </button>
            )}
          </div>

          {/* Active Watchlist Items Table */}
          {activeWatchlist && activeWatchlist.items && activeWatchlist.items.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-400">
                      <th className="py-3 px-4 font-semibold">Asset / Symbol</th>
                      <th className="py-3 px-4 font-semibold text-right">LTP (₹)</th>
                      <th className="py-3 px-4 font-semibold text-right">Day Change</th>
                      <th className="py-3 px-4 font-semibold text-right">Target Price</th>
                      <th className="py-3 px-4 font-semibold">Research Status</th>
                      <th className="py-3 px-4 font-semibold">Notes</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {activeWatchlist.items.map((item) => {
                      const itemCleanSym = getCleanStockSymbol(item.symbol)
                      const isItemPositive = (item.change || 0) >= 0

                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition group cursor-pointer"
                          onClick={() => handleSelectSymbol(item.symbol)}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 font-black text-xs">
                                {itemCleanSym.slice(0, 2)}
                              </div>
                              <div>
                                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                  <span>{item.name}</span>
                                  <span className="rounded-sm bg-indigo-500/10 px-1 text-[9px] font-bold text-indigo-500">
                                    {item.asset_type}
                                  </span>
                                </div>
                                <div className="text-[11px] text-teal-600 dark:text-teal-400 font-mono">
                                  {itemCleanSym}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                            {item.current_price ? formatINR(item.current_price) : '—'}
                          </td>

                          <td className="py-3 px-4 text-right">
                            {item.change !== null && item.change !== undefined ? (
                              <span
                                className={`font-mono font-bold ${
                                  isItemPositive ? 'text-emerald-500' : 'text-rose-500'
                                }`}
                              >
                                {isItemPositive ? '+' : ''}{formatSignedPct(item.change_percent || 0)}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>

                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-white">
                            {item.target_price ? formatINR(Number(item.target_price)) : '—'}
                          </td>

                          <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                            {item.has_saved_thesis ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                <Check className="h-3 w-3" />
                                Thesis Saved
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenCreateNote(item.symbol, item.name)}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                              >
                                <Plus className="h-3 w-3" />
                                Add Thesis
                              </button>
                            )}
                          </td>

                          <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                            {item.notes || '—'}
                          </td>

                          <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleDeleteWatchlistItem(activeWatchlist.id, item.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition"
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
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center bg-white dark:bg-slate-900/50">
              <Bookmark className="mx-auto h-8 w-8 text-slate-400 mb-2" />
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">No Assets in Watchlist</h4>
              <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                Search and add stocks or ETFs from the Discover tab to keep track of target buy prices and thesis invalidation.
              </p>
              <button
                type="button"
                onClick={() => setGlobalView('discover')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-500"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Discover Stocks & ETFs</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── VIEW 3: SAVED RESEARCH & THESES ─────────────────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {globalView === 'saved_research' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['ALL', 'BULLISH', 'NEUTRAL', 'BEARISH'] as const).map((sent) => (
                <button
                  key={sent}
                  type="button"
                  onClick={() => setSavedSentimentFilter(sent)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    savedSentimentFilter === sent
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {sent === 'ALL' ? 'All Theses' : sent}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleOpenCreateNote()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 px-3.5 py-2 text-xs font-bold text-white shadow-xs self-start sm:self-auto"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Write New Thesis</span>
            </button>
          </div>

          {filteredSavedNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center bg-white dark:bg-slate-900/50">
              <FileText className="mx-auto h-8 w-8 text-slate-400 mb-2" />
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">No Research Theses Found</h4>
              <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                Capture your investment theses, fundamental growth drivers, and target price horizons.
              </p>
              <button
                type="button"
                onClick={() => handleOpenCreateNote()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Write Thesis</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSavedNotes.map((note) => {
                const noteCleanSym = getCleanStockSymbol(note.symbol)
                const isBull = note.rating === 'BULLISH'
                const isBear = note.rating === 'BEARISH'

                return (
                  <div
                    key={note.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectSymbol(note.symbol)}
                              className="font-bold text-sm text-teal-600 dark:text-teal-400 hover:underline"
                            >
                              {noteCleanSym}
                            </button>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isBull
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : isBear
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {note.rating}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">{note.company_name}</div>
                          <h4 className="mt-1 font-bold text-xs text-slate-800 dark:text-slate-200">
                            {note.title}
                          </h4>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditNote(note)}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNote(note.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line line-clamp-4">
                        {note.thesis}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
                      <div>
                        {note.target_price && (
                          <span>Target: <strong className="font-mono text-slate-900 dark:text-white">{formatINR(Number(note.target_price))}</strong></span>
                        )}
                      </div>
                      {note.horizon && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {note.horizon}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 1: ADD TO WATCHLIST ───────────────────────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {isAddToWatchlistOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Bookmark className="h-5 w-5 text-teal-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Add {cleanSym} to Watchlist
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddToWatchlistOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAddToWatchlist} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Choose Watchlist
                </label>
                <select
                  value={selectedWatchlistId || (watchlists[0]?.id ?? '')}
                  onChange={(e) => setSelectedWatchlistId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                >
                  {watchlists.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.items?.length || 0} items)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Price (₹) (Optional)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 3200"
                  value={targetPriceInput}
                  onChange={(e) => setTargetPriceInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tracking Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Buy on breakout above 50-DMA"
                  value={watchlistNotesInput}
                  onChange={(e) => setWatchlistNotesInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddToWatchlistOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 px-5 py-2 text-xs font-bold text-white shadow-sm"
                >
                  Save to Watchlist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 2: CREATE NEW WATCHLIST ───────────────────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {isNewWatchlistOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Plus className="h-5 w-5 text-teal-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">New Watchlist</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewWatchlistOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateWatchlist} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Watchlist Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. High Growth Tech, Dividend Yielders..."
                  value={newWatchlistName}
                  onChange={(e) => setNewWatchlistName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Brief note on list strategy"
                  value={newWatchlistDesc}
                  onChange={(e) => setNewWatchlistDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewWatchlistOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 px-5 py-2 text-xs font-bold text-white shadow-sm"
                >
                  Create List
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 3: CREATE / EDIT RESEARCH NOTE ─────────────────────────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {isNoteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-teal-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingNote ? 'Edit Research Thesis' : `Write Thesis for ${cleanSym || 'Asset'}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNoteModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitNote} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Thesis Sentiment *
                  </label>
                  <select
                    value={noteForm.rating}
                    onChange={(e) => setNoteForm({ ...noteForm, rating: e.target.value as any })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="BULLISH">Bullish (Buy / Accumulate)</option>
                    <option value="NEUTRAL">Neutral (Hold / Watch)</option>
                    <option value="BEARISH">Bearish (Sell / Avoid)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Target Price (₹) (Optional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="e.g. 3500"
                    value={noteForm.target_price || ''}
                    onChange={(e) => setNoteForm({ ...noteForm, target_price: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Thesis Title / Headline *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Expanding operating margins and rapid cloud deal momentum"
                  value={noteForm.title}
                  onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500 font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Investment Thesis & Key Drivers *
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Detail the rationale, growth catalysts, risk factors, moat, and exit conditions..."
                  value={noteForm.thesis}
                  onChange={(e) => setNoteForm({ ...noteForm, thesis: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500 resize-none leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Investment Horizon
                </label>
                <input
                  type="text"
                  placeholder="e.g. 6-12 Months, 3-5 Years, Short Term Swing"
                  value={noteForm.horizon || ''}
                  onChange={(e) => setNoteForm({ ...noteForm, horizon: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="mt-6 flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNoteModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 px-5 py-2 text-xs font-bold text-white shadow-sm"
                >
                  {editingNote ? 'Update Thesis' : 'Save Thesis'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
