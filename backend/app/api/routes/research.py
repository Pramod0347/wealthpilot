from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_auth
from app.core.database import get_db
from app.schemas.research import (
    AIResearchReportRead,
    CompanyFinancialRatios,
    CompanyFundamentals,
    CompanyOverview,
    CompanyResearchBundle,
    CompanyRisk,
    CompanyTechnicals,
    CompanyValuationScenarios,
    MarketNewsFeed,
    PeerComparisonItem,
    IPOListingsResponse,
    IPORiskAnalysis,
    IPORiskAnalysisRequest,
    ResearchHomeData,
    ResearchSearchResult,
    ResearchWatchlistCreate,
    ResearchWatchlistItemCreate,
    ResearchWatchlistItemRead,
    ResearchWatchlistRead,
    ResearchWatchlistUpdate,
    SavedResearchNoteCreate,
    SavedResearchNoteRead,
    SavedResearchNoteUpdate,
)
from app.services.research_service import (
    add_watchlist_item,
    create_saved_research_note,
    create_watchlist,
    delete_saved_research_note,
    delete_watchlist,
    delete_watchlist_item,
    get_company_financial_ratios,
    get_company_fundamentals,
    get_company_overview,
    get_company_peers,
    get_company_research_bundle,
    get_company_risk,
    get_company_technicals,
    get_company_valuation_scenarios,
    get_research_home_data,
    list_saved_research_notes,
    list_watchlists,
    normalize_symbol,
    search_symbols,
    update_saved_research_note,
    update_watchlist,
)
from app.services.ai_research_service import (
    AIResearchInvalidSymbol,
    AIResearchProviderFailure,
    AIResearchUnavailable,
    generate_or_get_report,
    list_reports,
)
from app.services.market_news_service import get_market_news_feed
from app.services.ipo_service import (
    IPOAIProviderFailure,
    IPOAIUnavailable,
    IPODataSourceError,
    analyze_ipo_risk,
    get_ipo_listings,
)
from app.services.price_history_service import PriceHistoryError, fetch_price_history

router = APIRouter(prefix="/research", tags=["research"])


@router.get("/ipos", response_model=IPOListingsResponse)
def get_ipos(
    board: str = Query(default="mainboard", pattern="^(mainboard|sme)$"),
    refresh: bool = Query(default=False, description="Fetch a fresh public IPO snapshot"),
) -> IPOListingsResponse:
    try:
        return IPOListingsResponse.model_validate(get_ipo_listings(board, refresh=refresh))
    except IPODataSourceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.post("/ipos/analyze", response_model=IPORiskAnalysis)
def analyze_ipo(payload: IPORiskAnalysisRequest) -> IPORiskAnalysis:
    try:
        return analyze_ipo_risk(payload)
    except IPOAIUnavailable as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except IPOAIProviderFailure as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.post("/asset/{symbol}/ai-reports", response_model=AIResearchReportRead)
def generate_asset_ai_research_report(
    symbol: str,
    refresh: bool = Query(default=False, description="Generate a new report even when an identical recent report exists"),
    db: Session = Depends(get_db),
) -> AIResearchReportRead:
    """Generate a saved, public-data-only AI interpretation for a catalogued Indian asset."""
    try:
        return generate_or_get_report(db, symbol, force_refresh=refresh)
    except AIResearchInvalidSymbol as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except AIResearchUnavailable as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except AIResearchProviderFailure as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not prepare public research data for AI analysis.",
        ) from exc


@router.get("/asset/{symbol}/ai-reports", response_model=list[AIResearchReportRead])
def get_asset_ai_research_reports(
    symbol: str,
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> list[AIResearchReportRead]:
    """Return saved report history for a catalogued Indian stock or ETF."""
    try:
        return list_reports(db, symbol, limit=limit)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not load AI research history for this asset.",
        ) from exc


