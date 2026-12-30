from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.financial_goal import FinancialGoal
from app.models.marriage_plan import MarriageBudgetItem, MarriageFundingSource, MarriagePlan
from app.schemas.marriage_plan import (
    MarriageBudgetItemCreate,
    MarriageBudgetItemRead,
    MarriageBudgetItemUpdate,
    MarriageCustomCategory,
    MarriageFundingSourceInput,
    MarriagePlanCreate,
    MarriagePlanRead,
    MarriagePlanUpdate,
)
from app.services.marriage_plan_service import (
    funding_source_exists,
    get_marriage_plan,
    is_known_category,
    serialize_marriage_budget_item,
    serialize_marriage_plan,
)

router = APIRouter(prefix="/marriage-plan", tags=["marriage-plan"])


def _validate_linked_goal(db: Session, linked_goal_id: int | None) -> None:
    if linked_goal_id is None:
        return
    if db.get(FinancialGoal, linked_goal_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Linked financial goal not found")


def require_known_category(plan: MarriagePlan, category: str) -> None:
    if not is_known_category(plan, category):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="This category no longer exists. Reload the page and pick another.",
        )


def _require_used_categories_kept(plan: MarriagePlan, own: list[MarriageCustomCategory]) -> None:
    kept = {category.key for category in own}
    used = {item.category for item in plan.budget_items}
    for category in plan.custom_categories or []:
        if category["key"] in used - kept:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f'Move or remove the items in "{category["label"]}" first.',
            )


def _replace_funding_sources(db: Session, plan: MarriagePlan, inputs: list[MarriageFundingSourceInput]) -> None:
    keys = [(source.source_type, source.source_id) for source in inputs]
    if len(set(keys)) != len(keys):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The same account was chosen more than once.",
        )
    existing = {(row.source_type, row.source_id): row for row in plan.funding_sources}
    current: list[MarriageFundingSourceInput] = []
    for source in inputs:
        if funding_source_exists(db, source.source_type, source.source_id):
            current.append(source)
        elif (source.source_type, source.source_id) not in existing:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="A chosen account no longer exists. Reload the page and pick again.",
            )
        # An already linked account deleted since the page loaded is dropped quietly,
        # otherwise the plan could never be saved again.

    # Update matching rows in place: deleting and re-inserting the same account in one
    # flush would hit the unique constraint, because inserts are flushed first.
    kept: list[MarriageFundingSource] = []
    for source in current:
        row = existing.get((source.source_type, source.source_id)) or MarriageFundingSource(
            source_type=source.source_type, source_id=source.source_id
        )
        row.mode = source.mode
        row.fixed_amount = source.fixed_amount if source.mode == "fixed" else None
        kept.append(row)
    plan.funding_sources = kept


def _save_plan(db: Session, plan: MarriagePlan, sources: list[MarriageFundingSourceInput] | None) -> MarriagePlanRead:
    """Save the plan fields and its funding sources together, or neither."""
    try:
        db.add(plan)
        if sources is not None:
            _replace_funding_sources(db, plan, sources)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(plan)
    return serialize_marriage_plan(plan, db=db)


@router.get("", response_model=MarriagePlanRead | None)
def read_marriage_plan(db: Session = Depends(get_db)) -> MarriagePlanRead | None:
    plan = get_marriage_plan(db)
    return serialize_marriage_plan(plan, db=db) if plan else None


@router.post("", response_model=MarriagePlanRead, status_code=status.HTTP_201_CREATED)
def create_marriage_plan(payload: MarriagePlanCreate, db: Session = Depends(get_db)) -> MarriagePlanRead:
    existing = get_marriage_plan(db)
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A marriage plan already exists.")
    plan = MarriagePlan(**payload.model_dump(exclude_none=True, exclude={"funding_sources"}))
    return _save_plan(db, plan, payload.funding_sources)


@router.patch("", response_model=MarriagePlanRead)
def update_marriage_plan(payload: MarriagePlanUpdate, db: Session = Depends(get_db)) -> MarriagePlanRead:
    plan = get_marriage_plan(db)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Marriage plan not found")
    if payload.custom_categories is not None:
        _require_used_categories_kept(plan, payload.custom_categories)
    for field, value in payload.model_dump(exclude_unset=True, exclude={"funding_sources"}).items():
        if value is None and field in ("custom_categories", "hidden_categories"):
            continue
        setattr(plan, field, value)
    return _save_plan(db, plan, payload.funding_sources)


