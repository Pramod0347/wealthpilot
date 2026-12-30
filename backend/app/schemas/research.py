from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class IPOListing(BaseModel):
    id: str
    name: str
    board: Literal["mainboard", "sme"]
    status: Literal["upcoming", "open", "closed"]
    gmp: float | None = None
    gmp_percent: float | None = None
    subscription_multiple: float | None = None
    issue_price: str | None = None
    issue_size: str | None = None
    lot_size: int | None = None
    open_date: str | None = None
    close_date: str | None = None
    allotment_date: str | None = None
    listing_date: str | None = None
    updated_at: str | None = None
    source_url: str


class IPOListingsResponse(BaseModel):
    listings: list[IPOListing]
    source_name: str
    source_url: str
    fetched_at: datetime


class IPORiskAnalysisRequest(BaseModel):
    listing: IPOListing


class IPORiskAnalysis(BaseModel):
    signal: Literal["positive", "mixed", "caution", "insufficient_data"]
    risk_level: Literal["low", "moderate", "high", "unknown"]
    confidence: Literal["low", "medium", "high"]
    summary: str
    positives: list[str]
    risks: list[str]
    data_gaps: list[str]


class ResearchSearchResult(BaseModel):
    symbol: str
    display_symbol: str
    name: str
    asset_type: str = "STOCK"  # "STOCK" or "ETF"
    exchange: str = "NSE"
    sector: str | None = None
    market_cap_category: str | None = None


class CompanyOverview(BaseModel):
    symbol: str
    display_symbol: str
    name: str
    asset_type: str = "STOCK"
    exchange: str = "NSE"
    currency: str = "INR"
    sector: str | None = None
    industry: str | None = None
    website: str | None = None
    description: str | None = None
    current_price: float | None = None
    change: float | None = None
    change_percent: float | None = None
    day_high: float | None = None
    day_low: float | None = None
    fifty_two_week_high: float | None = None
    fifty_two_week_low: float | None = None
    volume: float | None = None
    avg_volume: float | None = None
    market_cap: float | None = None
    price_source: str = "Yahoo Finance"
    last_updated: str | None = None
    data_freshness_status: str = "Live / Latest Quote"
    symbol_found: bool = True


class PeerComparisonItem(BaseModel):
    symbol: str
    display_symbol: str
    name: str
    sector: str | None = None
    current_price: float | None = None
    change_percent: float | None = None
    pe_trailing: float | None = None
    price_to_book: float | None = None
    market_cap_cr: float | None = None
    roe: float | None = None
    debt_to_equity: float | None = None


class FinancialStatementRow(BaseModel):
    period: str
    period_end: str | None = None  # YYYY-MM-DD
    is_old: bool = False
    revenue: float | None = None
    operating_income: float | None = None
    net_income: float | None = None
    eps: float | None = None
    operating_cashflow: float | None = None
    free_cashflow: float | None = None


class CompanyFundamentals(BaseModel):
    symbol: str
    currency: str = "INR"
    reporting_period: str | None = None
    source: str = "Yahoo Finance"
    last_updated: str | None = None
    data_quality_notes: list[str] = []

    # Valuation Multiples
    pe_trailing: float | None = None
    pe_forward: float | None = None
    price_to_book: float | None = None
    ev_to_ebitda: float | None = None
    peg_ratio: float | None = None
    book_value: float | None = None
    market_cap: float | None = None
    market_cap_cr: float | None = None

    # Profitability & Returns
    revenue_growth_yoy: float | None = None
    earnings_growth_yoy: float | None = None
    operating_margin: float | None = None
    profit_margin: float | None = None
    gross_margin: float | None = None
    roe: float | None = None
    roce: float | None = None
    roa: float | None = None

    # Financial Health & Debt
    total_debt: float | None = None
    total_debt_cr: float | None = None
    total_cash: float | None = None
    total_cash_cr: float | None = None
    debt_to_equity: float | None = None
    debt_to_equity_ratio: float | None = None
    current_ratio: float | None = None
    quick_ratio: float | None = None
    interest_coverage: float | None = None
    operating_cashflow_cr: float | None = None
    free_cashflow_cr: float | None = None

    # Dividends & Earnings
    dividend_rate: float | None = None
    dividend_yield: float | None = None
    eps_trailing: float | None = None
    eps_forward: float | None = None
    beta: float | None = None

    # How recent the figures are
    results_to: str | None = None  # newest quarter covered, e.g. "Sep 2026"
    growth_as_of: str | None = None  # quarter end the growth figures belong to
    growth_is_old: bool = True  # also true when they can't be dated
    ratios_not_used_for: Literal["banks", "etfs"] | None = None

    # Multi-period Statements
    annual_statements: list[FinancialStatementRow] = []
    quarterly_statements: list[FinancialStatementRow] = []


# Alias for backward-compatibility
CompanyFinancialRatios = CompanyFundamentals


