from __future__ import annotations

import logging
import math
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.ist import format_ist, ist_day
from app.models.research import ResearchWatchlist, ResearchWatchlistItem, SavedResearchNote
from app.schemas.research import (
    AIMarketPulse,
    AnalystConsensus,
    CompanyFundamentals,
    CompanyOverview,
    CompanyResearchBundle,
    CompanyRisk,
    CompanyTechnicals,
    CompanyValuationScenarios,
    FinancialStatementRow,
    MarketIndexItem,
    MarketMoverItem,
    PeerComparisonItem,
    ResearchHomeData,
    ResearchSearchResult,
    ResearchWatchlistCreate,
    ResearchWatchlistItemCreate,
    ResearchWatchlistItemRead,
    ResearchWatchlistRead,
    ResearchWatchlistUpdate,
    RiskIndicator,
    SavedResearchNoteCreate,
    SavedResearchNoteRead,
    SavedResearchNoteUpdate,
    ValuationScenario,
)
from app.services.market_price_service import _load_yfinance
from app.services.price_history_service import fetch_price_history
from app.services.quote_change import closes_by_day, has_gap, last_change

logger = logging.getLogger(__name__)

# ── Top Indian Equities & Major ETFs Catalog ─────────────────────────────────────
INDIAN_MARKET_CATALOG: list[dict[str, Any]] = [
    # Top ETFs
    {"symbol": "NIFTYBEES.NS", "display": "NIFTYBEES", "name": "Nippon India Nifty 50 BeES ETF", "type": "ETF", "sector": "Index ETF", "cap": "ETF"},
    {"symbol": "BANKBEES.NS", "display": "BANKBEES", "name": "Nippon India Nifty Bank BeES ETF", "type": "ETF", "sector": "Banking ETF", "cap": "ETF"},
    {"symbol": "GOLDBEES.NS", "display": "GOLDBEES", "name": "Nippon India Gold BeES ETF", "type": "ETF", "sector": "Precious Metals ETF", "cap": "ETF"},
    {"symbol": "SILVERBEES.NS", "display": "SILVERBEES", "name": "Nippon India Silver BeES ETF", "type": "ETF", "sector": "Precious Metals ETF", "cap": "ETF"},
    {"symbol": "ITBEES.NS", "display": "ITBEES", "name": "Nippon India Nifty IT BeES ETF", "type": "ETF", "sector": "Technology ETF", "cap": "ETF"},
    {"symbol": "JUNIORBEES.NS", "display": "JUNIORBEES", "name": "Nippon India Nifty Next 50 BeES ETF", "type": "ETF", "sector": "Index ETF", "cap": "ETF"},
    {"symbol": "MON100.NS", "display": "MON100", "name": "Motilal Oswal Nasdaq 100 ETF", "type": "ETF", "sector": "Global Tech ETF", "cap": "ETF"},
    {"symbol": "CPSEETF.NS", "display": "CPSEETF", "name": "CPSE ETF (PSU Maharatnas)", "type": "ETF", "sector": "Public Sector ETF", "cap": "ETF"},
    {"symbol": "AUTOBEES.NS", "display": "AUTOBEES", "name": "Nippon India Nifty Auto BeES ETF", "type": "ETF", "sector": "Automobile ETF", "cap": "ETF"},
    {"symbol": "PHARMABEES.NS", "display": "PHARMABEES", "name": "Nippon India Nifty Pharma BeES ETF", "type": "ETF", "sector": "Healthcare ETF", "cap": "ETF"},
    {"symbol": "BHARAT22.NS", "display": "BHARAT22", "name": "ICICI Prudential Bharat 22 ETF", "type": "ETF", "sector": "Public Sector ETF", "cap": "ETF"},
    {"symbol": "MAFANG.NS", "display": "MAFANG", "name": "Mirae Asset NYSE FANG+ ETF", "type": "ETF", "sector": "Global Tech ETF", "cap": "ETF"},

    # NIFTY 50 & High-Cap Bluechips
    {"symbol": "RELIANCE.NS", "display": "RELIANCE", "name": "Reliance Industries Limited", "type": "STOCK", "sector": "Energy & Retail", "cap": "Large Cap"},
    {"symbol": "TCS.NS", "display": "TCS", "name": "Tata Consultancy Services Ltd", "type": "STOCK", "sector": "Information Technology", "cap": "Large Cap"},
    {"symbol": "HDFCBANK.NS", "display": "HDFCBANK", "name": "HDFC Bank Limited", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},
    {"symbol": "INFY.NS", "display": "INFY", "name": "Infosys Limited", "type": "STOCK", "sector": "Information Technology", "cap": "Large Cap"},
    {"symbol": "ICICIBANK.NS", "display": "ICICIBANK", "name": "ICICI Bank Limited", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},
    {"symbol": "BHARTIARTL.NS", "display": "BHARTIARTL", "name": "Bharti Airtel Limited", "type": "STOCK", "sector": "Telecommunications", "cap": "Large Cap"},
    {"symbol": "SBIN.NS", "display": "SBIN", "name": "State Bank of India", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},
    {"symbol": "ITC.NS", "display": "ITC", "name": "ITC Limited", "type": "STOCK", "sector": "FMCG", "cap": "Large Cap"},
    {"symbol": "LICI.NS", "display": "LICI", "name": "Life Insurance Corporation of India", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},
    {"symbol": "HINDUNILVR.NS", "display": "HINDUNILVR", "name": "Hindustan Unilever Limited", "type": "STOCK", "sector": "FMCG", "cap": "Large Cap"},
    {"symbol": "LT.NS", "display": "LT", "name": "Larsen & Toubro Limited", "type": "STOCK", "sector": "Engineering & Infrastructure", "cap": "Large Cap"},
    {"symbol": "BAJFINANCE.NS", "display": "BAJFINANCE", "name": "Bajaj Finance Limited", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},
    {"symbol": "HCLTECH.NS", "display": "HCLTECH", "name": "HCL Technologies Limited", "type": "STOCK", "sector": "Information Technology", "cap": "Large Cap"},
    {"symbol": "MARUTI.NS", "display": "MARUTI", "name": "Maruti Suzuki India Limited", "type": "STOCK", "sector": "Automobile", "cap": "Large Cap"},
    {"symbol": "SUNPHARMA.NS", "display": "SUNPHARMA", "name": "Sun Pharmaceutical Industries Ltd", "type": "STOCK", "sector": "Healthcare", "cap": "Large Cap"},
    {"symbol": "TMPV.NS", "display": "TMPV", "name": "Tata Motors Passenger Vehicles Limited", "type": "STOCK", "sector": "Automobile", "cap": "Large Cap"},
    {"symbol": "NTPC.NS", "display": "NTPC", "name": "NTPC Limited", "type": "STOCK", "sector": "Energy & Power", "cap": "Large Cap"},
    {"symbol": "AXISBANK.NS", "display": "AXISBANK", "name": "Axis Bank Limited", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},
    {"symbol": "KOTAKBANK.NS", "display": "KOTAKBANK", "name": "Kotak Mahindra Bank Ltd", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},
    {"symbol": "TITAN.NS", "display": "TITAN", "name": "Titan Company Limited", "type": "STOCK", "sector": "Consumer Discretionary", "cap": "Large Cap"},
    {"symbol": "ONGC.NS", "display": "ONGC", "name": "Oil and Natural Gas Corporation", "type": "STOCK", "sector": "Energy & Power", "cap": "Large Cap"},
    {"symbol": "ADANIENT.NS", "display": "ADANIENT", "name": "Adani Enterprises Limited", "type": "STOCK", "sector": "Metals & Mining", "cap": "Large Cap"},
    {"symbol": "POWERGRID.NS", "display": "POWERGRID", "name": "Power Grid Corporation of India", "type": "STOCK", "sector": "Energy & Power", "cap": "Large Cap"},
    {"symbol": "ULTRACEMCO.NS", "display": "ULTRACEMCO", "name": "UltraTech Cement Limited", "type": "STOCK", "sector": "Cement", "cap": "Large Cap"},
    {"symbol": "WIPRO.NS", "display": "WIPRO", "name": "Wipro Limited", "type": "STOCK", "sector": "Information Technology", "cap": "Large Cap"},
    {"symbol": "COALINDIA.NS", "display": "COALINDIA", "name": "Coal India Limited", "type": "STOCK", "sector": "Energy & Mining", "cap": "Large Cap"},
    {"symbol": "BAJAJFINSV.NS", "display": "BAJAJFINSV", "name": "Bajaj Finserv Limited", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},
    {"symbol": "TATASTEEL.NS", "display": "TATASTEEL", "name": "Tata Steel Limited", "type": "STOCK", "sector": "Metals & Mining", "cap": "Large Cap"},
    {"symbol": "ASIANPAINT.NS", "display": "ASIANPAINT", "name": "Asian Paints Limited", "type": "STOCK", "sector": "Paints & Chemicals", "cap": "Large Cap"},
    {"symbol": "M&M.NS", "display": "M&M", "name": "Mahindra & Mahindra Limited", "type": "STOCK", "sector": "Automobile", "cap": "Large Cap"},
    {"symbol": "JSWSTEEL.NS", "display": "JSWSTEEL", "name": "JSW Steel Limited", "type": "STOCK", "sector": "Metals & Mining", "cap": "Large Cap"},
    {"symbol": "NESTLEIND.NS", "display": "NESTLEIND", "name": "Nestle India Limited", "type": "STOCK", "sector": "FMCG", "cap": "Large Cap"},
    {"symbol": "GRASIM.NS", "display": "GRASIM", "name": "Grasim Industries Limited", "type": "STOCK", "sector": "Chemicals & Cement", "cap": "Large Cap"},
    {"symbol": "TECHM.NS", "display": "TECHM", "name": "Tech Mahindra Limited", "type": "STOCK", "sector": "Information Technology", "cap": "Large Cap"},
    {"symbol": "CIPLA.NS", "display": "CIPLA", "name": "Cipla Limited", "type": "STOCK", "sector": "Healthcare", "cap": "Large Cap"},
    {"symbol": "BPCL.NS", "display": "BPCL", "name": "Bharat Petroleum Corporation Ltd", "type": "STOCK", "sector": "Energy & Power", "cap": "Large Cap"},
    {"symbol": "DRREDDY.NS", "display": "DRREDDY", "name": "Dr. Reddy's Laboratories Ltd", "type": "STOCK", "sector": "Healthcare", "cap": "Large Cap"},
    {"symbol": "EICHERMOT.NS", "display": "EICHERMOT", "name": "Eicher Motors Limited", "type": "STOCK", "sector": "Automobile", "cap": "Large Cap"},
    {"symbol": "BRITANNIA.NS", "display": "BRITANNIA", "name": "Britannia Industries Limited", "type": "STOCK", "sector": "FMCG", "cap": "Large Cap"},
    {"symbol": "TATACONSUM.NS", "display": "TATACONSUM", "name": "Tata Consumer Products Limited", "type": "STOCK", "sector": "FMCG", "cap": "Large Cap"},
    {"symbol": "DIVISLAB.NS", "display": "DIVISLAB", "name": "Divi's Laboratories Limited", "type": "STOCK", "sector": "Healthcare", "cap": "Large Cap"},
    {"symbol": "HINDALCO.NS", "display": "HINDALCO", "name": "Hindalco Industries Limited", "type": "STOCK", "sector": "Metals & Mining", "cap": "Large Cap"},
    {"symbol": "INDUSINDBK.NS", "display": "INDUSINDBK", "name": "IndusInd Bank Limited", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},

    # High-Growth & Popular Midcaps
    {"symbol": "ETERNAL.NS", "display": "ETERNAL", "name": "Eternal Limited (Zomato, Blinkit)", "type": "STOCK", "sector": "Consumer Tech", "cap": "Large Cap"},
    {"symbol": "JIOFIN.NS", "display": "JIOFIN", "name": "Jio Financial Services Limited", "type": "STOCK", "sector": "Financial Services", "cap": "Large Cap"},
    {"symbol": "TRENT.NS", "display": "TRENT", "name": "Trent Limited (Zudio, Westside)", "type": "STOCK", "sector": "Consumer Discretionary", "cap": "Large Cap"},
    {"symbol": "BEL.NS", "display": "BEL", "name": "Bharat Electronics Limited", "type": "STOCK", "sector": "Aerospace & Defence", "cap": "Large Cap"},
    {"symbol": "HAL.NS", "display": "HAL", "name": "Hindustan Aeronautics Limited", "type": "STOCK", "sector": "Aerospace & Defence", "cap": "Large Cap"},
    {"symbol": "IRCTC.NS", "display": "IRCTC", "name": "Indian Railway Catering and Tourism Corp", "type": "STOCK", "sector": "Railways & Tourism", "cap": "Mid Cap"},
    {"symbol": "RVNL.NS", "display": "RVNL", "name": "Rail Vikas Nigam Limited", "type": "STOCK", "sector": "Engineering & Infrastructure", "cap": "Mid Cap"},
    {"symbol": "SUZLON.NS", "display": "SUZLON", "name": "Suzlon Energy Limited", "type": "STOCK", "sector": "Energy & Power", "cap": "Mid Cap"},
    {"symbol": "PERSISTENT.NS", "display": "PERSISTENT", "name": "Persistent Systems Limited", "type": "STOCK", "sector": "Information Technology", "cap": "Mid Cap"},
    {"symbol": "COFORGE.NS", "display": "COFORGE", "name": "Coforge Limited", "type": "STOCK", "sector": "Information Technology", "cap": "Mid Cap"},
    {"symbol": "CDSL.NS", "display": "CDSL", "name": "Central Depository Services (India) Ltd", "type": "STOCK", "sector": "Financial Services", "cap": "Mid Cap"},
    {"symbol": "BSE.NS", "display": "BSE", "name": "BSE Limited", "type": "STOCK", "sector": "Financial Services", "cap": "Mid Cap"},
    {"symbol": "VBL.NS", "display": "VBL", "name": "Varun Beverages Limited (PepsiCo)", "type": "STOCK", "sector": "FMCG", "cap": "Large Cap"},
    {"symbol": "AMBUJACEM.NS", "display": "AMBUJACEM", "name": "Ambuja Cements Limited", "type": "STOCK", "sector": "Cement", "cap": "Large Cap"},
    {"symbol": "POLYCAB.NS", "display": "POLYCAB", "name": "Polycab India Limited", "type": "STOCK", "sector": "Consumer Electricals", "cap": "Large Cap"},
    {"symbol": "DIXON.NS", "display": "DIXON", "name": "Dixon Technologies (India) Ltd", "type": "STOCK", "sector": "Consumer Electricals", "cap": "Mid Cap"},
    {"symbol": "PAYTM.NS", "display": "PAYTM", "name": "One 97 Communications (Paytm)", "type": "STOCK", "sector": "Financial Services", "cap": "Mid Cap"},
    {"symbol": "NYKAA.NS", "display": "NYKAA", "name": "FSN E-Commerce Ventures (Nykaa)", "type": "STOCK", "sector": "Consumer Tech", "cap": "Mid Cap"},
    {"symbol": "SWIGGY.NS", "display": "SWIGGY", "name": "Swiggy Limited (Instamart)", "type": "STOCK", "sector": "Consumer Tech", "cap": "Large Cap"},
    {"symbol": "JPL.NS", "display": "JPL", "name": "Jio Platforms Limited", "type": "STOCK", "sector": "Telecommunications", "cap": "Large Cap"},
]