def _create_goal_for_budget_item(
    db: Session,
    plan: MarriagePlan,
    item: MarriageBudgetItem,
    priority: str = "medium",
) -> FinancialGoal:
    goal = FinancialGoal(
        name=item.title,
        goal_type="marriage",
        target_amount=item.allocated_amount,
        current_amount=item.spent_amount,
        target_date=plan.wedding_date,
        linked_source_type="manual",
        linked_source_types=["manual"],
        priority=priority,
        notes=item.notes or f"Linked from Marriage Plan: {plan.name}",
        status="active",
        is_active=True,
    )
    db.add(goal)
    db.flush()
    item.linked_goal_id = goal.id
    return goal


@router.post("/items", response_model=MarriageBudgetItemRead, status_code=status.HTTP_201_CREATED)
def create_marriage_budget_item(
    payload: MarriageBudgetItemCreate,
    db: Session = Depends(get_db),
) -> MarriageBudgetItemRead:
    plan = get_marriage_plan(db)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Create a marriage plan first.")
    _validate_linked_goal(db, payload.linked_goal_id)
    require_known_category(plan, payload.category)
    values = payload.model_dump(exclude_none=True, exclude={"create_financial_goal", "goal_priority"})
    values["title"] = payload.title.strip()
    if not values["title"]:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Item title is required.")
    item = MarriageBudgetItem(marriage_plan_id=plan.id, **values)
    db.add(item)
    db.flush()
    if payload.create_financial_goal and item.linked_goal_id is None:
        _create_goal_for_budget_item(db, plan, item, priority=payload.goal_priority)
    db.commit()
    db.refresh(item)
    return serialize_marriage_budget_item(item, plan.target_budget, db=db)


@router.post("/items/{item_id}/create-goal", response_model=MarriageBudgetItemRead)
def create_goal_for_marriage_budget_item(
    item_id: int,
    db: Session = Depends(get_db),
) -> MarriageBudgetItemRead:
    plan = get_marriage_plan(db)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Marriage plan not found")
    item = db.get(MarriageBudgetItem, item_id)
    if item is None or item.marriage_plan_id != plan.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget item not found")
    if item.linked_goal_id is not None:
        return serialize_marriage_budget_item(item, plan.target_budget, db=db)
    _create_goal_for_budget_item(db, plan, item)
    db.commit()
    db.refresh(item)
    return serialize_marriage_budget_item(item, plan.target_budget, db=db)


@router.patch("/items/{item_id}", response_model=MarriageBudgetItemRead)
def update_marriage_budget_item(
    item_id: int,
    payload: MarriageBudgetItemUpdate,
    db: Session = Depends(get_db),
) -> MarriageBudgetItemRead:
    plan = get_marriage_plan(db)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Marriage plan not found")
    item = db.get(MarriageBudgetItem, item_id)
    if item is None or item.marriage_plan_id != plan.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget item not found")

    updates = payload.model_dump(exclude_unset=True, exclude={"create_financial_goal"})
    if "linked_goal_id" in updates:
        _validate_linked_goal(db, updates["linked_goal_id"])
    if updates.get("category") is not None:
        require_known_category(plan, updates["category"])
    if "title" in updates and updates["title"] is not None:
        updates["title"] = updates["title"].strip()
        if not updates["title"]:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Item title is required.")

    for field, value in updates.items():
        setattr(item, field, value)
    if payload.create_financial_goal and item.linked_goal_id is None:
        _create_goal_for_budget_item(db, plan, item)
    db.commit()
    db.refresh(item)
    return serialize_marriage_budget_item(item, plan.target_budget, db=db)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_marriage_budget_item(item_id: int, db: Session = Depends(get_db)) -> Response:
    plan = get_marriage_plan(db)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Marriage plan not found")
    item = db.get(MarriageBudgetItem, item_id)
    if item is None or item.marriage_plan_id != plan.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget item not found")
    db.delete(item)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
