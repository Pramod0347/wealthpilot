from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

InsightCategory = Literal["portfolio", "stocks", "spending", "savings", "goals"]
InsightTone = Literal["positive", "neutral", "warning", "negative"]
OverallTone = Literal["positive", "neutral", "caution", "concern"]
StockVerdict = Literal["has_potential", "mixed", "weak"]
SignalKey = Literal[
    "pe_trailing",
    "pe_forward",
    "roe",
    "revenue_growth_yoy",
    "earnings_growth_yoy",
    "profit_margin",
    "debt_to_equity",
    "price_vs_sma200_pct",
    "rsi_14",
    "from_52w_high_pct",
]

SIGNAL_KEYS: tuple[str, ...] = SignalKey.__args__  # type: ignore[attr-defined]


class InsightItem(BaseModel):
    category: InsightCategory
    tone: InsightTone
    title: str = Field(min_length=1, max_length=120)
    detail: str = Field(min_length=1, max_length=400)
    symbol: str | None = None


class StockWatchItem(BaseModel):
    symbol: str
    verdict: StockVerdict
    reason: str = Field(min_length=1, max_length=400)
    key_signals: list[SignalKey] = Field(default_factory=list, max_length=4)


class PortfolioInsightsContent(BaseModel):
    headline: str = Field(min_length=1, max_length=200)
    overall_tone: OverallTone = "neutral"
    insights: list[InsightItem] = Field(default_factory=list, max_length=6)
    stock_watch: list[StockWatchItem] = Field(default_factory=list, max_length=8)


class HoldingFact(BaseModel):
    """Python-computed facts for a holding, shown next to AI text (never AI-generated)."""

    symbol: str
    name: str
    asset_type: str
    weight_pct: float
    return_pct: float
    signals: dict[str, float | str | None] = Field(default_factory=dict)


class PortfolioInsightsRead(BaseModel):
    id: int
    created_at: datetime
    model_id: str
    cached: bool = False
    spending_month: str | None = None
    holdings: list[HoldingFact] = Field(default_factory=list)
    content: PortfolioInsightsContent