# Quick in-memory cache
_OVERVIEW_CACHE: dict[str, tuple[datetime, CompanyOverview]] = {}
_FUNDAMENTALS_CACHE: dict[str, tuple[datetime, CompanyFundamentals]] = {}
QUOTE_CACHE_TTL_SECONDS = 60
FUNDAMENTALS_CACHE_TTL_SECONDS = 6 * 60 * 60
_INFO_CACHE: dict[str, tuple[datetime, dict[str, Any]]] = {}

# Results normally arrive 45-60 days after the next quarter ends; past these ages they are out of date.
OLD_QUARTER_DAYS = 150
OLD_YEAR_DAYS = 487  # 16 months
MIN_ANALYSTS = 3


def _catalog_entry(symbol: str) -> dict[str, Any] | None:
    return next((item for item in INDIAN_MARKET_CATALOG if item["symbol"] == symbol), None)


def _company_info(symbol: str, *, force_refresh: bool = False) -> dict[str, Any]:
    """Yahoo's company record, shared for a minute so one page load doesn't fetch it repeatedly."""
    now = datetime.now(timezone.utc)
    cached = _INFO_CACHE.get(symbol)
    if not force_refresh and cached and (now - cached[0]).total_seconds() < QUOTE_CACHE_TTL_SECONDS:
        return cached[1]
    info = _load_yfinance().Ticker(symbol).info or {}
    _INFO_CACHE[symbol] = (now, info)
    return info


def _asset_type(symbol: str, info: dict[str, Any]) -> str:
    """Yahoo labels Indian ETFs as ordinary equity, so the name decides for uncatalogued symbols."""
    entry = _catalog_entry(symbol)
    if entry:
        return entry["type"]
    name = f"{info.get('longName') or ''} {info.get('shortName') or ''}"
    is_etf = info.get("quoteType") == "ETF" or re.search(r"\bETF\b|BEES", name, re.IGNORECASE)
    return "ETF" if is_etf or re.search(r"ETF$|BEES", clean_display_symbol(symbol)) else "STOCK"


def _ratios_not_used_for(symbol: str, info: dict[str, Any]) -> str | None:
    """Debt and liquidity ratios say nothing about banks (deposits are debt) or ETFs."""
    if _asset_type(symbol, info) == "ETF":
        return "etfs"
    return "banks" if str(info.get("industry") or "").startswith("Banks") else None


