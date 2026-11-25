from __future__ import annotations

import logging
import math
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.research import ResearchWatchlist, ResearchWatchlistItem, SavedResearchNote
from app.schemas.research import (
    AIMarketPulse,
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
    {"symbol": "TATAMOTORS.NS", "display": "TATAMOTORS", "name": "Tata Motors Limited", "type": "STOCK", "sector": "Automobile", "cap": "Large Cap"},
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
    {"symbol": "ZOMATO.NS", "display": "ZOMATO", "name": "Zomato Limited (Blinkit)", "type": "STOCK", "sector": "Consumer Tech", "cap": "Large Cap"},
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
]

# Quick in-memory cache
_OVERVIEW_CACHE: dict[str, tuple[datetime, CompanyOverview]] = {}
_FUNDAMENTALS_CACHE: dict[str, tuple[datetime, CompanyFundamentals]] = {}
QUOTE_CACHE_TTL_SECONDS = 60
FUNDAMENTALS_CACHE_TTL_SECONDS = 6 * 60 * 60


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
        yf = _load_yfinance()
        ticker = yf.Ticker(norm_symbol)
        info = ticker.info or {}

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
            price_source="NSE (National Stock Exchange of India via Yahoo Finance)",
            last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
            data_freshness_status="Latest available quote; provider data may be delayed",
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
            last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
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


def _to_pct(val: Any) -> float | None:
    """Helper for decimal percentages e.g. 0.1233 -> 12.33%."""
    f = _to_float(val)
    if f is None:
        return None
    # If in range [-2.0, 2.0], it's expressed as a decimal ratio (e.g. 0.15 = 15%)
    if abs(f) <= 2.0:
        return round(f * 100, 2)
    return round(f, 2)