class CompanyTechnicals(BaseModel):
    symbol: str
    price: float | None = None
    change: float | None = None
    change_percent: float | None = None
    sma_20: float | None = None
    sma_50: float | None = None
    sma_200: float | None = None
    price_vs_sma20_pct: float | None = None
    price_vs_sma50_pct: float | None = None
    price_vs_sma200_pct: float | None = None
    rsi_14: float | None = None
    rsi_condition: str = "Neutral"  # "Overbought", "Neutral", "Oversold"
    macd: float | None = None
    macd_signal: float | None = None
    macd_histogram: float | None = None
    macd_trend: str = "Neutral"  # "Bullish Crossover", "Bearish Crossover", "Neutral"
    volume: float | None = None
    avg_volume_20d: float | None = None
    volume_ratio: float | None = None
    pivot_point: float | None = None
    support_1: float | None = None
    support_2: float | None = None
    resistance_1: float | None = None
    resistance_2: float | None = None
    trend_short_term: str = "Neutral"  # "Bullish", "Neutral", "Bearish"
    trend_long_term: str = "Neutral"
    last_updated: str | None = None


class ValuationScenario(BaseModel):
    scenario: str  # "Low target", "Average target", "High target"
    target_price: float
    implied_upside_pct: float


class CompanyValuationScenarios(BaseModel):
    symbol: str
    current_price: float | None = None
    pe_trailing: float | None = None
    price_to_book: float | None = None
    eps_trailing: float | None = None
    graham_number: float | None = None
    scenarios: list[ValuationScenario] = []
    analysts_count: int | None = None
    scenarios_note: str | None = None  # why there are no scenarios
    last_updated: str | None = None


class RiskIndicator(BaseModel):
    name: str
    category: str  # "Volatility", "Leverage", "Liquidity", "Earnings"
    status: str  # "LOW", "MODERATE", "HIGH", "NOT_AVAILABLE", "NOT_USED"
    value_display: str
    explanation: str


class CompanyRisk(BaseModel):
    symbol: str
    volatility_1y_annualized: float | None = None
    max_drawdown_1y: float | None = None
    beta: float | None = None
    debt_to_equity: float | None = None
    current_ratio: float | None = None
    leverage_risk: str = "Not available"
    liquidity_risk: str = "Not available"
    overall_risk_rating: str = "Not enough data"
    risk_indicators: list[RiskIndicator] = []
    last_updated: str | None = None


# ── Watchlist Schemas ──

class ResearchWatchlistItemBase(BaseModel):
    symbol: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=150)
    asset_type: str = Field(default="STOCK", pattern="^(STOCK|ETF)$")
    notes: str | None = None
    target_price: Decimal | None = None
    added_price: Decimal | None = None


class ResearchWatchlistItemCreate(ResearchWatchlistItemBase):
    pass