def _is_old(period_end: date, *, quarterly: bool, today: date) -> bool:
    return (today - period_end).days > (OLD_QUARTER_DAYS if quarterly else OLD_YEAR_DAYS)


def _column_date(column: Any) -> date | None:
    return column.date() if hasattr(column, "date") else None


def normalize_symbol(symbol: str) -> str:
    s = symbol.strip().upper()
    if not (s.endswith(".NS") or s.endswith(".BO")):
        return f"{s}.NS"
    return s


def clean_display_symbol(symbol: str) -> str:
    return symbol.replace(".NS", "").replace(".BO", "").strip().upper()


def search_symbols(query: str, asset_type: str = "ALL") -> list[ResearchSearchResult]:
    """Fast search across Indian stocks and ETFs catalog, with wildcard matching."""
    q = query.strip().upper()
    type_filter = asset_type.strip().upper()

    results: list[ResearchSearchResult] = []
    seen: set[str] = set()

    for item in INDIAN_MARKET_CATALOG:
        if type_filter != "ALL" and item["type"] != type_filter:
            continue

        symbol_match = q in item["display"] or q in item["symbol"]
        name_match = q in item["name"].upper()
        sector_match = q in item["sector"].upper()

        if not q or symbol_match or name_match or sector_match:
            seen.add(item["symbol"])
            results.append(
                ResearchSearchResult(
                    symbol=item["symbol"],
                    display_symbol=item["display"],
                    name=item["name"],
                    asset_type=item["type"],
                    exchange="NSE",
                    sector=item["sector"],
                    market_cap_category=item["cap"],
                )
            )

    if q and q not in seen:
        clean_sym = clean_display_symbol(q)
        normalized = normalize_symbol(clean_sym)
        is_etf = "BEES" in clean_sym or "ETF" in clean_sym
        results.insert(
            0,
            ResearchSearchResult(
                symbol=normalized,
                display_symbol=clean_sym,
                name=f"{clean_sym} on NSE",
                asset_type="ETF" if is_etf else "STOCK",
                exchange="NSE",
                sector="Equity Market",
                market_cap_category="NSE Listed",
            ),
        )

    return results[:30]


def get_company_overview(symbol: str, force_refresh: bool = False) -> CompanyOverview:
    """Fetches real-time company overview, LTP, market cap, and business description."""
    norm_symbol = normalize_symbol(symbol)
    now = datetime.now(timezone.utc)

    if not force_refresh and norm_symbol in _OVERVIEW_CACHE:
        cached_time, cached_overview = _OVERVIEW_CACHE[norm_symbol]
        if (now - cached_time).total_seconds() < QUOTE_CACHE_TTL_SECONDS:
            return cached_overview

    display_sym = clean_display_symbol(norm_symbol)
    catalog_entry = next((item for item in INDIAN_MARKET_CATALOG if item["symbol"] == norm_symbol), None)

    name = catalog_entry["name"] if catalog_entry else display_sym
    sector = catalog_entry["sector"] if catalog_entry else None
    asset_type = catalog_entry["type"] if catalog_entry else ("ETF" if "BEES" in display_sym else "STOCK")

    try:
        info = _company_info(norm_symbol, force_refresh=force_refresh)
        asset_type = _asset_type(norm_symbol, info)

        price = info.get("currentPrice") or info.get("regularMarketPrice") or info.get("previousClose")
        prev_close = info.get("regularMarketPreviousClose") or info.get("previousClose") or price
        change = None
        change_pct = None

        if price and prev_close:
            change = round(float(price) - float(prev_close), 2)
            if prev_close > 0:
                change_pct = round((change / float(prev_close)) * 100, 2)

        overview = CompanyOverview(
            symbol=norm_symbol,
            display_symbol=display_sym,
            name=info.get("longName") or info.get("shortName") or name,
            asset_type=asset_type,
            exchange="NSE",
            currency=info.get("currency") or "INR",
            sector=info.get("sector") or sector,
            industry=info.get("industry"),
            website=info.get("website"),
            description=info.get("longBusinessSummary"),
            current_price=float(price) if price else None,
            change=change,
            change_percent=change_pct,
            day_high=float(info.get("dayHigh")) if info.get("dayHigh") else None,
            day_low=float(info.get("dayLow")) if info.get("dayLow") else None,
            fifty_two_week_high=float(info.get("fiftyTwoWeekHigh")) if info.get("fiftyTwoWeekHigh") else None,
            fifty_two_week_low=float(info.get("fiftyTwoWeekLow")) if info.get("fiftyTwoWeekLow") else None,
            volume=float(info.get("volume") or info.get("regularMarketVolume") or 0) or None,
            avg_volume=float(info.get("averageVolume") or 0) or None,
            market_cap=float(info.get("marketCap")) if info.get("marketCap") else None,
            price_source="Yahoo Finance",
            last_updated=format_ist(now),
            data_freshness_status="Latest available quote; provider data may be delayed",
            symbol_found=bool(price) or catalog_entry is not None,
        )

        _OVERVIEW_CACHE[norm_symbol] = (now, overview)
        return overview

    except Exception as exc:
        logger.warning(f"Failed to fetch live overview for {norm_symbol}: {exc}")
        fallback = CompanyOverview(
            symbol=norm_symbol,
            display_symbol=display_sym,
            name=name,
            asset_type=asset_type,
            exchange="NSE",
            currency="INR",
            sector=sector,
            description=f"{name} listed on the National Stock Exchange of India (NSE).",
            price_source="NSE Catalog Reference",
            last_updated=format_ist(now),
            data_freshness_status="Offline Catalog Fallback",
        )
        return fallback


def _to_float(val: Any) -> float | None:
    if val is None or val == "N/A" or val == "None":
        return None
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return round(f, 4)
    except Exception:
        return None


def _revenue(statement: Any, column: Any) -> float | None:
    """Yahoo leaves out "Total Revenue" for many Indian companies but still has "Operating Revenue"."""
    for name in ("Total Revenue", "Operating Revenue"):
        value = _to_float(statement.loc[name].get(column)) if name in statement.index else None
        if value is not None:
            return value
    return None


def _to_pct(val: Any) -> float | None:
    """Yahoo sends these as ratios: 0.1233 is 12.33%, and 2.5 is 250%."""
    f = _to_float(val)
    return None if f is None else round(f * 100, 2)