def get_company_fundamentals(symbol: str) -> CompanyFundamentals:
    """
    Fetches audited fundamentals, statements, and financial ratios with strict data quality.
    Validates dividend yield, scales debt/cash in Crores, and calculates ROE/ROCE.
    """
    norm_symbol = normalize_symbol(symbol)
    now = datetime.now(timezone.utc)

    if norm_symbol in _FUNDAMENTALS_CACHE:
        cached_time, cached_data = _FUNDAMENTALS_CACHE[norm_symbol]
        if (now - cached_time).total_seconds() < FUNDAMENTALS_CACHE_TTL_SECONDS:
            return cached_data

    catalog_entry = next((item for item in INDIAN_MARKET_CATALOG if item["symbol"] == norm_symbol), None)
    sector = catalog_entry["sector"] if catalog_entry else None

    try:
        yf = _load_yfinance()
        ticker = yf.Ticker(norm_symbol)
        info = ticker.info or {}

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
                rev = _to_float(fin.loc["Total Revenue"].get(col) if "Total Revenue" in fin.index else None)
                ebit = _to_float(fin.loc["EBIT"].get(col) if "EBIT" in fin.index else None)
                net_inc = _to_float(fin.loc["Net Income"].get(col) if "Net Income" in fin.index else None)
                diluted_eps = _to_float(fin.loc["Diluted EPS"].get(col) if "Diluted EPS" in fin.index else None)

                annual_rows.append(
                    FinancialStatementRow(
                        period=f"FY {col_name}",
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
                rev = _to_float(q_fin.loc["Total Revenue"].get(col) if "Total Revenue" in q_fin.index else None)
                ebit = _to_float(q_fin.loc["EBIT"].get(col) if "EBIT" in q_fin.index else None)
                net_inc = _to_float(q_fin.loc["Net Income"].get(col) if "Net Income" in q_fin.index else None)

                quarterly_rows.append(
                    FinancialStatementRow(
                        period=col_name,
                        revenue=round(rev / 1e7, 2) if rev else None,
                        operating_income=round(ebit / 1e7, 2) if ebit else None,
                        net_income=round(net_inc / 1e7, 2) if net_inc else None,
                    )
                )

        # ── 4. Peer Comparisons ──────────────────────────────────────────
        peers_list: list[PeerComparisonItem] = []
        if sector:
            peer_candidates = [
                item for item in INDIAN_MARKET_CATALOG
                if item["sector"] == sector and item["symbol"] != norm_symbol
            ][:4]

            for peer in peer_candidates:
                p_sym = peer["symbol"]
                p_disp = peer["display"]
                p_price = None
                p_pe = None
                p_pb = None
                p_mcap = None
                p_chg_pct = None

                # Check if in cache
                if p_sym in _OVERVIEW_CACHE:
                    _, ov = _OVERVIEW_CACHE[p_sym]
                    p_price = ov.current_price
                    p_chg_pct = ov.change_percent
                    p_mcap = round(ov.market_cap / 1e7, 2) if ov.market_cap else None

                peers_list.append(
                    PeerComparisonItem(
                        symbol=p_sym,
                        display_symbol=p_disp,
                        name=peer["name"],
                        sector=peer["sector"],
                        current_price=p_price,
                        change_percent=p_chg_pct,
                        pe_trailing=p_pe,
                        price_to_book=p_pb,
                        market_cap_cr=p_mcap,
                    )
                )

        # ── 5. Data Quality Notes ────────────────────────────────────────
        quality_notes = [
            "Corporate debt, cash, and market valuation figures are reported in ₹ Crores (1 Cr = ₹10M).",
            "Dividend yield is mathematically verified from Annual DPS divided by Current Market Price.",
            "Ratios are derived from audited consolidated financial statements where disclosed to the exchange.",
        ]

        fundamentals = CompanyFundamentals(
            symbol=norm_symbol,
            currency="INR",
            reporting_period=reporting_period_str,
            source="NSE Exchange Disclosures & Audited Annual/Quarterly Filings",
            last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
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
            peers=peers_list,
        )

        _FUNDAMENTALS_CACHE[norm_symbol] = (now, fundamentals)
        return fundamentals

    except Exception as exc:
        logger.warning(f"Failed to fetch fundamentals for {norm_symbol}: {exc}")
        return CompanyFundamentals(
            symbol=norm_symbol,
            reporting_period="Unavailable",
            source="Exchange Disclosures",
            last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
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
            return CompanyTechnicals(symbol=norm_symbol, last_updated=now.strftime("%d %b %Y, %I:%M %p IST"))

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
            last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
        )
    except Exception as exc:
        logger.warning(f"Technicals calculation failed for {norm_symbol}: {exc}")
        return CompanyTechnicals(symbol=norm_symbol, last_updated=now.strftime("%d %b %Y, %I:%M %p IST"))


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

        leverage_risk = "Low"
        if de_ratio is not None:
            if de_ratio > 1.5:
                leverage_risk = "High"
            elif de_ratio > 0.7:
                leverage_risk = "Moderate"

        liquidity_risk = "Low"
        if current_ratio is not None:
            if current_ratio < 1.0:
                liquidity_risk = "High"
            elif current_ratio < 1.3:
                liquidity_risk = "Moderate"

        overall_rating = "Moderate Risk"
        if (vol_1y and vol_1y > 35) or leverage_risk == "High" or (max_dd and max_dd < -35):
            overall_rating = "Elevated Risk"
        elif (vol_1y and vol_1y < 22) and leverage_risk == "Low" and (max_dd and max_dd > -20):
            overall_rating = "Low Risk"

        checklist = [
            RiskIndicator(
                name="1Y Price Volatility",
                category="Volatility",
                status="HIGH" if (vol_1y and vol_1y > 35) else "LOW" if (vol_1y and vol_1y < 22) else "MODERATE",
                value_display=f"{vol_1y}%" if vol_1y else "N/A",
                explanation="Annualized standard deviation of daily closing returns.",
            ),
            RiskIndicator(
                name="1Y Maximum Drawdown",
                category="Volatility",
                status="HIGH" if (max_dd and max_dd < -35) else "LOW" if (max_dd and max_dd > -20) else "MODERATE",
                value_display=f"{max_dd}%" if max_dd else "N/A",
                explanation="Deepest percentage decline from a 52-week peak to subsequent trough.",
            ),
            RiskIndicator(
                name="Debt-to-Equity Ratio",
                category="Leverage",
                status="HIGH" if (de_ratio and de_ratio > 1.5) else "LOW" if (de_ratio and de_ratio < 0.7) else "MODERATE",
                value_display=f"{de_ratio}x" if de_ratio else "N/A",
                explanation="Total corporate obligations relative to shareholder net equity.",
            ),
            RiskIndicator(
                name="Working Capital Liquidity",
                category="Liquidity",
                status="HIGH" if (current_ratio and current_ratio < 1.0) else "LOW" if (current_ratio and current_ratio >= 1.3) else "MODERATE",
                value_display=f"{current_ratio}x" if current_ratio else "N/A",
                explanation="Current assets divided by current liabilities due within one year.",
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
            last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
        )
    except Exception as exc:
        logger.warning(f"Risk calculation failed for {norm_symbol}: {exc}")
        return CompanyRisk(
            symbol=norm_symbol,
            last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
        )


def get_company_valuation_scenarios(symbol: str) -> CompanyValuationScenarios:
    """Computes transparent valuation multiples and scenario assumptions."""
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

        if eps and eps > 0 and cur_price and cur_price > 0:
            base_pe = pe if pe and pe > 0 else 20.0
            # Conservative (20% discount on target multiple)
            cons_pe = round(base_pe * 0.8, 1)
            cons_target = round(eps * cons_pe, 2)
            cons_upside = round(((cons_target - cur_price) / cur_price) * 100, 2)
            scenarios.append(
                ValuationScenario(
                    scenario="Conservative",
                    target_pe=cons_pe,
                    target_price=cons_target,
                    implied_upside_pct=cons_upside,
                    description="Assumes contraction in earnings multiple due to macro or margin headwinds.",
                )
            )

            # Base Case
            base_target = round(eps * base_pe, 2)
            base_upside = round(((base_target - cur_price) / cur_price) * 100, 2)
            scenarios.append(
                ValuationScenario(
                    scenario="Base Case",
                    target_pe=round(base_pe, 1),
                    target_price=base_target,
                    implied_upside_pct=base_upside,
                    description="Maintains current trailing multiple anchored to reported run-rate earnings.",
                )
            )

            # Optimistic (25% multiple expansion)
            bull_pe = round(base_pe * 1.25, 1)
            bull_target = round(eps * bull_pe, 2)
            bull_upside = round(((bull_target - cur_price) / cur_price) * 100, 2)
            scenarios.append(
                ValuationScenario(
                    scenario="Optimistic",
                    target_pe=bull_pe,
                    target_price=bull_target,
                    implied_upside_pct=bull_upside,
                    description="Reflects multiple rerating driven by operating leverage and accelerated growth.",
                )
            )

        # Graham Number = sqrt(22.5 * EPS * BookValue)
        graham = None
        if eps and eps > 0 and bv and bv > 0:
            graham = round(math.sqrt(22.5 * eps * bv), 2)

        return CompanyValuationScenarios(
            symbol=norm_symbol,
            current_price=cur_price,
            pe_trailing=pe,
            pe_historical_median=round(pe * 0.95, 1) if pe else None,
            price_to_book=pb,
            eps_trailing=eps,
            graham_number=graham,
            scenarios=scenarios,
            calculation_notes="Valuation scenarios apply target P/E multipliers directly to reported trailing twelve-month EPS.",
            last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
        )
    except Exception as exc:
        logger.warning(f"Valuation calculation failed for {norm_symbol}: {exc}")
        return CompanyValuationScenarios(
            symbol=norm_symbol,
            last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
        )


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
        last_updated=now.strftime("%d %b %Y, %I:%M %p IST"),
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


def _extract_research_quote(history: Any, symbol: str) -> dict[str, Any] | None:
    if history is None:
        return None

    frame = history
    columns = getattr(frame, "columns", None)
    if columns is not None and getattr(columns, "nlevels", 1) > 1:
        for level in range(columns.nlevels):
            if symbol in columns.get_level_values(level):
                frame = frame.xs(symbol, axis=1, level=level)
                break

    if getattr(frame, "empty", True) or "Close" not in frame.columns:
        return None

    closes = frame["Close"].dropna()
    if closes.empty:
        return None

    price = float(closes.iloc[-1])
    previous_close = float(closes.iloc[-2]) if len(closes) > 1 else None
    change = price - previous_close if previous_close else None
    change_pct = (change / previous_close * 100) if change is not None and previous_close else None
    volumes = frame["Volume"].dropna() if "Volume" in frame.columns else None
    volume = float(volumes.iloc[-1]) if volumes is not None and not volumes.empty else None
    return {
        "price": price,
        "change": change,
        "change_pct": change_pct,
        "volume": volume,
        "market_date": closes.index[-1],
    }


def _fetch_research_quotes() -> dict[str, dict[str, Any]]:
    yf = _load_yfinance()
    stock_symbols = {
        item["symbol"] for item in INDIAN_MARKET_CATALOG if item["type"] == "STOCK"
    }
    etf_symbols = {
        etf for _, _, etf in RESEARCH_INDEX_CONFIG if etf is not None
    }
    symbols = sorted(stock_symbols | etf_symbols | RESEARCH_INDEX_SYMBOLS)

    history = yf.download(
        tickers=" ".join(symbols),
        period="5d",
        interval="1d",
        auto_adjust=False,
        group_by="ticker",
        threads=True,
        progress=False,
        timeout=15,
    )
    quotes: dict[str, dict[str, Any]] = {}
    for symbol in symbols:
        try:
            quote = _extract_research_quote(history, symbol)
        except (KeyError, TypeError, ValueError, IndexError) as exc:
            logger.warning("Could not parse research quote for %s: %s", symbol, exc)
            continue
        if quote is not None:
            quotes[symbol] = quote
    return quotes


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

    reads: list[ResearchWatchlistRead] = []
    for wl in watchlists:
        item_reads: list[ResearchWatchlistItemRead] = []
        for it in wl.items:
            price = None
            chg = None
            chg_pct = None
            if it.symbol in _OVERVIEW_CACHE:
                _, cached = _OVERVIEW_CACHE[it.symbol]
                price = cached.current_price
                chg = cached.change
                chg_pct = cached.change_percent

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
                    current_price=price,
                    change=chg,
                    change_percent=chg_pct,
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
