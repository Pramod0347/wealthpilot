from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.bank_account import BankAccount
from app.models.financial_goal import FinancialGoal
from app.models.fixed_savings_account import FixedSavingsAccount
from app.models.holding import Holding
from app.models.marriage_plan import MarriageBudgetItem, MarriageFundingSource, MarriagePlan
from app.schemas.marriage_plan import (
    BUILT_IN_CATEGORIES,
    MarriageBudgetItemRead,
    MarriageFundingSourceRead,
    MarriagePlanRead,
)
from app.services.holdings_service import serialize_holding
from app.services.financial_goals_service import serialize_financial_goal


def _round_pct(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def serialize_marriage_budget_item(
    item: MarriageBudgetItem,
    total_budget: Decimal,
    db: Session | None = None,
) -> MarriageBudgetItemRead:
    allocated = item.allocated_amount or Decimal("0")
    spent = item.spent_amount or Decimal("0")
    remaining = max(allocated - spent, Decimal("0"))
    share_pct = _round_pct(allocated / total_budget * Decimal("100")) if total_budget > 0 else Decimal("0")

    linked_goal_name: str | None = None
    linked_goal_target: Decimal | None = None
    linked_goal_current: Decimal | None = None
    if item.linked_goal is not None:
        linked_goal_name = item.linked_goal.name
        linked_goal_target = item.linked_goal.target_amount
        if db is not None:
            resolved_goal = serialize_financial_goal(db, item.linked_goal)
            linked_goal_current = resolved_goal.resolved_current_amount
        else:
            linked_goal_current = item.linked_goal.current_amount

    return MarriageBudgetItemRead(
        id=item.id,
        marriage_plan_id=item.marriage_plan_id,
        category=item.category,
        title=item.title,
        allocated_amount=allocated,
        spent_amount=spent,
        status=item.status,
        linked_goal_id=item.linked_goal_id,
        notes=item.notes,
        budget_share_pct=share_pct,
        remaining_amount=remaining,
        linked_goal_name=linked_goal_name,
        linked_goal_target_amount=linked_goal_target,
        linked_goal_current_amount=linked_goal_current,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


FUNDING_SOURCE_MODELS = {
    "bank_account": BankAccount,
    "fixed_savings": FixedSavingsAccount,
    "holding": Holding,
}
# The financial goal source key that refers to the same kind of account.
GOAL_SOURCE_KEYS = {"bank_account": "bank_accounts", "fixed_savings": "fixed_savings", "holding": "holdings"}


def funding_source_exists(db: Session, source_type: str, source_id: int) -> bool:
    return db.get(FUNDING_SOURCE_MODELS[source_type], source_id) is not None


def _label_and_value(row: object) -> tuple[str, Decimal]:
    if isinstance(row, BankAccount):
        return f"{row.bank_name} · {row.account_name or row.account_type}", row.balance or Decimal("0")
    if isinstance(row, FixedSavingsAccount):
        return row.account_name, row.current_value or Decimal("0")
    # Holdings are valued in INR, as on the Stocks page.
    return f"{row.symbol} · {row.company_name}", serialize_holding(row).current_value


def _goals_by_source(db: Session) -> dict[tuple[str, int], list[str]]:
    goals = db.scalars(select(FinancialGoal).where(FinancialGoal.status.in_(("active", "paused")))).all()
    shared: dict[tuple[str, int], list[str]] = {}
    for goal in goals:
        types = goal.linked_source_types or ([goal.linked_source_type] if goal.linked_source_type else [])
        source_map = goal.linked_source_map or {}
        for source_type, goal_key in GOAL_SOURCE_KEYS.items():
            if goal_key not in types:
                continue
            for source_id in source_map.get(goal_key) or []:
                if str(source_id).isdigit():
                    shared.setdefault((source_type, int(source_id)), []).append(goal.name)
    return shared


def serialize_funding_sources(db: Session, plan: MarriagePlan) -> list[MarriageFundingSourceRead]:
    sources = plan.funding_sources or []
    shared = _goals_by_source(db) if sources else {}
    result: list[MarriageFundingSourceRead] = []
    for source in sources:
        row = db.get(FUNDING_SOURCE_MODELS[source.source_type], source.source_id)
        if row is None:
            label, live_value = "Account no longer exists", Decimal("0")
        else:
            label, live_value = _label_and_value(row)
        live_value = max(live_value, Decimal("0")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        counted = live_value
        if source.mode == "fixed":
            counted = min(source.fixed_amount or Decimal("0"), live_value)
        result.append(
            MarriageFundingSourceRead(
                id=source.id,
                source_type=source.source_type,
                source_id=source.source_id,
                mode=source.mode,
                fixed_amount=source.fixed_amount,
                label=label,
                live_value=live_value,
                counted_amount=counted,
                missing=row is None,
                shared_with_goals=shared.get((source.source_type, source.source_id), []),
            )
        )
    return result


def serialize_marriage_plan(plan: MarriagePlan, db: Session) -> MarriagePlanRead:
    target = plan.target_budget or Decimal("0")
    funding_sources = serialize_funding_sources(db, plan)
    my_contribution = sum((source.counted_amount for source in funding_sources), Decimal("0"))
    saved = (plan.father_contribution or Decimal("0")) + my_contribution
    remaining = max(target - saved, Decimal("0"))
    progress = (saved / target * Decimal("100")) if target > 0 else Decimal("0")

    items = [serialize_marriage_budget_item(item, target, db=db) for item in (plan.budget_items or [])]
    allocated_total = sum((item.allocated_amount for item in items), Decimal("0"))
    spent_total = sum((item.spent_amount for item in items), Decimal("0"))
    unallocated_budget = target - allocated_total
    allocation_pct = _round_pct(allocated_total / target * Decimal("100")) if target > 0 else Decimal("0")

    return MarriagePlanRead(
        id=plan.id,
        name=plan.name,
        wedding_date=plan.wedding_date,
        target_budget=plan.target_budget,
        father_contribution=plan.father_contribution,
        my_contribution=my_contribution,
        saved_amount=saved,
        funding_sources=funding_sources,
        guest_count=plan.guest_count,
        venue_name=plan.venue_name,
        city=plan.city,
        status=plan.status,
        notes=plan.notes,
        remaining_budget=remaining,
        progress_pct=min(progress, Decimal("100")),
        allocated_total=allocated_total,
        unallocated_budget=unallocated_budget,
        allocation_pct=allocation_pct,
        spent_total=spent_total,
        budget_items=items,
        custom_categories=plan.custom_categories or [],
        hidden_categories=plan.hidden_categories or [],
        created_at=plan.created_at,
        updated_at=plan.updated_at,
    )


def is_known_category(plan: MarriagePlan, category: str) -> bool:
    return category in BUILT_IN_CATEGORIES or any(own["key"] == category for own in plan.custom_categories or [])


def get_marriage_plan(db: Session) -> MarriagePlan | None:
    return db.scalar(select(MarriagePlan).order_by(MarriagePlan.updated_at.desc()).limit(1))
