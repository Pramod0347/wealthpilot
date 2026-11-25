from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Date, DateTime, ForeignKey, Index, Integer, Numeric, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class HoldingSnapshot(Base):
    """End-of-day position for one holding: the per-asset history behind sector/weight trends.

    Rebuilt deterministically from the investment_transactions ledger plus historical
    closing prices, then topped up daily. Sector and asset class are intentionally not
    copied here; they are read from `holdings` so reclassifying a stock fixes its history.
    """

    __tablename__ = "holding_snapshots"
    __table_args__ = (
        UniqueConstraint("holding_id", "snapshot_date", name="uq_holding_snapshots_holding_date"),
        Index("ix_holding_snapshots_snapshot_date", "snapshot_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    holding_id: Mapped[int] = mapped_column(ForeignKey("holdings.id", ondelete="CASCADE"), nullable=False)
    snapshot_date: Mapped[date] = mapped_column(Date, nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)  # native currency close
    fx_rate_to_inr: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=1)
    invested_inr: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    value_inr: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    source: Mapped[str] = mapped_column(String(16), nullable=False)  # "backfill" | "estimated" (valued at cost, no price data) | "live"
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