def get_company_fundamentals(symbol: str) -> CompanyFundamentals:
    """
    Fetches fundamentals, statements, and financial ratios from Yahoo Finance.
    Validates dividend yield, scales debt/cash in Crores, and calculates ROE/ROCE.
    """
    norm_symbol = normalize_symbol(symbol)
    now = datetime.now(timezone.utc)

    if norm_symbol in _FUNDAMENTALS_CACHE:
        cached_time, cached_data = _FUNDAMENTALS_CACHE[norm_symbol]
        if (now - cached_time).total_seconds() < FUNDAMENTALS_CACHE_TTL_SECONDS:
            return cached_data

    today = ist_day(now)

    try:
        ticker = _load_yfinance().Ticker(norm_symbol)
        info = _company_info(norm_symbol)

        # ── 1. Validate Dividend Yield & Rate ────────────────────────────
        current_price = _to_float(info.get("currentPrice") or info.get("regularMarketPrice"))
        div_rate = _to_float(info.get("dividendRate"))
        raw_div_yield = _to_float(info.get("dividendYield"))

        dividend_yield = None
        if div_rate is not None and current_price and current_price > 0:
            # Direct math verification: Dividend Per Share / Share Price
            dividend_yield = round((div_rate / current_price) * 100, 2)
        elif raw_div_yield is not None:
            # In yfinance, dividendYield for Indian stocks is typically already a % (e.g. 1.9 = 1.9%)
            if raw_div_yield < 0.20:
                dividend_yield = round(raw_div_yield * 100, 2)
            elif raw_div_yield <= 25.0:
                dividend_yield = round(raw_div_yield, 2)

        # ── 2. Units Check for Large Figures (INR vs Crores) ────────────
        # 1 Crore = 10,000,000 INR (1e7)
        raw_market_cap = _to_float(info.get("marketCap"))
        market_cap_cr = round(raw_market_cap / 1e7, 2) if raw_market_cap else None

        raw_total_debt = _to_float(info.get("totalDebt"))
        total_debt_cr = round(raw_total_debt / 1e7, 2) if raw_total_debt else None

        raw_total_cash = _to_float(info.get("totalCash"))
        total_cash_cr = round(raw_total_cash / 1e7, 2) if raw_total_cash else None

        # Debt to Equity
        raw_de = _to_float(info.get("debtToEquity"))
        de_ratio = None
        de_pct = None
        if raw_de is not None:
            # yfinance reports debtToEquity as a percentage (e.g. 46.28)
            de_pct = round(raw_de, 2)
            de_ratio = round(raw_de / 100, 2)

        # ── 3. Parse Financial Statements (Annual & Quarterly) ───────────
        annual_rows: list[FinancialStatementRow] = []
        quarterly_rows: list[FinancialStatementRow] = []

        fin = getattr(ticker, "financials", None)
        bs = getattr(ticker, "balance_sheet", None)
        cf = getattr(ticker, "cashflow", None)

        calc_roe = None
        calc_roce = None
        calc_roa = None
        calc_ocf_cr = None
        calc_fcf_cr = None
        reporting_period_str = "Latest Disclosed Period"

        if fin is not None and not fin.empty:
            reporting_period_str = f"FY {fin.columns[0].strftime('%Y')}" if hasattr(fin.columns[0], 'strftime') else "FY Disclosures"
            for col in fin.columns[:4]:
                col_name = col.strftime("%Y") if hasattr(col, "strftime") else str(col)[:4]
                rev = _revenue(fin, col)
                ebit = _to_float(fin.loc["EBIT"].get(col) if "EBIT" in fin.index else None)
                net_inc = _to_float(fin.loc["Net Income"].get(col) if "Net Income" in fin.index else None)
                diluted_eps = _to_float(fin.loc["Diluted EPS"].get(col) if "Diluted EPS" in fin.index else None)

                end = _column_date(col)
                annual_rows.append(
                    FinancialStatementRow(
                        period=f"FY {col_name}",
                        period_end=end.isoformat() if end else None,
                        is_old=bool(end and _is_old(end, quarterly=False, today=today)),
                        revenue=round(rev / 1e7, 2) if rev else None,
                        operating_income=round(ebit / 1e7, 2) if ebit else None,
                        net_income=round(net_inc / 1e7, 2) if net_inc else None,
                        eps=diluted_eps,
                    )
                )

            # Compute ROE & ROCE from audited latest columns if missing from info
            latest_col = fin.columns[0]
            latest_net_inc = _to_float(fin.loc["Net Income"].get(latest_col) if "Net Income" in fin.index else None)
            latest_ebit = _to_float(fin.loc["EBIT"].get(latest_col) if "EBIT" in fin.index else None)

            if bs is not None and not bs.empty:
                latest_equity = _to_float(bs.loc["Common Stock Equity"].get(latest_col) if "Common Stock Equity" in bs.index else None)
                latest_debt = _to_float(bs.loc["Total Debt"].get(latest_col) if "Total Debt" in bs.index else None)
                latest_assets = _to_float(bs.loc["Total Assets"].get(latest_col) if "Total Assets" in bs.index else None)

                if latest_net_inc and latest_equity and latest_equity > 0:
                    calc_roe = round((latest_net_inc / latest_equity) * 100, 2)
                if latest_ebit and latest_equity and (latest_equity + (latest_debt or 0)) > 0:
                    calc_roce = round((latest_ebit / (latest_equity + (latest_debt or 0))) * 100, 2)
                if latest_net_inc and latest_assets and latest_assets > 0:
                    calc_roa = round((latest_net_inc / latest_assets) * 100, 2)

        # Cashflow rows
        if cf is not None and not cf.empty:
            latest_cf_col = cf.columns[0]
            latest_ocf = _to_float(cf.loc["Operating Cash Flow"].get(latest_cf_col) if "Operating Cash Flow" in cf.index else None)
            latest_fcf = _to_float(cf.loc["Free Cash Flow"].get(latest_cf_col) if "Free Cash Flow" in cf.index else None)
            if latest_ocf:
                calc_ocf_cr = round(latest_ocf / 1e7, 2)
            if latest_fcf:
                calc_fcf_cr = round(latest_fcf / 1e7, 2)

        # Quarterly financials
        q_fin = getattr(ticker, "quarterly_financials", None)
        if q_fin is not None and not q_fin.empty:
            for col in q_fin.columns[:4]:
                col_name = col.strftime("%b %Y") if hasattr(col, "strftime") else str(col)[:7]
                rev = _revenue(q_fin, col)
                ebit = _to_float(q_fin.loc["EBIT"].get(col) if "EBIT" in q_fin.index else None)
                net_inc = _to_float(q_fin.loc["Net Income"].get(col) if "Net Income" in q_fin.index else None)

                if rev is None and net_inc is None:
                    continue  # Yahoo sometimes lists a quarter with no figures
                end = _column_date(col)
                quarterly_rows.append(
                    FinancialStatementRow(
                        period=col_name,
                        period_end=end.isoformat() if end else None,
                        is_old=bool(end and _is_old(end, quarterly=True, today=today)),
                        revenue=round(rev / 1e7, 2) if rev else None,
                        operating_income=round(ebit / 1e7, 2) if ebit else None,
                        net_income=round(net_inc / 1e7, 2) if net_inc else None,
                    )
                )

        # ── 4. How recent the figures are ────────────────────────────────
        # Growth and trailing ratios are "as of" the provider's most recent quarter, which can be
        # newer than the last quarter it has statements for (HDFC Bank, for example).
        most_recent = _to_float(info.get("mostRecentQuarter"))
        growth_end = datetime.fromtimestamp(most_recent, timezone.utc).date() if most_recent else None
        statement_ends = [date.fromisoformat(row.period_end) for row in quarterly_rows if row.period_end]
        newest_end = max([*statement_ends, *([growth_end] if growth_end else [])], default=None)

        # ── 5. Data Quality Notes ────────────────────────────────────────
        quality_notes = [
            "Debt, cash and market value are in ₹ crore.",
            "Dividend yield is the yearly dividend divided by the current price.",
            "Figures come from Yahoo Finance and can be late or incomplete for Indian companies.",
        ]

        fundamentals = CompanyFundamentals(
            symbol=norm_symbol,
            currency="INR",
            reporting_period=reporting_period_str,
            source="Yahoo Finance",
            last_updated=format_ist(now),
            data_quality_notes=quality_notes,
            # Valuation
            pe_trailing=_to_float(info.get("trailingPE")),
            pe_forward=_to_float(info.get("forwardPE")),
            price_to_book=_to_float(info.get("priceToBook")),
            ev_to_ebitda=_to_float(info.get("enterpriseToEbitda")),
            peg_ratio=_to_float(info.get("pegRatio")),
            book_value=_to_float(info.get("bookValue")),
            market_cap=raw_market_cap,
            market_cap_cr=market_cap_cr,
            # Profitability
            revenue_growth_yoy=_to_pct(info.get("revenueGrowth")),
            earnings_growth_yoy=_to_pct(info.get("earningsGrowth")),
            operating_margin=_to_pct(info.get("operatingMargins")),
            profit_margin=_to_pct(info.get("profitMargins")),
            gross_margin=_to_pct(info.get("grossMargins")),
            roe=_to_pct(info.get("returnOnEquity")) or calc_roe,
            roce=calc_roce,
            roa=_to_pct(info.get("returnOnAssets")) or calc_roa,
            # Health
            total_debt=raw_total_debt,
            total_debt_cr=total_debt_cr,
            total_cash=raw_total_cash,
            total_cash_cr=total_cash_cr,
            debt_to_equity=de_pct,
            debt_to_equity_ratio=de_ratio,
            current_ratio=_to_float(info.get("currentRatio")),
            quick_ratio=_to_float(info.get("quickRatio")),
            interest_coverage=_to_float(info.get("interestCoverage")),
            operating_cashflow_cr=calc_ocf_cr,
            free_cashflow_cr=calc_fcf_cr,
            # Dividends & EPS
            dividend_rate=div_rate,
            dividend_yield=dividend_yield,
            eps_trailing=_to_float(info.get("trailingEps")),
            eps_forward=_to_float(info.get("forwardEps")),
            beta=_to_float(info.get("beta")),
            # Statements & Peers
            annual_statements=annual_rows,
            quarterly_statements=quarterly_rows,
            results_to=newest_end.strftime("%b %Y") if newest_end else None,
            growth_as_of=growth_end.isoformat() if growth_end else None,
            growth_is_old=growth_end is None or _is_old(growth_end, quarterly=True, today=today),
            ratios_not_used_for=_ratios_not_used_for(norm_symbol, info),
        )

        _FUNDAMENTALS_CACHE[norm_symbol] = (now, fundamentals)
        return fundamentals

    except Exception as exc:
        logger.warning(f"Failed to fetch fundamentals for {norm_symbol}: {exc}")
        return CompanyFundamentals(
            symbol=norm_symbol,
            reporting_period="Unavailable",
            source="Yahoo Finance",
            last_updated=format_ist(now),
            data_quality_notes=["Fundamentals temporarily unavailable or unverified for this symbol."],
        )


def get_company_financial_ratios(symbol: str) -> CompanyFundamentals:
    """Backward-compatible alias for get_company_fundamentals."""
    return get_company_fundamentals(symbol)


