from datetime import datetime

from sqlalchemy import JSON, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AIInsightReport(Base):
    """Saved AI-written insights about the owner's own portfolio and spending."""

    __tablename__ = "ai_insight_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # "portfolio" (dashboard card) | "sector_allocation" (Stocks → AI View)
    report_type: Mapped[str] = mapped_column(String(32), nullable=False, default="portfolio", server_default="portfolio")
    model_id: Mapped[str] = mapped_column(String(100), nullable=False)
    prompt_version: Mapped[str] = mapped_column(String(30), nullable=False)
    # Exactly what was sent to the model (percentages/ratios only, no ₹ amounts).
    context_snapshot: Mapped[dict] = mapped_column(JSON, nullable=False)
    content: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
