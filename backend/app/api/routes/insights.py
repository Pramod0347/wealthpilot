from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.insights import PortfolioInsightsRead
from app.schemas.stock_analytics import SectorInsightsRead
from app.services.sector_insights_service import generate_sector_insights, get_latest_sector_insights
from app.services.portfolio_insights_service import (
    InsightsProviderFailure,
    InsightsRateLimited,
    InsightsUnavailable,
    generate_insights,
    get_latest_insights,
)

router = APIRouter(prefix="/insights", tags=["insights"])


def _http_error(exc: Exception) -> HTTPException:
    if isinstance(exc, InsightsUnavailable):
        return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    if isinstance(exc, InsightsRateLimited):
        return HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc))
    return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))


@router.get("/sectors/latest", response_model=SectorInsightsRead | None)
def read_latest_sector_insights(db: Session = Depends(get_db)) -> SectorInsightsRead | None:
    """Most recent saved sector analysis; never calls the AI model."""
    return get_latest_sector_insights(db)


@router.post("/sectors", response_model=SectorInsightsRead)
def create_sector_insights(
    refresh: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> SectorInsightsRead:
    """Reuse the sector analysis from the last 12 hours, or generate a new one."""
    try:
        return generate_sector_insights(db, refresh=refresh)
    except (InsightsUnavailable, InsightsRateLimited, InsightsProviderFailure) as exc:
        raise _http_error(exc) from None


@router.get("/latest", response_model=PortfolioInsightsRead | None)
def read_latest_insights(db: Session = Depends(get_db)) -> PortfolioInsightsRead | None:
    """Most recent saved insights; never calls the AI model."""
    return get_latest_insights(db)


@router.post("", response_model=PortfolioInsightsRead)
def create_insights(
    refresh: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> PortfolioInsightsRead:
    """Reuse insights from the last 12 hours, or generate new ones (refresh=true forces it)."""
    try:
        return generate_insights(db, refresh=refresh)
    except InsightsUnavailable as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from None
    except InsightsRateLimited as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from None
    except InsightsProviderFailure as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from None