@router.get("/home", response_model=ResearchHomeData)
def get_market_research_home(
    refresh: bool = Query(default=False, description="Fetch a fresh market snapshot"),
) -> ResearchHomeData:
    """
    Returns aggregated discovery homepage data:
    - Major Market Indices (Nifty 50, Sensex, Bank Nifty, Nifty IT, Gold, Nasdaq 100)
    - Top gainers, losers and volume leaders in the tracked-stock universe
    - A rule-based summary of available index changes
    """
    try:
        return get_research_home_data(force_refresh=refresh)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load research homepage: {exc}",
        ) from exc


@router.get("/market-news", response_model=MarketNewsFeed)
def get_market_news(
    refresh: bool = Query(default=False, description="Fetch fresh headlines and explainer"),
) -> MarketNewsFeed:
    """Today's market headlines plus a short "why the market rose/fell today" explainer."""
    try:
        return get_market_news_feed(force_refresh=refresh)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load market news: {exc}",
        ) from exc


@router.get("/search", response_model=list[ResearchSearchResult])
def search_market_symbols(
    q: str = Query(default="", description="Search query ticker or company name"),
    asset_type: str = Query(default="ALL", description="ALL, STOCK, or ETF"),
) -> list[ResearchSearchResult]:
    """Search Indian stocks and ETFs catalog with sub-millisecond response."""
    return search_symbols(query=q, asset_type=asset_type)


@router.get("/asset/{symbol}", response_model=CompanyResearchBundle)
def get_symbol_research_bundle(
    symbol: str,
    refresh: bool = Query(default=False, description="Fetch a fresh quote instead of using the quote cache"),
) -> CompanyResearchBundle:
    """
    Return an asset research bundle; quote data is cached briefly, while fundamentals
    use a longer cache. Set refresh=true to bypass the quote cache.
    """
    try:
        return get_company_research_bundle(symbol, force_refresh=refresh)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch research bundle for {symbol}: {exc}",
        ) from exc


@router.get("/asset/{symbol}/peers", response_model=list[PeerComparisonItem])
def get_symbol_peers(symbol: str) -> list[PeerComparisonItem]:
    """Price, P/E and P/B for up to four companies in the same sector (loaded separately from the page)."""
    return get_company_peers(symbol)


@router.get("/overview/{symbol}", response_model=CompanyOverview)
def get_symbol_overview(symbol: str) -> CompanyOverview:
    """Returns company overview, current price, day high/low, 52W range and business description."""
    try:
        return get_company_overview(symbol)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch overview for {symbol}: {exc}",
        ) from exc


@router.get("/financials/{symbol}", response_model=CompanyFundamentals)
def get_symbol_financials(symbol: str) -> CompanyFundamentals:
    """Backward-compatible alias for /fundamentals."""
    try:
        return get_company_fundamentals(symbol)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch financials for {symbol}: {exc}",
        ) from exc


@router.get("/fundamentals/{symbol}", response_model=CompanyFundamentals)
def get_symbol_fundamentals(symbol: str) -> CompanyFundamentals:
    """Returns validated valuation multiples, ROE/ROCE, debt/cash in Crores, multi-period statements & peers."""
    try:
        return get_company_fundamentals(symbol)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch fundamentals for {symbol}: {exc}",
        ) from exc


@router.get("/technicals/{symbol}", response_model=CompanyTechnicals)
def get_symbol_technicals(symbol: str) -> CompanyTechnicals:
    """Returns mathematically derived 20/50/200 SMA, RSI 14, MACD, Volume analysis & Pivot support/resistance."""
    try:
        return get_company_technicals(symbol)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch technicals for {symbol}: {exc}",
        ) from exc


@router.get("/risk/{symbol}", response_model=CompanyRisk)
def get_symbol_risk(symbol: str) -> CompanyRisk:
    """Returns 1Y annualized volatility, max drawdown, leverage & liquidity risk checklist."""
    try:
        return get_company_risk(symbol)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch risk metrics for {symbol}: {exc}",
        ) from exc


