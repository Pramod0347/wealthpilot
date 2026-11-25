from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.analytics import AnalyticsSummaryResponse
from app.services.analytics_service import build_analytics_summary
from app.schemas.financial_health import FinancialAIReportRead, FinancialHealthMetrics
from app.services.financial_ai_service import generate_financial_report, get_latest_financial_report
from app.services.financial_health_service import build_financial_health
from app.services.portfolio_insights_service import InsightsProviderFailure, InsightsRateLimited, InsightsUnavailable

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/summary", response_model=AnalyticsSummaryResponse)
def get_analytics_summary(db: Session = Depends(get_db)) -> AnalyticsSummaryResponse:
    return build_analytics_summary(db)


@router.get("/health", response_model=FinancialHealthMetrics)
def get_financial_health(db: Session = Depends(get_db)) -> FinancialHealthMetrics:
    """Deterministic health score and metrics (no AI)."""
    return build_financial_health(db)


@router.get("/ai/latest", response_model=FinancialAIReportRead | None)
def get_latest_financial_ai(db: Session = Depends(get_db)) -> FinancialAIReportRead | None:
    """Most recent saved AI analysis; never calls the model."""
    return get_latest_financial_report(db)


@router.post("/ai", response_model=FinancialAIReportRead)
def create_financial_ai(refresh: bool = Query(default=False), db: Session = Depends(get_db)) -> FinancialAIReportRead:
    """Reuse the analysis from the last 12 hours, or generate a new one (refresh=true forces it)."""
    try:
        return generate_financial_report(db, refresh=refresh)
    except InsightsUnavailable as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from None
    except InsightsRateLimited as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from None
    except InsightsProviderFailure as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from None
