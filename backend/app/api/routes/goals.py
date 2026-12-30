from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.emi_payment import EMIPayment
from app.models.financial_goal import FinancialGoal
from app.models.home_contribution import HomeContribution
from app.models.marriage_plan import MarriageBudgetItem
from app.schemas.emi_payment import EMIPaymentCreate, EMIPaymentRead
from app.schemas.home_contribution import HomeContributionRead
from app.schemas.financial_goal import (
    FinancialGoalCreate,
    FinancialGoalRead,
    FinancialGoalSummary,
    FinancialGoalUpdate,
    GoalMarriageLink,
    MarkGoalAchievedRequest,
    QuickAchievementCreate,
)
from app.services.financial_goals_service import (
    build_financial_goals_summary,
    list_financial_goals,
    serialize_financial_goal,
    sync_home_contribution_for_house_goal,
)
from app.services.marriage_plan_service import get_marriage_plan, is_known_category

router = APIRouter(prefix="/goals", tags=["goals"])


def _validate_goal_linked_sources(
    linked_source_types: list[str] | None,
    linked_source_map: dict[str, list[int]] | None,
) -> None:
    source_types = linked_source_types or []
    if not source_types:
        return
    if "total_networth" in source_types and len(source_types) > 1:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Total net worth cannot be combined with other linked source types.")
    source_map = linked_source_map or {}
    if "bank_accounts" in source_types and not source_map.get("bank_accounts"):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Select at least one bank account.")
    if "fixed_savings" in source_types and not source_map.get("fixed_savings"):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Select at least one fixed savings account.")


def _apply_marriage_link(db: Session, goal: FinancialGoal, link: GoalMarriageLink) -> None:
    """Link the goal to the marriage budget without committing. Safe to repeat."""
    linked = {
        item.id: item
        for item in db.scalars(select(MarriageBudgetItem).where(MarriageBudgetItem.linked_goal_id == goal.id))
    }
    previous = linked.pop(link.replaces_item_id, None)

    if link.mode == "existing_item":
        item = db.get(MarriageBudgetItem, link.item_id)
        if item is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Marriage budget item not found")
        if previous is not None:
            previous.linked_goal_id = None
        item.linked_goal_id = goal.id
        return

    if previous is not None:
        previous.linked_goal_id = None
    if link.mode == "none":
        return
    # The replaced item is gone but another is linked: an earlier attempt succeeded.
    if previous is None and linked:
        return

    plan = get_marriage_plan(db)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Create a marriage plan first.")
    if not is_known_category(plan, link.category):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Pick a marriage budget category.")
    current = serialize_financial_goal(db, goal, resolve_marriage_link=False)
    db.add(
        MarriageBudgetItem(
            marriage_plan_id=plan.id,
            category=link.category,
            title=goal.name,
            allocated_amount=goal.target_amount,
            spent_amount=current.resolved_current_amount,
            linked_goal_id=goal.id,
            notes=goal.notes,
        )
    )


def _save_goal(db: Session, goal: FinancialGoal, link: GoalMarriageLink | None) -> None:
    """Save the goal and its marriage link together, or neither."""
    try:
        db.add(goal)
        db.flush()
        if link is not None:
            _apply_marriage_link(db, goal, link)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(goal)


def _goal_for_request(db: Session, client_request_id: str | None) -> FinancialGoal | None:
    if client_request_id is None:
        return None
    return db.scalar(select(FinancialGoal).where(FinancialGoal.client_request_id == client_request_id))