@router.get("/valuation/{symbol}", response_model=CompanyValuationScenarios)
def get_symbol_valuation(symbol: str) -> CompanyValuationScenarios:
    """Returns valuation ratios and what analysts' low, average and high targets imply."""
    try:
        return get_company_valuation_scenarios(symbol)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch valuation scenarios for {symbol}: {exc}",
        ) from exc


@router.get("/price-history")
def get_symbol_price_history(
    symbol: str = Query(..., description="Stock/ETF ticker, e.g. RELIANCE.NS, NIFTYBEES.NS"),
    range: str = Query(default="1Y", description="1W|1M|3M|6M|1Y|3Y|5Y|ALL"),
) -> list[dict]:
    """
    Returns OHLCV price history for any stock or ETF symbol for charting.
    Shape: [{"time": "YYYY-MM-DD", "open", "high", "low", "close", "volume"}, ...]
    """
    norm_symbol = normalize_symbol(symbol)
    try:
        return fetch_price_history(norm_symbol, range_key=range)
    except PriceHistoryError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not load price history for {norm_symbol}: {exc}",
        ) from exc


# ── Watchlist Endpoints ────────────────────────────────────────────────────────

@router.get("/watchlists", response_model=list[ResearchWatchlistRead])
def get_watchlists(db: Session = Depends(get_db)) -> list[ResearchWatchlistRead]:
    """List all watchlists with enriched market prices for each tracked ticker."""
    return list_watchlists(db)


@router.post("/watchlists", response_model=ResearchWatchlistRead, status_code=status.HTTP_201_CREATED)
def create_new_watchlist(payload: ResearchWatchlistCreate, db: Session = Depends(get_db)) -> ResearchWatchlistRead:
    return create_watchlist(db, payload)


@router.patch("/watchlists/{watchlist_id}", response_model=ResearchWatchlistRead)
def update_existing_watchlist(
    watchlist_id: int, payload: ResearchWatchlistUpdate, db: Session = Depends(get_db)
) -> ResearchWatchlistRead:
    try:
        return update_watchlist(db, watchlist_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.delete("/watchlists/{watchlist_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_existing_watchlist(watchlist_id: int, db: Session = Depends(get_db)) -> None:
    try:
        delete_watchlist(db, watchlist_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/watchlists/{watchlist_id}/items", response_model=ResearchWatchlistItemRead, status_code=status.HTTP_201_CREATED)
def add_item_to_watchlist(
    watchlist_id: int, payload: ResearchWatchlistItemCreate, db: Session = Depends(get_db)
) -> ResearchWatchlistItemRead:
    try:
        return add_watchlist_item(db, watchlist_id, payload)
    except ValueError as exc:
        msg = str(exc)
        if "already in this watchlist" in msg:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=msg) from exc
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=msg) from exc


@router.delete("/watchlists/{watchlist_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_item_from_watchlist(watchlist_id: int, item_id: int, db: Session = Depends(get_db)) -> None:
    try:
        delete_watchlist_item(db, watchlist_id, item_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


# ── Saved Research Notes Endpoints ─────────────────────────────────────────────

@router.get("/notes", response_model=list[SavedResearchNoteRead])
def get_saved_research_notes(
    symbol: str | None = Query(default=None, description="Optional symbol filter"),
    db: Session = Depends(get_db),
) -> list[SavedResearchNoteRead]:
    """List saved research notes and investment theses."""
    return list_saved_research_notes(db, symbol=symbol)


@router.post("/notes", response_model=SavedResearchNoteRead, status_code=status.HTTP_201_CREATED)
def create_new_research_note(payload: SavedResearchNoteCreate, db: Session = Depends(get_db)) -> SavedResearchNoteRead:
    return create_saved_research_note(db, payload)


@router.patch("/notes/{note_id}", response_model=SavedResearchNoteRead)
def update_existing_research_note(
    note_id: int, payload: SavedResearchNoteUpdate, db: Session = Depends(get_db)
) -> SavedResearchNoteRead:
    try:
        return update_saved_research_note(db, note_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.delete("/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_existing_research_note(note_id: int, db: Session = Depends(get_db)) -> None:
    try:
        delete_saved_research_note(db, note_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
