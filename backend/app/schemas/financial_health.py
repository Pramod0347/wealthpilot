from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

PillarKey = Literal["savings", "emergency", "credit", "investing", "goals"]
Verdict = Literal["strong", "okay", "weak"]
Impact = Literal["high", "medium", "low"]
SpendType = Literal["need", "want", "saving", "debt"]
SurplusBucket = Literal["emergency_fund", "goals", "investing", "debt_paydown", "lifestyle"]


# ── Deterministic metrics (Python only) ─────────────────────────────────────


class Pillar(BaseModel):
    key: PillarKey
    label: str
    score: int  # 0-100
    metric: str  # human-readable headline number, e.g. "3.6 months"
    detail: str


class MonthPoint(BaseModel):
    month: str
    income: float
    expense: float
    savings: float
    savings_rate: float | None


class CategoryStat(BaseModel):
    category: str
    avg_monthly: float
    share_of_spend_pct: float
    share_of_income_pct: float | None
    last_month: float
    change_vs_avg_pct: float | None


class MixSlice(BaseModel):
    key: str
    label: str
    value: float
    pct: float


class CardStat(BaseModel):
    ref: str  # "Card A" — what the AI sees
    name: str  # real name, UI only
    limit: float
    used: float
    utilization_pct: float
    due: float
    due_date: date | None
    status: str


class GoalStat(BaseModel):
    ref: str  # "Goal 1" — what the AI sees
    name: str  # real name, UI only
    target: float
    current: float
    progress_pct: float
    status: str
    months_remaining: int | None
    required_monthly: float | None
    required_pct_of_surplus: float | None


class FinancialHealthMetrics(BaseModel):
    as_of: datetime
    score: int
    grade: Literal["Excellent", "Good", "Fair", "Needs work"]
    pillars: list[Pillar]
    net_worth: float
    total_assets: float
    total_liabilities: float
    asset_mix: list[MixSlice]
    investment_exposure: list[MixSlice]  # equity / debt / gold of market investments (AI-classified)
    months: list[MonthPoint]  # completed months only, oldest first
    months_used: int
    avg_income: float
    avg_expense: float
    avg_surplus: float
    avg_savings_rate: float | None
    emergency_months: float | None
    liquid_cash: float
    categories: list[CategoryStat]
    income_sources: list[MixSlice]
    cards: list[CardStat]
    card_utilization_pct: float | None
    goals: list[GoalStat]
    data_gaps: list[str] = Field(default_factory=list)


# ── AI report ───────────────────────────────────────────────────────────────


class PillarTake(BaseModel):
    key: PillarKey
    verdict: Verdict
    insight: str
    action: str


class Priority(BaseModel):
    title: str
    detail: str
    impact: Impact
    pillar: PillarKey


class SurplusSlice(BaseModel):
    bucket: SurplusBucket
    pct: float
    monthly_amount: float  # computed in Python from the user's average surplus — never by the model
    reason: str


class SpendTypeItem(BaseModel):
    category: str
    type: SpendType


class SpendSplit(BaseModel):
    type: SpendType
    share_of_spend_pct: float
    share_of_income_pct: float | None


class GoalNote(BaseModel):
    goal_ref: str
    note: str


class FinancialAIContent(BaseModel):
    headline: str
    summary: str
    pillars: list[PillarTake] = Field(default_factory=list)
    priorities: list[Priority] = Field(default_factory=list)
    surplus_plan: list[SurplusSlice] = Field(default_factory=list)
    spending_types: list[SpendTypeItem] = Field(default_factory=list)
    spend_split: list[SpendSplit] = Field(default_factory=list)
    spending_insight: str = ""
    goal_notes: list[GoalNote] = Field(default_factory=list)
    watchouts: list[str] = Field(default_factory=list)


class FinancialAIReportRead(BaseModel):
    id: int
    created_at: datetime
    model_id: str
    cached: bool
    score_at_generation: int
    content: FinancialAIContent
