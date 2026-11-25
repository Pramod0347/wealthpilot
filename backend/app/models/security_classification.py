from datetime import datetime

from sqlalchemy import JSON, CheckConstraint, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

ASSET_CLASSES = ("indian_equity", "international_equity", "debt", "gold", "hybrid", "other")
MARKET_CAPS = ("large", "mid", "small", "multi", "none")
STYLES = ("defensive", "cyclical", "growth", "mixed", "none")


class SecurityClassification(Base):
    """How a tradable security is categorised (one row per market symbol, shared by all holdings of it).

    Written by the AI from public evidence (Yahoo profile / MFAPI scheme category), or by the
    user as an override (`source="user"`, never overwritten by the AI).
    """

    __tablename__ = "security_classifications"
    __table_args__ = (
        CheckConstraint(f"asset_class IN {ASSET_CLASSES}", name="ck_security_classifications_asset_class"),
        CheckConstraint(f"market_cap IN {MARKET_CAPS}", name="ck_security_classifications_market_cap"),
        CheckConstraint(f"style IN {STYLES}", name="ck_security_classifications_style"),
        CheckConstraint("source IN ('ai', 'user')", name="ck_security_classifications_source"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    market_symbol: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    asset_class: Mapped[str] = mapped_column(String(24), nullable=False)
    sector: Mapped[str] = mapped_column(String(48), nullable=False)
    industry: Mapped[str] = mapped_column(String(80), nullable=False)
    market_cap: Mapped[str] = mapped_column(String(8), nullable=False)
    style: Mapped[str] = mapped_column(String(12), nullable=False)
    theme: Mapped[str | None] = mapped_column(String(80), nullable=True)
    rationale: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    source: Mapped[str] = mapped_column(String(8), nullable=False, default="ai")
    model_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    prompt_version: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