def get_company_technicals(symbol: str) -> CompanyTechnicals:
    """
    Computes rigorous technical indicators from historical OHLCV data:
    SMA 20, 50, 200, RSI 14, MACD (12, 26, 9), Volume analysis, and Pivot Levels.
    """
    norm_symbol = normalize_symbol(symbol)
    now = datetime.now(timezone.utc)

    try:
        bars = fetch_price_history(norm_symbol, range_key="1Y")
        if not bars or len(bars) < 20:
            return CompanyTechnicals(symbol=norm_symbol, last_updated=format_ist(now))

        closes = [b["close"] for b in bars]
        volumes = [b["volume"] for b in bars]
        current_price = closes[-1]
        prev_price = closes[-2] if len(closes) > 1 else current_price
        change = round(current_price - prev_price, 2)
        change_pct = round((change / prev_price) * 100, 2) if prev_price > 0 else 0.0

        # Moving Averages
        sma_20 = round(sum(closes[-20:]) / 20, 2) if len(closes) >= 20 else None
        sma_50 = round(sum(closes[-50:]) / 50, 2) if len(closes) >= 50 else None
        sma_200 = round(sum(closes[-200:]) / 200, 2) if len(closes) >= 200 else None

        p_vs_sma20 = round(((current_price - sma_20) / sma_20) * 100, 2) if sma_20 else None
        p_vs_sma50 = round(((current_price - sma_50) / sma_50) * 100, 2) if sma_50 else None
        p_vs_sma200 = round(((current_price - sma_200) / sma_200) * 100, 2) if sma_200 else None

        # RSI 14
        rsi_14 = None
        rsi_condition = "Neutral"
        if len(closes) >= 15:
            gains = []
            losses = []
            for i in range(1, len(closes)):
                diff = closes[i] - closes[i - 1]
                gains.append(max(0.0, diff))
                losses.append(max(0.0, -diff))

            avg_gain = sum(gains[:14]) / 14
            avg_loss = sum(losses[:14]) / 14
            for i in range(14, len(gains)):
                avg_gain = (avg_gain * 13 + gains[i]) / 14
                avg_loss = (avg_loss * 13 + losses[i]) / 14

            if avg_loss == 0:
                rsi_14 = 100.0
            else:
                rs = avg_gain / avg_loss
                rsi_14 = round(100.0 - (100.0 / (1.0 + rs)), 2)

            if rsi_14 >= 70:
                rsi_condition = "Overbought"
            elif rsi_14 <= 30:
                rsi_condition = "Oversold"
            else:
                rsi_condition = "Neutral"

        # MACD (12, 26, 9)
        macd = None
        macd_signal = None
        macd_hist = None
        macd_trend = "Neutral"
        if len(closes) >= 35:
            def _calc_ema(data: list[float], period: int) -> list[float]:
                k = 2 / (period + 1)
                ema_arr = [sum(data[:period]) / period]
                for val in data[period:]:
                    ema_arr.append(val * k + ema_arr[-1] * (1 - k))
                return ema_arr

            ema12_full = _calc_ema(closes, 12)
            ema26_full = _calc_ema(closes, 26)
            # Align: ema12 starts at index 11, ema26 at 25
            offset = 26 - 12
            aligned_ema12 = ema12_full[offset:]
            macd_line = [e12 - e26 for e12, e26 in zip(aligned_ema12, ema26_full)]

            if len(macd_line) >= 9:
                signal_line = _calc_ema(macd_line, 9)
                macd = round(macd_line[-1], 2)
                macd_signal = round(signal_line[-1], 2)
                macd_hist = round(macd - macd_signal, 2)
                macd_trend = "Bullish Crossover" if macd > macd_signal else "Bearish Crossover"

        # Volume Analysis
        cur_vol = volumes[-1]
        avg_vol_20 = round(sum(volumes[-20:]) / 20, 0) if len(volumes) >= 20 else None
        vol_ratio = round(cur_vol / avg_vol_20, 2) if avg_vol_20 and avg_vol_20 > 0 else None

        # Pivot Points (Standard Daily)
        last_bar = bars[-1]
        h = last_bar["high"]
        l = last_bar["low"]
        c = last_bar["close"]
        pivot = round((h + l + c) / 3, 2)
        r1 = round((2 * pivot) - l, 2)
        s1 = round((2 * pivot) - h, 2)
        r2 = round(pivot + (h - l), 2)
        s2 = round(pivot - (h - l), 2)

        # Trend Context
        trend_st = "Neutral"
        if sma_20:
            trend_st = "Bullish" if current_price >= sma_20 else "Bearish"

        trend_lt = "Neutral"
        if sma_50 and sma_200:
            if current_price > sma_50 and sma_50 > sma_200:
                trend_lt = "Bullish (Golden Alignment)"
            elif current_price < sma_50 and sma_50 < sma_200:
                trend_lt = "Bearish (Death Cross Alignment)"

        return CompanyTechnicals(
            symbol=norm_symbol,
            price=current_price,
            change=change,
            change_percent=change_pct,
            sma_20=sma_20,
            sma_50=sma_50,
            sma_200=sma_200,
            price_vs_sma20_pct=p_vs_sma20,
            price_vs_sma50_pct=p_vs_sma50,
            price_vs_sma200_pct=p_vs_sma200,
            rsi_14=rsi_14,
            rsi_condition=rsi_condition,
            macd=macd,
            macd_signal=macd_signal,
            macd_histogram=macd_hist,
            macd_trend=macd_trend,
            volume=cur_vol,
            avg_volume_20d=avg_vol_20,
            volume_ratio=vol_ratio,
            pivot_point=pivot,
            support_1=s1,
            support_2=s2,
            resistance_1=r1,
            resistance_2=r2,
            trend_short_term=trend_st,
            trend_long_term=trend_lt,
            last_updated=format_ist(now),
        )
    except Exception as exc:
        logger.warning(f"Technicals calculation failed for {norm_symbol}: {exc}")
        return CompanyTechnicals(symbol=norm_symbol, last_updated=format_ist(now))


def get_company_risk(symbol: str) -> CompanyRisk:
    """
    Computes data-backed risk metrics: 1Y Annualized Volatility, Max Drawdown,
    Beta, Balance Sheet Leverage, and Liquidity ratios.
    """
    norm_symbol = normalize_symbol(symbol)
    now = datetime.now(timezone.utc)

    vol_1y = None
    max_dd = None
    beta = None

    try:
        try:
            bars = fetch_price_history(norm_symbol, range_key="1Y")
            if bars and len(bars) >= 20:
                closes = [b["close"] for b in bars]
                # Volatility
                returns = [math.log(closes[i] / closes[i - 1]) for i in range(1, len(closes))]
                mean_r = sum(returns) / len(returns)
                variance = sum((r - mean_r) ** 2 for r in returns) / (len(returns) - 1)
                vol_1y = round(math.sqrt(variance) * math.sqrt(252) * 100, 2)

                # Max Drawdown
                peak = closes[0]
                max_drawdown = 0.0
                for p in closes:
                    if p > peak:
                        peak = p
                    dd = (p - peak) / peak
                    if dd < max_drawdown:
                        max_drawdown = dd
                max_dd = round(max_drawdown * 100, 2)
        except Exception as e:
            logger.warning(f"Risk history calculation failed for {norm_symbol}: {e}")

        # Fundamentals check for leverage
        funds = get_company_fundamentals(norm_symbol)
        beta = getattr(funds, "beta", None)

        de_ratio = getattr(funds, "debt_to_equity_ratio", None)
        current_ratio = getattr(funds, "current_ratio", None)

        not_used_for = getattr(funds, "ratios_not_used_for", None)
        not_used_text = f"Not used for {'banks' if not_used_for == 'banks' else 'ETFs'}"
        if not_used_for:
            de_ratio = current_ratio = None

        # Each measure is LOW / MODERATE / HIGH, or says plainly that it can't be judged.
        def level(value: float | None, *, high: bool, low: bool) -> str:
            if value is None:
                return "NOT_AVAILABLE"
            return "HIGH" if high else "LOW" if low else "MODERATE"

        vol_status = level(vol_1y, high=(vol_1y or 0) > 35, low=(vol_1y or 0) < 22)
        dd_status = level(max_dd, high=(max_dd or 0) < -35, low=(max_dd or 0) > -20)
        leverage_status = level(de_ratio, high=(de_ratio or 0) > 1.5, low=(de_ratio or 0) <= 0.7)
        liquidity_status = level(current_ratio, high=(current_ratio or 0) < 1.0, low=(current_ratio or 0) >= 1.3)
        if not_used_for:
            leverage_status = liquidity_status = "NOT_USED"

        if vol_1y is None or max_dd is None:
            overall_rating = "Not enough data"
        elif "HIGH" in (vol_status, dd_status, leverage_status):
            overall_rating = "Elevated Risk"
        elif (
            vol_status == dd_status == "LOW"
            and leverage_status in ("LOW", "NOT_USED")
            and liquidity_status in ("LOW", "MODERATE", "NOT_USED")
        ):
            overall_rating = "Low Risk"  # only when every relevant measure is present
        else:
            overall_rating = "Moderate Risk"

        labels = {"NOT_AVAILABLE": "Not available", "NOT_USED": "Not used"}
        leverage_risk = labels.get(leverage_status, leverage_status.title())
        liquidity_risk = labels.get(liquidity_status, liquidity_status.title())

        def ratio_text(value: float | None) -> str:
            return not_used_text if not_used_for else f"{value}x" if value is not None else "Not available"

        checklist = [
            RiskIndicator(
                name="Price swings (1 year)",
                category="Volatility",
                status=vol_status,
                value_display=f"{vol_1y}%" if vol_1y is not None else "Not available",
                explanation="How much the price moves around in a typical year.",
            ),
            RiskIndicator(
                name="Biggest fall (1 year)",
                category="Volatility",
                status=dd_status,
                value_display=f"{max_dd}%" if max_dd is not None else "Not available",
                explanation="The largest drop from a high to the low that followed.",
            ),
            RiskIndicator(
                name="Debt compared with equity",
                category="Leverage",
                status=leverage_status,
                value_display=ratio_text(de_ratio),
                explanation="How much the company borrows for each rupee shareholders own.",
            ),
            RiskIndicator(
                name="Short-term cover",
                category="Liquidity",
                status=liquidity_status,
                value_display=ratio_text(current_ratio),
                explanation="Whether assets due within a year cover the bills due within a year.",
            ),
        ]

        return CompanyRisk(
            symbol=norm_symbol,
            volatility_1y_annualized=vol_1y,
            max_drawdown_1y=max_dd,
            beta=beta,
            debt_to_equity=de_ratio,
            current_ratio=current_ratio,
            leverage_risk=leverage_risk,
            liquidity_risk=liquidity_risk,
            overall_risk_rating=overall_rating,
            risk_indicators=checklist,
            last_updated=format_ist(now),
        )
    except Exception as exc:
        logger.warning(f"Risk calculation failed for {norm_symbol}: {exc}")
        return CompanyRisk(
            symbol=norm_symbol,
            overall_risk_rating="Not enough data",
            last_updated=format_ist(now),
        )


