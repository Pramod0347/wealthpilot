from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import JSON, Date, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.financial_goal import FinancialGoal


class MarriagePlan(Base):
    __tablename__ = "marriage_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    wedding_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    target_budget: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    # The rest of the saved amount comes live from the user's own funding sources.
    father_contribution: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=0, server_default="0")
    guest_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    venue_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="planning", server_default="planning")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    # The user's own budget categories: [{"key", "label", "group"}].
    custom_categories: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list, server_default="[]")
    # Keys of unused categories the user doesn't want to see.
    hidden_categories: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list, server_default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    budget_items: Mapped[list["MarriageBudgetItem"]] = relationship(
        "MarriageBudgetItem",
        back_populates="marriage_plan",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="MarriageBudgetItem.allocated_amount.desc(), MarriageBudgetItem.id.asc()",
    )
    funding_sources: Mapped[list["MarriageFundingSource"]] = relationship(
        "MarriageFundingSource",
        back_populates="marriage_plan",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="MarriageFundingSource.id",
    )


class MarriageBudgetItem(Base):
    __tablename__ = "marriage_budget_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    marriage_plan_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("marriage_plans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="other", server_default="other")
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    allocated_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=0, server_default="0")
    spent_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=0, server_default="0")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="planned", server_default="planned")
    linked_goal_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("financial_goals.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    marriage_plan: Mapped[MarriagePlan] = relationship("MarriagePlan", back_populates="budget_items")
    linked_goal: Mapped["FinancialGoal | None"] = relationship("FinancialGoal", lazy="selectin")


class MarriageFundingSource(Base):
    """An account of the user's whose value counts towards the wedding.

    source_id points at bank_accounts, fixed_savings_accounts or holdings depending on
    source_type, so it has no foreign key: a deleted account simply counts as zero.
    """

    __tablename__ = "marriage_funding_sources"
    __table_args__ = (
        UniqueConstraint("marriage_plan_id", "source_type", "source_id", name="uq_marriage_funding_sources_source"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    marriage_plan_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("marriage_plans.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_type: Mapped[str] = mapped_column(String(16), nullable=False)
    source_id: Mapped[int] = mapped_column(Integer, nullable=False)
    mode: Mapped[str] = mapped_column(String(8), nullable=False, default="full", server_default="full")
    fixed_amount: Mapped[Decimal | None] = mapped_column(Numeric(18, 2), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())

    marriage_plan: Mapped[MarriagePlan] = relationship("MarriagePlan", back_populates="funding_sources")
