from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.day_change import DayChangeResponse
from app.schemas.portfolio_intelligence import PortfolioIntelligenceResponse
from app.schemas.portfolio_snapshot import PerformanceRange, PortfolioPerformanceResponse, PortfolioSnapshotRead
from app.services.day_change_service import get_day_change
from app.services.portfolio_intelligence_service import build_portfolio_intelligence
from app.services.portfolio_snapshot_service import get_portfolio_performance, upsert_today_snapshot
from app.schemas.stock_analytics import StocksAIViewResponse
from app.services.holding_history_service import rebuild_history
from app.services.stock_analytics_service import build_ai_view
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from app.models.security_classification import ASSET_CLASSES, MARKET_CAPS, STYLES, SecurityClassification
from app.services.classification_service import SECTORS


class ClassificationOverride(BaseModel):
    asset_class: str | None = None
    sector: str | None = None
    industry: str | None = None
    market_cap: str | None = None
    style: str | None = None
    reset_to_ai: bool = False

router = APIRouter(prefix="/portfolio", tags=["portfolio"])


@router.post("/snapshots/today", response_model=PortfolioSnapshotRead)
def save_today_snapshot(db: Session = Depends(get_db)) -> PortfolioSnapshotRead:
    return upsert_today_snapshot(db)


@router.get("/day-change", response_model=DayChangeResponse)
def portfolio_day_change(db: Session = Depends(get_db)) -> DayChangeResponse:
    """Stocks and ETFs against their previous market close."""
    return get_day_change(db)


@router.get("/performance", response_model=PortfolioPerformanceResponse)
def portfolio_performance(
    time_range: PerformanceRange = Query("6M", alias="range"),
    db: Session = Depends(get_db),
) -> PortfolioPerformanceResponse:
    return get_portfolio_performance(db, time_range)


@router.get("/intelligence", response_model=PortfolioIntelligenceResponse)
def portfolio_intelligence(db: Session = Depends(get_db)) -> PortfolioIntelligenceResponse:
    return build_portfolio_intelligence(db)


@router.get("/ai-view", response_model=StocksAIViewResponse)
def stocks_ai_view(db: Session = Depends(get_db)) -> StocksAIViewResponse:
    """Sector/asset mix, concentration and per-holding history. Lazily backfills history."""
    return build_ai_view(db)


@router.post("/history/rebuild", response_model=StocksAIViewResponse)
def rebuild_holding_history(db: Session = Depends(get_db)) -> StocksAIViewResponse:
    """Recompute every holding's daily history from the ledger and historical prices."""
    rebuild_history(db)
    return build_ai_view(db, ensure=False)


@router.post("/classifications/refresh", response_model=StocksAIViewResponse)
def refresh_classifications(db: Session = Depends(get_db)) -> StocksAIViewResponse:
    """Ask the AI to re-classify every security (manual overrides are kept)."""
    return build_ai_view(db, reclassify=True)


@router.get("/classifications/options")
def classification_options() -> dict[str, list[str]]:
    return {"asset_class": list(ASSET_CLASSES), "sector": list(SECTORS), "market_cap": list(MARKET_CAPS), "style": list(STYLES)}


@router.patch("/classifications/{market_symbol}", response_model=StocksAIViewResponse)
def override_classification(
    market_symbol: str, payload: ClassificationOverride, db: Session = Depends(get_db)
) -> StocksAIViewResponse:
    """Manually correct a category. Overrides are never replaced by the AI; reset_to_ai hands it back."""
    row = db.scalar(select(SecurityClassification).where(SecurityClassification.market_symbol == market_symbol.upper()))
    if row is None:
        raise HTTPException(status_code=404, detail="This security has not been classified yet.")
    if payload.reset_to_ai:
        db.delete(row)
        db.commit()
        return build_ai_view(db)
    allowed = {"asset_class": ASSET_CLASSES, "sector": SECTORS, "market_cap": MARKET_CAPS, "style": STYLES}
    for field, value in payload.model_dump(exclude_none=True, exclude={"reset_to_ai"}).items():
        if field in allowed and value not in allowed[field]:
            raise HTTPException(status_code=422, detail=f"Invalid {field}: {value}")
        setattr(row, field, value.strip()[:80] if field == "industry" else value)
    row.source = "user"
    db.commit()
    return build_ai_view(db, ensure=False)
