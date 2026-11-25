from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

ConcentrationLevel = Literal["well_diversified", "moderately_concentrated", "concentrated"]
SectorStance = Literal["overweight", "balanced", "underweight"]
SectorOutlook = Literal["positive", "neutral", "cautious"]


class AllocationSlice(BaseModel):
    key: str
    label: str
    value: float
    invested: float
    pnl: float
    return_pct: float | None
    weight_pct: float  # % of the whole portfolio
    share_pct: float  # % of the group it belongs to (equity sectors/caps/styles: % of equity; else = weight_pct)
    holdings_count: int
    symbols: list[str] = Field(default_factory=list)
    # Change in portfolio weight (percentage points) vs ~1 and ~3 months ago; None if no history that far back.
    weight_change_1m_pp: float | None = None
    weight_change_3m_pp: float | None = None


class HoldingSlice(BaseModel):
    id: int
    symbol: str
    market_symbol: str  # key into security_classifications (e.g. CDSL.NS, 122639)
    name: str
    instrument: str  # Stock / ETF / Mutual Fund / Other
    asset_class: str  # economic exposure label (AI)
    sector: str
    industry: str
    market_cap: str
    style: str
    theme: str | None
    rationale: str | None
    classified_by: Literal["ai", "user", "pending"]
    value: float
    invested: float
    pnl: float
    return_pct: float | None
    weight_pct: float
    pnl_contribution_pct: float | None  # share of total portfolio P&L


class ClassificationStatus(BaseModel):
    classified: int
    total: int
    error: str | None = None


class ConcentrationMetrics(BaseModel):
    """Single-company risk. Funds/ETFs/gold are already diversified, so they are excluded
    from the position metrics (weights are still % of the WHOLE portfolio)."""

    level: ConcentrationLevel
    reasons: list[str]
    direct_equity_pct: float  # share of the portfolio in individual stocks
    largest_stock: str | None
    top1_weight_pct: float
    top3_weight_pct: float
    top5_weight_pct: float
    effective_holdings: float  # within direct stocks: 1 / Σ w², "behaves like N equal-sized stocks"
    largest_sector: str | None
    largest_sector_weight_pct: float
    equity_sector_count: int
    holdings_count: int


class HistoryPoint(BaseModel):
    date: date
    value: float
    invested: float
    exposures: dict[str, float]  # asset-class label -> value (INR)
    sectors: dict[str, float]  # equity sector label -> value (INR)


class StocksAIViewResponse(BaseModel):
    as_of: datetime
    total_value: float
    total_invested: float
    total_pnl: float
    total_return_pct: float | None
    exposures: list[AllocationSlice]  # Indian equity / International equity / Debt / Gold / ...
    instruments: list[AllocationSlice]  # Stocks / ETFs / Mutual funds / Other
    sectors: list[AllocationSlice]  # equity only; share_pct = % of equity
    market_caps: list[AllocationSlice]  # equity only
    styles: list[AllocationSlice]  # equity only
    holdings: list[HoldingSlice]
    classification: ClassificationStatus
    concentration: ConcentrationMetrics
    history: list[HistoryPoint]
    history_since: date | None
    history_rebuilt: bool
    history_notes: list[str] = Field(default_factory=list)


# ── AI sector report ────────────────────────────────────────────────────────


class SectorTake(BaseModel):
    sector: str
    stance: SectorStance
    outlook: SectorOutlook
    comment: str


class SectorNote(BaseModel):
    title: str
    detail: str


class SectorInsightsContent(BaseModel):
    headline: str
    summary: str
    sectors: list[SectorTake] = Field(default_factory=list)
    risks: list[SectorNote] = Field(default_factory=list)
    ideas: list[SectorNote] = Field(default_factory=list)
    missing_sectors: list[str] = Field(default_factory=list)


class SectorInsightsRead(BaseModel):
    id: int
    created_at: datetime
    model_id: str
    cached: bool
    concentration_level: ConcentrationLevel
    content: SectorInsightsContent
