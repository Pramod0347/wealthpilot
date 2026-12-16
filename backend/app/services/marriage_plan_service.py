from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.marriage_plan import MarriageBudgetItem, MarriagePlan
from app.schemas.marriage_plan import MarriageBudgetItemRead, MarriagePlanRead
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


def serialize_marriage_plan(plan: MarriagePlan, db: Session | None = None) -> MarriagePlanRead:
    target = plan.target_budget or Decimal("0")
    saved = plan.saved_amount or Decimal("0")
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
        saved_amount=plan.saved_amount,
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
        created_at=plan.created_at,
        updated_at=plan.updated_at,
    )


def get_marriage_plan(db: Session) -> MarriagePlan | None:
    return db.scalar(select(MarriagePlan).order_by(MarriagePlan.updated_at.desc()).limit(1))
