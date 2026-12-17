from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

MarriagePlanStatus = Literal["planning", "confirmed", "completed", "cancelled"]
MarriageBudgetCategory = Literal[
    "venue",
    "catering",
    "gold_jewelry",
    "outfits",
    "photography",
    "decor",
    "entertainment",
    "gifts_favors",
    "travel_stay",
    "honeymoon",
    "rituals",
    "other",
]
MarriageBudgetStatus = Literal["planned", "booked", "partial", "paid"]
FundingSourceType = Literal["bank_account", "fixed_savings", "holding"]
FundingMode = Literal["full", "fixed"]


class MarriageFundingSourceInput(BaseModel):
    source_type: FundingSourceType
    source_id: int
    mode: FundingMode = "full"
    fixed_amount: Decimal | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def _fixed_needs_amount(self) -> MarriageFundingSourceInput:
        if self.mode == "fixed" and self.fixed_amount is None:
            raise ValueError("Enter the amount to count from this source.")
        return self


class MarriageFundingSourceRead(BaseModel):
    id: int
    source_type: FundingSourceType
    source_id: int
    mode: FundingMode
    fixed_amount: Decimal | None = None
    label: str
    live_value: Decimal
    counted_amount: Decimal
    missing: bool = False
    shared_with_goals: list[str] = Field(default_factory=list)


class MarriageBudgetItemBase(BaseModel):
    category: MarriageBudgetCategory = "other"
    title: str
    allocated_amount: Decimal = Field(default=Decimal("0"), ge=0)
    spent_amount: Decimal = Field(default=Decimal("0"), ge=0)
    status: MarriageBudgetStatus = "planned"
    linked_goal_id: int | None = None
    notes: str | None = None


class MarriageBudgetItemCreate(MarriageBudgetItemBase):
    create_financial_goal: bool = False
    goal_priority: Literal["low", "medium", "high"] = "medium"


class MarriageBudgetItemUpdate(BaseModel):
    category: MarriageBudgetCategory | None = None
    title: str | None = None
    allocated_amount: Decimal | None = Field(default=None, ge=0)
    spent_amount: Decimal | None = Field(default=None, ge=0)
    status: MarriageBudgetStatus | None = None
    linked_goal_id: int | None = None
    notes: str | None = None
    create_financial_goal: bool = False


class MarriageBudgetItemRead(MarriageBudgetItemBase):
    id: int
    marriage_plan_id: int
    budget_share_pct: Decimal = Decimal("0")
    remaining_amount: Decimal = Decimal("0")
    linked_goal_name: str | None = None
    linked_goal_target_amount: Decimal | None = None
    linked_goal_current_amount: Decimal | None = None
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class MarriagePlanBase(BaseModel):
    name: str
    wedding_date: date | None = None
    target_budget: Decimal
    father_contribution: Decimal = Field(default=Decimal("0"), ge=0)
    guest_count: int | None = None
    venue_name: str | None = None
    city: str | None = None
    status: MarriagePlanStatus = "planning"
    notes: str | None = None


class MarriagePlanCreate(MarriagePlanBase):
    funding_sources: list[MarriageFundingSourceInput] | None = None


class MarriagePlanUpdate(BaseModel):
    name: str | None = None
    wedding_date: date | None = None
    target_budget: Decimal | None = None
    father_contribution: Decimal | None = Field(default=None, ge=0)
    guest_count: int | None = None
    venue_name: str | None = None
    city: str | None = None
    status: MarriagePlanStatus | None = None
    notes: str | None = None
    # None leaves the sources unchanged; an empty list removes them all.
    funding_sources: list[MarriageFundingSourceInput] | None = None


class MarriagePlanRead(MarriagePlanBase):
    id: int
    my_contribution: Decimal = Decimal("0")
    # Father's contribution plus mine.
    saved_amount: Decimal = Decimal("0")
    funding_sources: list[MarriageFundingSourceRead] = Field(default_factory=list)
    remaining_budget: Decimal = Decimal("0")
    progress_pct: Decimal = Decimal("0")
    allocated_total: Decimal = Decimal("0")
    unallocated_budget: Decimal = Decimal("0")
    allocation_pct: Decimal = Decimal("0")
    spent_total: Decimal = Decimal("0")
    budget_items: list[MarriageBudgetItemRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)