class ResearchWatchlistItemRead(ResearchWatchlistItemBase):
    id: int
    watchlist_id: int
    current_price: float | None = None
    change: float | None = None
    change_percent: float | None = None
    has_saved_thesis: bool = False
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class ResearchWatchlistBase(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = None
    is_default: bool = False


class ResearchWatchlistCreate(ResearchWatchlistBase):
    pass


class ResearchWatchlistUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = None
    is_default: bool | None = None


class ResearchWatchlistRead(ResearchWatchlistBase):
    id: int
    created_at: datetime
    updated_at: datetime
    items: list[ResearchWatchlistItemRead] = []
    model_config = ConfigDict(from_attributes=True)


# ── Saved Research Notes Schemas ──

class SavedResearchNoteBase(BaseModel):
    symbol: str = Field(min_length=1, max_length=50)
    company_name: str = Field(min_length=1, max_length=150)
    title: str = Field(min_length=1, max_length=200)
    thesis: str = Field(min_length=1)
    rating: str = Field(default="BULLISH", pattern="^(BULLISH|NEUTRAL|BEARISH)$")
    target_price: Decimal | None = None
    horizon: str | None = None


class SavedResearchNoteCreate(SavedResearchNoteBase):
    pass


class SavedResearchNoteUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    thesis: str | None = Field(default=None, min_length=1)
    rating: str | None = Field(default=None, pattern="^(BULLISH|NEUTRAL|BEARISH)$")
    target_price: Decimal | None = None
    horizon: str | None = None


class SavedResearchNoteRead(SavedResearchNoteBase):
    id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


# ── Consolidated Production Research Bundle ──

class CompanyResearchBundle(BaseModel):
    symbol: str
    overview: CompanyOverview
    fundamentals: CompanyFundamentals
    technicals: CompanyTechnicals
    valuation: CompanyValuationScenarios
    risk: CompanyRisk
    last_updated: str
    model_config = ConfigDict(from_attributes=True)


ResearchTone = Literal["positive", "neutral", "negative"]


class AIResearchPoint(BaseModel):
    """One short, sourced point (a news item or a performance fact)."""

    title: str = Field(min_length=1, max_length=140)
    detail: str = Field(min_length=1, max_length=400)
    tone: ResearchTone = "neutral"
    source_ids: list[str] = Field(default_factory=list, max_length=4)


class AIResearchClaim(BaseModel):
    """A one-line strength, risk or thing to watch, with where it came from."""

    text: str = Field(min_length=1, max_length=240)
    source_ids: list[str] = Field(default_factory=list, max_length=4)


class AISectionNotes(BaseModel):
    """One plain-English line for each set of figures. None when the AI had nothing sound to say."""

    valuation: str | None = Field(default=None, max_length=300)
    health: str | None = Field(default=None, max_length=300)
    risk: str | None = Field(default=None, max_length=300)
    chart: str | None = Field(default=None, max_length=300)


class AIAnalystCall(BaseModel):
    """A brokerage/analyst call found in a cited headline."""

    broker: str = Field(min_length=1, max_length=80)
    call: Literal["buy", "hold", "sell"]
    target_price: float | None = None
    source_id: str


class AIResearchContent(BaseModel):
    stance: Literal["bullish", "neutral", "bearish"] = "neutral"
    headline: str = Field(min_length=1, max_length=200)
    performance: list[AIResearchPoint] = Field(default_factory=list, max_length=3)
    news: list[AIResearchPoint] = Field(default_factory=list, max_length=4)
    analyst_calls: list[AIAnalystCall] = Field(default_factory=list, max_length=6)
    # Reports saved before Dec 2026 have plain strings here and none of the fields below.
    bull_points: list[str | AIResearchClaim] = Field(default_factory=list, max_length=3)
    bear_points: list[str | AIResearchClaim] = Field(default_factory=list, max_length=3)
    summary: str | None = Field(default=None, max_length=800)
    watch_next: list[AIResearchClaim] = Field(default_factory=list, max_length=3)
    section_notes: AISectionNotes = Field(default_factory=AISectionNotes)


class AIResearchSource(BaseModel):
    id: str
    name: str
    title: str | None = None
    data_as_of: str | None = None
    url: str | None = None


class AnalystConsensus(BaseModel):
    """Analyst consensus straight from the market data provider (not AI-generated)."""

    rating: str | None = None
    analysts_count: int | None = None
    target_mean: float | None = None
    target_high: float | None = None
    target_low: float | None = None
    current_price: float | None = None
    upside_pct: float | None = None


class AIResearchChanges(BaseModel):
    """Worked out by the app, not the AI."""

    since: str  # e.g. "18 Dec 2026"
    items: list[str] = []


class AIResearchReportRead(BaseModel):
    id: int
    symbol: str
    company_name: str
    asset_type: str
    model_id: str
    prompt_version: str
    created_at: datetime
    evidence_as_of: str
    evidence_sources: list[AIResearchSource]
    consensus: AnalystConsensus | None = None
    report: AIResearchContent
    data_gaps: list[str] = []
    changes: AIResearchChanges | None = None
    headline_count: int = 0
    results_to: str | None = None
    cached: bool = False
    model_config = ConfigDict(from_attributes=True)


# ── Research Home Page Schemas ──

class MarketIndexItem(BaseModel):
    name: str
    symbol: str
    price: float | None = None
    change: float | None = None
    change_pct: float | None = None
    currency: str = "INR"
    matching_etf: str | None = None
    status: str = "Market Open"


class MarketMoverItem(BaseModel):
    symbol: str
    display_symbol: str
    name: str
    sector: str | None = None
    price: float | None = None
    change: float | None = None
    change_pct: float | None = None
    volume_display: str | None = None


class MarketNewsItem(BaseModel):
    id: str
    title: str
    summary: str
    source: str
    published_at: str
    category: str
    sentiment: str  # "BULLISH", "NEUTRAL", "BEARISH"
    related_symbols: list[str] = []
    url: str | None = None


class MarketMoveReason(BaseModel):
    text: str
    source_ids: list[str] = []


class MarketMoveExplainer(BaseModel):
    direction: str  # "UP", "DOWN", "FLAT", "UNKNOWN"
    headline: str
    summary: str
    reasons: list[MarketMoveReason] = []
    index_moves: list[str] = []
    generated_by: str  # "AI" or "HEADLINES"


class MarketNewsFeed(BaseModel):
    explainer: MarketMoveExplainer | None = None
    items: list[MarketNewsItem] = []
    last_updated: str


class AIMarketPulse(BaseModel):
    sentiment: str  # "MILDLY BULLISH", "NEUTRAL", "CAUTIOUS"
    headline: str
    summary: str
    key_drivers: list[str] = []
    last_updated: str


class ResearchHomeData(BaseModel):
    indices: list[MarketIndexItem] = []
    top_gainers: list[MarketMoverItem] = []
    top_losers: list[MarketMoverItem] = []
    most_active: list[MarketMoverItem] = []
    ai_pulse: AIMarketPulse
    latest_news: list[MarketNewsItem] = []
    last_updated: str