def _rating_from_mean(mean: float | None) -> str | None:
    """Yahoo's 1 (strong buy) .. 5 (strong sell) scale."""
    if mean is None:
        return None
    for limit, label in ((1.5, "strong buy"), (2.5, "buy"), (3.5, "hold"), (4.5, "sell")):
        if mean <= limit:
            return label
    return "strong sell"


def get_analyst_consensus(symbol: str) -> AnalystConsensus | None:
    """Analyst rating and price targets as published by Yahoo Finance."""
    norm_symbol = normalize_symbol(symbol)
    try:
        info = _company_info(norm_symbol)
    except Exception as exc:
        logger.info("Analyst consensus unavailable for %s: %s", norm_symbol, type(exc).__name__)
        return None
    count = info.get("numberOfAnalystOpinions")
    if not count:
        return None

    def money(key: str) -> float | None:
        value = _to_float(info.get(key))
        return round(value, 2) if value is not None else None

    price = money("currentPrice") or money("regularMarketPrice")
    target = money("targetMeanPrice")
    rating = (info.get("recommendationKey") or "").replace("_", " ").strip().lower()
    if rating in {"", "none"}:
        rating = _rating_from_mean(_to_float(info.get("recommendationMean"))) or ""
    return AnalystConsensus(
        rating=rating or None,
        analysts_count=int(count),
        target_mean=target,
        target_high=money("targetHighPrice"),
        target_low=money("targetLowPrice"),
        current_price=price,
        upside_pct=round((target - price) / price * 100, 1) if target and price else None,
    )


def get_company_valuation_scenarios(symbol: str) -> CompanyValuationScenarios:
    """Valuation ratios, plus what analysts' low, average and high targets imply from today's price."""
    norm_symbol = normalize_symbol(symbol)
    now = datetime.now(timezone.utc)

    try:
        funds = get_company_fundamentals(norm_symbol)
        overview = get_company_overview(norm_symbol)

        cur_price = overview.current_price
        pe = funds.pe_trailing
        eps = funds.eps_trailing
        pb = funds.price_to_book
        bv = funds.book_value

        scenarios: list[ValuationScenario] = []

        consensus = get_analyst_consensus(norm_symbol)
        analysts = (consensus.analysts_count or 0) if consensus else 0
        scenarios_note = None
        if consensus is None or analysts < MIN_ANALYSTS:
            scenarios_note = "Not enough analyst coverage"
        elif cur_price:
            for label, target in (
                ("Low target", consensus.target_low),
                ("Average target", consensus.target_mean),
                ("High target", consensus.target_high),
            ):
                if target:
                    scenarios.append(ValuationScenario(
                        scenario=label,
                        target_price=target,
                        implied_upside_pct=round((target - cur_price) / cur_price * 100, 2),
                    ))

        # Graham Number = sqrt(22.5 * EPS * BookValue)
        graham = None
        if eps and eps > 0 and bv and bv > 0:
            graham = round(math.sqrt(22.5 * eps * bv), 2)

        return CompanyValuationScenarios(
            symbol=norm_symbol,
            current_price=cur_price,
            pe_trailing=pe,
            price_to_book=pb,
            eps_trailing=eps,
            graham_number=graham,
            scenarios=scenarios,
            analysts_count=analysts or None,
            scenarios_note=scenarios_note,
            last_updated=format_ist(now),
        )
    except Exception as exc:
        logger.warning(f"Valuation calculation failed for {norm_symbol}: {exc}")
        return CompanyValuationScenarios(
            symbol=norm_symbol,
            last_updated=format_ist(now),
        )


# ── Peers ─────────────────────────────────────────────────────────────────────

_PEERS_CACHE: dict[str, tuple[datetime, list[PeerComparisonItem]]] = {}
MAX_PEERS = 4


def _peer_row(entry: dict[str, Any]) -> PeerComparisonItem:
    row = PeerComparisonItem(
        symbol=entry["symbol"], display_symbol=entry["display"], name=entry["name"], sector=entry["sector"]
    )
    try:
        info = _company_info(entry["symbol"])
    except Exception as exc:
        logger.info("Peer data unavailable for %s: %s", entry["symbol"], type(exc).__name__)
        return row
    market_cap = _to_float(info.get("marketCap"))
    return row.model_copy(update={
        "current_price": _to_float(info.get("currentPrice") or info.get("regularMarketPrice")),
        "pe_trailing": _to_float(info.get("trailingPE")),
        "price_to_book": _to_float(info.get("priceToBook")),
        "roe": _to_pct(info.get("returnOnEquity")),
        "market_cap_cr": round(market_cap / 1e7, 2) if market_cap else None,
    })


def get_company_peers(symbol: str) -> list[PeerComparisonItem]:
    """Up to four catalogued companies from the same sector, fetched in parallel."""
    norm_symbol = normalize_symbol(symbol)
    entry = _catalog_entry(norm_symbol)
    if entry is None or entry["type"] != "STOCK":
        return []
    now = datetime.now(timezone.utc)
    cached = _PEERS_CACHE.get(norm_symbol)
    if cached and (now - cached[0]).total_seconds() < FUNDAMENTALS_CACHE_TTL_SECONDS:
        return cached[1]
    peers = [
        item for item in INDIAN_MARKET_CATALOG
        if item["sector"] == entry["sector"] and item["type"] == "STOCK" and item["symbol"] != norm_symbol
    ][:MAX_PEERS]
    if not peers:
        return []
    with ThreadPoolExecutor(max_workers=MAX_PEERS) as pool:
        rows = list(pool.map(_peer_row, peers))
    if all(row.current_price is not None for row in rows):  # don't keep a failed fetch for hours
        _PEERS_CACHE[norm_symbol] = (now, rows)
    return rows


# ── Production Aggregated Research Bundle Service ─────────────────────────────

_BUNDLE_CACHE: dict[str, tuple[datetime, CompanyResearchBundle]] = {}
BUNDLE_CACHE_TTL_SECONDS = QUOTE_CACHE_TTL_SECONDS


def get_company_research_bundle(symbol: str, force_refresh: bool = False) -> CompanyResearchBundle:
    """
    Aggregate research data, caching quotes briefly and fundamentals for longer.
    """
    norm_symbol = normalize_symbol(symbol)
    now = datetime.now(timezone.utc)

    if not force_refresh and norm_symbol in _BUNDLE_CACHE:
        cached_time, cached_bundle = _BUNDLE_CACHE[norm_symbol]
        if (now - cached_time).total_seconds() < BUNDLE_CACHE_TTL_SECONDS:
            return cached_bundle

    overview = get_company_overview(norm_symbol, force_refresh=force_refresh)
    fundamentals = get_company_fundamentals(norm_symbol)
    technicals = get_company_technicals(norm_symbol)
    risk = get_company_risk(norm_symbol)
    valuation = get_company_valuation_scenarios(norm_symbol)

    bundle = CompanyResearchBundle(
        symbol=norm_symbol,
        overview=overview,
        fundamentals=fundamentals,
        technicals=technicals,
        valuation=valuation,
        risk=risk,
        last_updated=format_ist(now),
    )

    _BUNDLE_CACHE[norm_symbol] = (now, bundle)
    return bundle