@router.get("", response_model=list[FinancialGoalRead])
def get_goals(
    active_only: bool | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[FinancialGoalRead]:
    return list_financial_goals(db, active_only=active_only)


@router.get("/summary", response_model=FinancialGoalSummary)
def get_goals_summary(db: Session = Depends(get_db)) -> FinancialGoalSummary:
    goals = list_financial_goals(db)
    return build_financial_goals_summary(db, goals)


@router.get("/{goal_id}", response_model=FinancialGoalRead)
def get_goal(goal_id: int, db: Session = Depends(get_db)) -> FinancialGoalRead:
    goal = db.get(FinancialGoal, goal_id)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial goal not found")
    return serialize_financial_goal(db, goal)


@router.post("", response_model=FinancialGoalRead, status_code=status.HTTP_201_CREATED)
def create_goal(payload: FinancialGoalCreate, db: Session = Depends(get_db)) -> FinancialGoalRead:
    _validate_goal_linked_sources(payload.linked_source_types, payload.linked_source_map)
    values = payload.model_dump(exclude={"marriage_link"})
    values["is_active"] = payload.status in {"active", "paused"}
    values["is_big_purchase"] = payload.is_big_purchase or (payload.achieved_amount or 0) >= 20000

    goal = _goal_for_request(db, payload.client_request_id)
    if goal is None:
        goal = FinancialGoal(**values)
    else:
        # A retry of a save whose response was lost, possibly with further edits.
        for field, value in values.items():
            setattr(goal, field, value)
    try:
        _save_goal(db, goal, payload.marriage_link)
    except IntegrityError:
        # A simultaneous request with the same key was saved first.
        goal = _goal_for_request(db, payload.client_request_id)
        if goal is None:
            raise
    if goal.goal_type == "house":
        sync_home_contribution_for_house_goal(db, goal)
    return serialize_financial_goal(db, goal)


@router.patch("/{goal_id}", response_model=FinancialGoalRead)
def update_goal(goal_id: int, payload: FinancialGoalUpdate, db: Session = Depends(get_db)) -> FinancialGoalRead:
    goal = db.get(FinancialGoal, goal_id)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial goal not found")

    updates = payload.model_dump(exclude_unset=True, exclude={"marriage_link"})
    _validate_goal_linked_sources(
        updates.get("linked_source_types", goal.linked_source_types),
        updates.get("linked_source_map", goal.linked_source_map),
    )
    if "status" in updates and "is_active" not in updates:
        updates["is_active"] = updates["status"] in {"active", "paused"}
    if "achieved_amount" in updates or "is_big_purchase" in updates:
        achieved_amount = updates.get("achieved_amount", goal.achieved_amount)
        if achieved_amount is not None:
            updates["is_big_purchase"] = updates.get("is_big_purchase", goal.is_big_purchase) or achieved_amount >= 20000
    for field, value in updates.items():
        setattr(goal, field, value)

    _save_goal(db, goal, payload.marriage_link)
    sync_home_contribution_for_house_goal(db, goal)
    return serialize_financial_goal(db, goal)


@router.post("/{goal_id}/mark-achieved", response_model=FinancialGoalRead)
def mark_goal_achieved(goal_id: int, payload: MarkGoalAchievedRequest, db: Session = Depends(get_db)) -> FinancialGoalRead:
    goal = db.get(FinancialGoal, goal_id)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial goal not found")

    goal.status = "achieved"
    goal.is_active = False
    goal.achieved_date = payload.achieved_date
    goal.achieved_amount = payload.achieved_amount
    goal.achievement_type = payload.achievement_type
    goal.payment_source = payload.payment_source
    goal.purchase_notes = payload.purchase_notes
    goal.is_big_purchase = payload.achieved_amount >= 20000
    if goal.current_amount is None or goal.current_amount == 0:
        goal.current_amount = payload.achieved_amount

    db.commit()
    db.refresh(goal)
    if goal.goal_type == "house":
        sync_home_contribution_for_house_goal(db, goal)
    return serialize_financial_goal(db, goal)


@router.post("/quick-achievement", response_model=FinancialGoalRead, status_code=status.HTTP_201_CREATED)
def create_quick_achievement(payload: QuickAchievementCreate, db: Session = Depends(get_db)) -> FinancialGoalRead:
    amount = payload.achieved_amount
    goal = FinancialGoal(
        name=payload.name,
        goal_type=payload.goal_type,
        target_amount=amount,
        current_amount=amount,
        linked_source_type="manual",
        linked_source_types=["manual"],
        status="achieved",
        achieved_date=payload.achieved_date,
        achieved_amount=amount,
        achievement_type=payload.achievement_type,
        payment_source=payload.payment_source,
        purchase_notes=payload.purchase_notes,
        is_big_purchase=amount >= 20000,
        is_active=False,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    if goal.goal_type == "house":
        sync_home_contribution_for_house_goal(db, goal)
    return serialize_financial_goal(db, goal)


@router.get("/{goal_id}/emi-payments", response_model=list[EMIPaymentRead])
def get_goal_emi_payments(goal_id: int, db: Session = Depends(get_db)) -> list[EMIPaymentRead]:
    goal = db.get(FinancialGoal, goal_id)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial goal not found")

    rows = db.scalars(
        select(EMIPayment)
        .where(EMIPayment.goal_id == goal_id)
        .order_by(EMIPayment.payment_date.desc(), EMIPayment.created_at.desc())
    ).all()
    return rows


@router.post("/{goal_id}/emi-payments", response_model=EMIPaymentRead, status_code=status.HTTP_201_CREATED)
def create_goal_emi_payment(goal_id: int, payload: EMIPaymentCreate, db: Session = Depends(get_db)) -> EMIPaymentRead:
    goal = db.get(FinancialGoal, goal_id)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial goal not found")

    principal_amount = payload.principal_amount or Decimal("0")
    interest_amount = payload.interest_amount or Decimal("0")
    gst_amount = payload.gst_amount or Decimal("0")
    processing_fee = payload.processing_fee or Decimal("0")
    processing_fee_gst = payload.processing_fee_gst or Decimal("0")
    total_amount = payload.amount if payload.amount is not None else Decimal("0")
    if total_amount <= 0:
        total_amount = principal_amount + interest_amount + gst_amount + processing_fee + processing_fee_gst

    if total_amount <= 0:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="EMI payment amount must be greater than zero.")
    if len(payload.payment_month) != 7 or payload.payment_month[4] != '-':
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="payment_month must be in YYYY-MM format.")

    payment = db.scalar(
        select(EMIPayment).where(
            EMIPayment.goal_id == goal_id,
            EMIPayment.payment_month == payload.payment_month,
        )
    )
    previous_amount = payment.amount if payment is not None else Decimal("0")
    if payment is None:
        payment = EMIPayment(goal_id=goal_id, payment_month=payload.payment_month)
        db.add(payment)

    payment.payment_date = payload.payment_date
    payment.principal_amount = principal_amount
    payment.interest_amount = interest_amount
    payment.gst_amount = gst_amount
    payment.processing_fee = processing_fee
    payment.processing_fee_gst = processing_fee_gst
    payment.amount = total_amount
    payment.notes = payload.notes
    goal.current_amount = (goal.current_amount or Decimal("0")) - previous_amount + total_amount
    db.commit()
    db.refresh(payment)
    return payment


