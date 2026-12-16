from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.marriage_plan import MarriageBudgetCategory

GoalType = Literal["emergency_fund", "travel", "retirement", "house", "vehicle", "education", "marriage", "custom"]
GoalLinkedSourceType = Literal["manual", "bank_accounts", "holdings", "fixed_savings", "total_networth", "home_contributions"]
GoalPriority = Literal["low", "medium", "high"]
GoalLifecycleStatus = Literal["active", "achieved", "paused", "cancelled"]
GoalProgressStatus = Literal["completed", "on_track", "watch", "behind", "unknown"]
GoalAchievementType = Literal["planned_goal", "big_purchase", "gift", "travel", "asset_purchase", "other"]
GoalPaymentSource = Literal["bank", "credit_card", "cash", "mixed", "other"]


class FinancialGoalBase(BaseModel):
    name: str
    goal_type: GoalType
    target_amount: Decimal
    current_amount: Decimal = Decimal("0")
    target_date: date | None = None
    linked_source_type: GoalLinkedSourceType | None = None
    linked_source_ids: list[int] | None = None
    linked_source_types: list[GoalLinkedSourceType] | None = None
    linked_source_map: dict[str, list[int]] | None = None
    priority: GoalPriority | None = None
    notes: str | None = None
    status: GoalLifecycleStatus = "active"
    achieved_date: date | None = None
    achieved_amount: Decimal | None = None
    achievement_type: GoalAchievementType | None = None
    payment_source: GoalPaymentSource | None = None
    is_big_purchase: bool = False
    is_emi: bool = False
    emi_monthly_amount: Decimal | None = None
    emi_total_months: int | None = None
    emi_processing_fee: Decimal | None = None
    emi_processing_fee_gst: Decimal | None = None
    purchase_notes: str | None = None
    is_active: bool = True


class GoalMarriageLink(BaseModel):
    """How a goal should be linked to the marriage budget, saved together with the goal."""

    mode: Literal["none", "existing_item", "new_item"]
    item_id: int | None = None
    category: MarriageBudgetCategory = "other"
    # The item the goal was linked to when the user opened the form.
    replaces_item_id: int | None = None

    @model_validator(mode="after")
    def _require_item(self) -> GoalMarriageLink:
        if self.mode == "existing_item" and self.item_id is None:
            raise ValueError("Select a marriage budget item.")
        return self


class FinancialGoalCreate(FinancialGoalBase):
    client_request_id: str | None = Field(default=None, min_length=1, max_length=64)
    marriage_link: GoalMarriageLink | None = None


class FinancialGoalUpdate(BaseModel):
    name: str | None = None
    goal_type: GoalType | None = None
    target_amount: Decimal | None = None
    current_amount: Decimal | None = None
    target_date: date | None = None
    linked_source_type: GoalLinkedSourceType | None = None
    linked_source_ids: list[int] | None = None
    linked_source_types: list[GoalLinkedSourceType] | None = None
    linked_source_map: dict[str, list[int]] | None = None
    priority: GoalPriority | None = None
    notes: str | None = None
    status: GoalLifecycleStatus | None = None
    achieved_date: date | None = None
    achieved_amount: Decimal | None = None
    achievement_type: GoalAchievementType | None = None
    payment_source: GoalPaymentSource | None = None
    is_big_purchase: bool | None = None
    is_emi: bool | None = None
    emi_monthly_amount: Decimal | None = None
    emi_total_months: int | None = None
    emi_processing_fee: Decimal | None = None
    emi_processing_fee_gst: Decimal | None = None
    purchase_notes: str | None = None
    is_active: bool | None = None
    marriage_link: GoalMarriageLink | None = None


class MarkGoalAchievedRequest(BaseModel):
    achieved_date: date
    achieved_amount: Decimal
    achievement_type: GoalAchievementType
    payment_source: GoalPaymentSource
    purchase_notes: str | None = None


class QuickAchievementCreate(BaseModel):
    name: str
    goal_type: GoalType = "custom"
    achieved_amount: Decimal
    achieved_date: date
    achievement_type: GoalAchievementType
    payment_source: GoalPaymentSource
    purchase_notes: str | None = None


class FinancialGoalRead(FinancialGoalBase):
    id: int
    resolved_current_amount: Decimal = Decimal("0")
    progress_pct: Decimal = Decimal("0")
    shortfall_amount: Decimal = Decimal("0")
    months_remaining: int | None = None
    required_monthly_saving: Decimal | None = None
    progress_status: GoalProgressStatus = "unknown"
    is_achieved: bool = False
    final_amount: Decimal = Decimal("0")
    variance_amount: Decimal = Decimal("0")
    variance_pct: Decimal | None = None
    home_contributions_total: Decimal = Decimal("0")
    linked_contributions_count: int = 0
    marriage_budget_item_id: int | None = None
    marriage_budget_item_title: str | None = None
    marriage_budget_category: str | None = None
    marriage_plan_name: str | None = None
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class FinancialGoalSummary(BaseModel):
    active_goals_count: int = 0
    achieved_goals_count: int = 0
    total_target_amount: Decimal = Decimal("0")
    total_current_amount: Decimal = Decimal("0")
    total_shortfall_amount: Decimal = Decimal("0")
    average_progress_pct: Decimal = Decimal("0")
    monthly_saving_needed_total: Decimal = Decimal("0")
    largest_shortfall_goal_name: str | None = None
    largest_shortfall_amount: Decimal = Decimal("0")
    total_achieved_amount: Decimal = Decimal("0")
    big_purchases_count: int = 0
    this_year_achieved_amount: Decimal = Decimal("0")
    average_achieved_amount: Decimal = Decimal("0")
    recent_achieved_goal: FinancialGoalRead | None = None
    status_counts: dict[str, int] = Field(default_factory=dict)
    top_goals: list[FinancialGoalRead] = Field(default_factory=list)