# ── Research Home Page Service ────────────────────────────────────────────────

_RESEARCH_HOME_CACHE: tuple[datetime, ResearchHomeData] | None = None
RESEARCH_HOME_TTL_SECONDS = 300


RESEARCH_INDEX_CONFIG: tuple[tuple[str, str, str | None], ...] = (
    ("NIFTY 50", "^NSEI", "NIFTYBEES.NS"),
    ("BSE SENSEX", "^BSESN", "NIFTYBEES.NS"),
    ("BANK NIFTY", "^NSEBANK", "BANKBEES.NS"),
    ("NIFTY IT", "^CNXIT", "ITBEES.NS"),
    ("DOMESTIC GOLD (10g)", "GC=F", "GOLDBEES.NS"),
    ("NASDAQ 100", "^NDX", "MON100.NS"),
)
RESEARCH_INDEX_SYMBOLS = {symbol for _, symbol, _ in RESEARCH_INDEX_CONFIG} | {"INR=X"}


def _format_volume(volume: float | None) -> str | None:
    if volume is None:
        return None
    if volume >= 1_000_000:
        return f"{volume / 1_000_000:.1f}M"
    if volume >= 1_000:
        return f"{volume / 1_000:.1f}K"
    return f"{volume:.0f}"


def _symbol_frame(history: Any, symbol: str) -> Any:
    """One symbol's rows from a multi-symbol download."""
    columns = getattr(history, "columns", None)
    if columns is not None and getattr(columns, "nlevels", 1) > 1:
        for level in range(columns.nlevels):
            if symbol in columns.get_level_values(level):
                return history.xs(symbol, axis=1, level=level)
        return None
    return history


def _is_exchange_symbol(symbol: str) -> bool:
    """Indices and listed shares have daily sessions; currencies and futures trade nearly all day."""
    return symbol.startswith("^") or symbol.endswith((".NS", ".BO"))


def _is_indian_session(symbol: str) -> bool:
    return symbol in {"^NSEI", "^BSESN", "^NSEBANK", "^CNXIT"} or symbol.endswith((".NS", ".BO"))


def _download_quotes(symbols: list[str]) -> dict[str, dict[str, Any]]:
    """Latest price and day change per symbol. Days missing from the daily data are filled from
    15-minute data, so a gap can't turn a rise into a fall."""
    if not symbols:
        return {}
    yf = _load_yfinance()

    def download(wanted: list[str], interval: str) -> Any:
        return yf.download(
            tickers=" ".join(wanted),
            period="5d",
            interval=interval,
            auto_adjust=False,
            group_by="ticker",
            threads=True,
            progress=False,
            timeout=15,
        )

    history = download(symbols, "1d")
    frames = {symbol: _symbol_frame(history, symbol) for symbol in symbols}
    daily = {symbol: closes_by_day(frame) for symbol, frame in frames.items()}
    latest_indian = max((max(days) for symbol, days in daily.items() if days and _is_indian_session(symbol)), default=None)

    def expected(symbol: str) -> date | None:
        return latest_indian if _is_indian_session(symbol) else None

    gaps = [s for s in symbols if _is_exchange_symbol(s) and has_gap(daily[s], expected(s))]
    intraday: dict[str, dict[date, float]] = {}
    if gaps:
        try:
            filled = download(gaps, "15m")
            intraday = {symbol: closes_by_day(_symbol_frame(filled, symbol)) for symbol in gaps}
        except Exception as exc:
            logger.warning("Could not fill missing daily closes: %s", type(exc).__name__)

    quotes: dict[str, dict[str, Any]] = {}
    for symbol in symbols:
        if symbol in gaps:
            latest = last_change(daily[symbol], intraday.get(symbol), expected(symbol))
        else:
            # Nothing is missing (or it's a near-24h market), so the last two closes are right.
            days = sorted(daily[symbol])[-2:]
            latest = last_change({day: daily[symbol][day] for day in days}, daily[symbol])
        if latest is None:
            continue
        volumes = frames[symbol]["Volume"].dropna() if "Volume" in frames[symbol].columns else None
        quotes[symbol] = {
            "price": latest.price,
            "change": latest.change,
            "change_pct": latest.change_pct,
            "volume": float(volumes.iloc[-1]) if volumes is not None and not volumes.empty else None,
            "market_date": latest.market_date,
        }
    return quotes


# Includes symbols Yahoo doesn't know (as None) so they aren't requested on every page load.
_QUOTES_CACHE: dict[str, tuple[datetime, dict[str, Any] | None]] = {}


def _remember_quotes(symbols: list[str], quotes: dict[str, dict[str, Any]]) -> None:
    now = datetime.now(timezone.utc)
    _QUOTES_CACHE.update({symbol: (now, quotes.get(symbol)) for symbol in symbols})


def _fetch_research_quotes() -> dict[str, dict[str, Any]]:
    stock_symbols = {item["symbol"] for item in INDIAN_MARKET_CATALOG if item["type"] == "STOCK"}
    etf_symbols = {etf for _, _, etf in RESEARCH_INDEX_CONFIG if etf is not None}
    symbols = sorted(stock_symbols | etf_symbols | RESEARCH_INDEX_SYMBOLS)
    quotes = _download_quotes(symbols)
    if quotes:
        _remember_quotes(symbols, quotes)
    return quotes


def get_cached_quotes(symbols: set[str]) -> dict[str, dict[str, Any]]:
    """Quotes for a list of symbols, sharing the home page's five-minute cache."""
    now = datetime.now(timezone.utc)

    def fresh(symbol: str) -> bool:
        cached = _QUOTES_CACHE.get(symbol)
        return cached is not None and (now - cached[0]).total_seconds() < RESEARCH_HOME_TTL_SECONDS

    missing = sorted(symbol for symbol in symbols if not fresh(symbol))
    if missing:
        try:
            _remember_quotes(missing, _download_quotes(missing))
        except Exception as exc:
            logger.warning("Watchlist quotes unavailable: %s", type(exc).__name__)
    return {s: cached[1] for s in symbols if (cached := _QUOTES_CACHE.get(s)) and cached[1]}


def _build_market_movers(
    quotes: dict[str, dict[str, Any]], *, direction: str, limit: int | None = 5
) -> list[MarketMoverItem]:
    candidates: list[MarketMoverItem] = []
    for item in INDIAN_MARKET_CATALOG:
        if item["type"] != "STOCK":
            continue
        quote = quotes.get(item["symbol"])
        if not quote or quote["change_pct"] is None:
            continue
        if direction == "gainers" and quote["change_pct"] <= 0:
            continue
        if direction == "losers" and quote["change_pct"] >= 0:
            continue
        candidates.append(
            MarketMoverItem(
                symbol=item["symbol"],
                display_symbol=item["display"],
                name=item["name"],
                sector=item["sector"],
                price=quote["price"],
                change=quote["change"],
                change_pct=quote["change_pct"],
                volume_display=_format_volume(quote["volume"]),
            )
        )
    return sorted(
        candidates,
        key=lambda item: item.change_pct if item.change_pct is not None else 0,
        reverse=direction != "losers",
    )[:limit]


def _build_research_home_data(
    quotes: dict[str, dict[str, Any]], now: datetime
) -> ResearchHomeData:
    from app.services.market_service import _convert_commodity_price_to_inr_display_unit

    usd_inr = quotes.get("INR=X", {}).get("price")
    indices: list[MarketIndexItem] = []
    for name, symbol, matching_etf in RESEARCH_INDEX_CONFIG:
        quote = quotes.get(symbol)
        price = quote["price"] if quote else None
        change = quote["change"] if quote else None
        change_pct = quote["change_pct"] if quote else None
        if symbol == "GC=F":
            if usd_inr is None:
                price, change, change_pct = None, None, None
            else:
                price, change = _convert_commodity_price_to_inr_display_unit(
                    price=price,
                    change=change,
                    usd_to_inr_rate=usd_inr,
                    grams_per_display_unit=10,
                )
            change_pct = (
                round(change / (price - change) * 100, 2)
                if price is not None and change is not None and price != change
                else None
            )
        indices.append(
            MarketIndexItem(
                name=name,
                symbol=symbol,
                price=price,
                change=change,
                change_pct=change_pct,
                currency="USD" if symbol == "^NDX" else "INR",
                matching_etf=matching_etf,
                status=(
                    "Latest available"
                    if quote and (symbol != "GC=F" or usd_inr is not None)
                    else "Quote unavailable"
                ),
            )
        )

    nifty_change_pct = quotes.get("^NSEI", {}).get("change_pct")
    if nifty_change_pct is None:
        sentiment = "UNAVAILABLE"
        headline = "Market data is currently unavailable"
        summary = "The market pulse will appear when a latest index quote is available."
        drivers = ["No current NIFTY 50 quote is available from the data provider."]
    else:
        sentiment = "BULLISH" if nifty_change_pct > 0 else "BEARISH" if nifty_change_pct < 0 else "NEUTRAL"
        direction = "up" if nifty_change_pct > 0 else "down" if nifty_change_pct < 0 else "unchanged"
        headline = f"NIFTY 50 is {direction} {abs(nifty_change_pct):.2f}% on the latest available session"
        drivers = [f"NIFTY 50 day change: {nifty_change_pct:+.2f}%."]
        bank_change_pct = quotes.get("^NSEBANK", {}).get("change_pct")
        if bank_change_pct is not None:
            drivers.append(f"BANK NIFTY day change: {bank_change_pct:+.2f}%.")
        summary = "Rule-based snapshot of index moves, not an AI-generated news analysis or investment recommendation. Quotes may be delayed."

    market_dates = [
        quote["market_date"] for quote in quotes.values() if quote.get("market_date") is not None
    ]
    latest_market_date = max(str(market_date)[:10] for market_date in market_dates) if market_dates else None
    last_updated = (
        datetime.strptime(latest_market_date, "%Y-%m-%d").strftime("%d %b %Y")
        if latest_market_date
        else "Unavailable"
    )
    gainers = _build_market_movers(quotes, direction="gainers")

    return ResearchHomeData(
        indices=indices,
        top_gainers=gainers,
        top_losers=_build_market_movers(quotes, direction="losers"),
        most_active=sorted(
            _build_market_movers(quotes, direction="all", limit=None),
            key=lambda item: quotes[item.symbol].get("volume") or 0,
            reverse=True,
        )[:5],
        ai_pulse=AIMarketPulse(
            sentiment=sentiment,
            headline=headline,
            summary=summary,
            key_drivers=drivers,
            last_updated=last_updated,
        ),
        latest_news=[],
        last_updated=last_updated,
    )