@router.delete("/{goal_id}/emi-payments/{payment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal_emi_payment(goal_id: int, payment_id: int, db: Session = Depends(get_db)) -> None:
    goal = db.get(FinancialGoal, goal_id)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial goal not found")

    payment = db.get(EMIPayment, payment_id)
    if payment is None or payment.goal_id != goal_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="EMI payment not found")

    goal.current_amount = max((goal.current_amount or Decimal("0")) - payment.amount, Decimal("0"))
    db.delete(payment)
    db.commit()


@router.get("/{goal_id}/home-contributions", response_model=list[HomeContributionRead])
def get_goal_home_contributions(goal_id: int, db: Session = Depends(get_db)) -> list[HomeContributionRead]:
    goal = db.get(FinancialGoal, goal_id)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial goal not found")
    contributions = db.scalars(
        select(HomeContribution)
        .where(HomeContribution.goal_id == goal_id)
        .order_by(HomeContribution.contribution_date.desc(), HomeContribution.created_at.desc())
    ).all()
    from app.api.routes.home_contributions import serialize_home_contribution
    return [serialize_home_contribution(c) for c in contributions]


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(goal_id: int, db: Session = Depends(get_db)) -> None:
    goal = db.get(FinancialGoal, goal_id)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial goal not found")
    db.execute(delete(HomeContribution).where(HomeContribution.goal_id == goal_id))
    db.delete(goal)
    db.commit()