def get_research_home_data(force_refresh: bool = False) -> ResearchHomeData:
    """Return a cached market snapshot built from the latest available quotes."""
    global _RESEARCH_HOME_CACHE
    now = datetime.now(timezone.utc)

    if not force_refresh and _RESEARCH_HOME_CACHE is not None:
        cached_time, cached_data = _RESEARCH_HOME_CACHE
        if (now - cached_time).total_seconds() < RESEARCH_HOME_TTL_SECONDS:
            return cached_data

    home_data = _build_research_home_data(_fetch_research_quotes(), now)
    _RESEARCH_HOME_CACHE = (now, home_data)
    return home_data


# ── Watchlist Services ─────────────────────────────────────────────────────────

def ensure_default_watchlist(db: Session) -> ResearchWatchlist:
    """Ensures at least one default watchlist exists."""
    watchlist = db.execute(
        select(ResearchWatchlist).order_by(ResearchWatchlist.id.asc()).limit(1)
    ).scalar_one_or_none()

    if not watchlist:
        watchlist = ResearchWatchlist(
            name="Core Watchlist",
            description="Default tracking list for research ideas",
            is_default=True,
        )
        db.add(watchlist)
        db.commit()
        db.refresh(watchlist)

    return watchlist


def list_watchlists(db: Session) -> list[ResearchWatchlistRead]:
    ensure_default_watchlist(db)
    watchlists = db.execute(
        select(ResearchWatchlist).order_by(ResearchWatchlist.created_at.asc())
    ).scalars().all()

    # Get set of symbols that have a saved thesis
    saved_symbols = set(
        db.execute(select(SavedResearchNote.symbol)).scalars().all()
    )

    quotes = get_cached_quotes({it.symbol for wl in watchlists for it in wl.items})

    reads: list[ResearchWatchlistRead] = []
    for wl in watchlists:
        item_reads: list[ResearchWatchlistItemRead] = []
        for it in wl.items:
            quote = quotes.get(it.symbol, {})
            has_thesis = it.symbol in saved_symbols

            item_reads.append(
                ResearchWatchlistItemRead(
                    id=it.id,
                    watchlist_id=it.watchlist_id,
                    symbol=it.symbol,
                    name=it.name,
                    asset_type=it.asset_type,
                    notes=it.notes,
                    target_price=it.target_price,
                    added_price=it.added_price,
                    current_price=quote.get("price"),
                    change=quote.get("change"),
                    change_percent=quote.get("change_pct"),
                    has_saved_thesis=has_thesis,
                    created_at=it.created_at,
                )
            )

        reads.append(
            ResearchWatchlistRead(
                id=wl.id,
                name=wl.name,
                description=wl.description,
                is_default=wl.is_default,
                created_at=wl.created_at,
                updated_at=wl.updated_at,
                items=item_reads,
            )
        )

    return reads


def create_watchlist(db: Session, payload: ResearchWatchlistCreate) -> ResearchWatchlistRead:
    wl = ResearchWatchlist(
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        is_default=payload.is_default,
    )
    db.add(wl)
    db.commit()
    db.refresh(wl)
    return ResearchWatchlistRead.model_validate(wl)


def update_watchlist(db: Session, watchlist_id: int, payload: ResearchWatchlistUpdate) -> ResearchWatchlistRead:
    wl = db.get(ResearchWatchlist, watchlist_id)
    if not wl:
        raise ValueError("Watchlist not found")

    if payload.name is not None:
        wl.name = payload.name.strip()
    if payload.description is not None:
        wl.description = payload.description.strip() if payload.description else None
    if payload.is_default is not None:
        wl.is_default = payload.is_default

    db.commit()
    db.refresh(wl)
    return ResearchWatchlistRead.model_validate(wl)


def delete_watchlist(db: Session, watchlist_id: int) -> None:
    wl = db.get(ResearchWatchlist, watchlist_id)
    if not wl:
        raise ValueError("Watchlist not found")
    db.delete(wl)
    db.commit()


def add_watchlist_item(
    db: Session, watchlist_id: int, payload: ResearchWatchlistItemCreate
) -> ResearchWatchlistItemRead:
    wl = db.get(ResearchWatchlist, watchlist_id)
    if not wl:
        raise ValueError("Watchlist not found")

    norm_symbol = normalize_symbol(payload.symbol)

    # Check duplicate
    existing = db.execute(
        select(ResearchWatchlistItem).where(
            ResearchWatchlistItem.watchlist_id == watchlist_id,
            ResearchWatchlistItem.symbol == norm_symbol,
        )
    ).scalar_one_or_none()

    if existing:
        raise ValueError(f"{payload.name} ({norm_symbol}) is already in this watchlist")

    item = ResearchWatchlistItem(
        watchlist_id=watchlist_id,
        symbol=norm_symbol,
        name=payload.name.strip(),
        asset_type=payload.asset_type,
        notes=payload.notes.strip() if payload.notes else None,
        target_price=payload.target_price,
        added_price=payload.added_price,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return ResearchWatchlistItemRead.model_validate(item)


def delete_watchlist_item(db: Session, watchlist_id: int, item_id: int) -> None:
    item = db.execute(
        select(ResearchWatchlistItem).where(
            ResearchWatchlistItem.watchlist_id == watchlist_id,
            ResearchWatchlistItem.id == item_id,
        )
    ).scalar_one_or_none()
    if not item:
        raise ValueError("Watchlist item not found")
    db.delete(item)
    db.commit()


# ── Saved Research Notes Services ──────────────────────────────────────────────

def list_saved_research_notes(db: Session, symbol: str | None = None) -> list[SavedResearchNoteRead]:
    stmt = select(SavedResearchNote).order_by(SavedResearchNote.updated_at.desc())
    if symbol:
        norm = normalize_symbol(symbol)
        stmt = stmt.where(SavedResearchNote.symbol == norm)

    notes = db.execute(stmt).scalars().all()
    return [SavedResearchNoteRead.model_validate(n) for n in notes]


def create_saved_research_note(db: Session, payload: SavedResearchNoteCreate) -> SavedResearchNoteRead:
    note = SavedResearchNote(
        symbol=normalize_symbol(payload.symbol),
        company_name=payload.company_name.strip(),
        title=payload.title.strip(),
        thesis=payload.thesis.strip(),
        rating=payload.rating,
        target_price=payload.target_price,
        horizon=payload.horizon.strip() if payload.horizon else None,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return SavedResearchNoteRead.model_validate(note)


def update_saved_research_note(
    db: Session, note_id: int, payload: SavedResearchNoteUpdate
) -> SavedResearchNoteRead:
    note = db.get(SavedResearchNote, note_id)
    if not note:
        raise ValueError("Research note not found")

    if payload.title is not None:
        note.title = payload.title.strip()
    if payload.thesis is not None:
        note.thesis = payload.thesis.strip()
    if payload.rating is not None:
        note.rating = payload.rating
    if payload.target_price is not None:
        note.target_price = payload.target_price
    if payload.horizon is not None:
        note.horizon = payload.horizon.strip() if payload.horizon else None

    db.commit()
    db.refresh(note)
    return SavedResearchNoteRead.model_validate(note)


def delete_saved_research_note(db: Session, note_id: int) -> None:
    note = db.get(SavedResearchNote, note_id)
    if not note:
        raise ValueError("Research note not found")
    db.delete(note)
    db.commit()
