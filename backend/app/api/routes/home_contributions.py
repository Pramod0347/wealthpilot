from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.models.financial_goal import FinancialGoal
from app.models.home_contribution import HomeContribution
from app.schemas.home_contribution import HomeContributionCreate, HomeContributionRead, HomeContributionUpdate

router = APIRouter(prefix="/home-contributions", tags=["home-contributions"])


def serialize_home_contribution(c: HomeContribution) -> HomeContributionRead:
    return HomeContributionRead(
        id=c.id,
        amount=c.amount,
        contribution_date=c.contribution_date,
        reason=c.reason,
        purpose=c.purpose,
        notes=c.notes,
        goal_id=c.goal_id,
        goal_name=c.goal.name if c.goal else None,
        goal_type=c.goal.goal_type if c.goal else None,
        created_at=c.created_at,
        updated_at=c.updated_at,
    )


@router.get("", response_model=list[HomeContributionRead])
def list_home_contributions(db: Session = Depends(get_db)) -> list[HomeContributionRead]:
    contributions = db.scalars(
        select(HomeContribution)
        .options(selectinload(HomeContribution.goal))
        .order_by(HomeContribution.contribution_date.desc(), HomeContribution.created_at.desc())
    ).all()
    return [serialize_home_contribution(c) for c in contributions]


@router.post("", response_model=HomeContributionRead, status_code=status.HTTP_201_CREATED)
def create_home_contribution(payload: HomeContributionCreate, db: Session = Depends(get_db)) -> HomeContributionRead:
    if payload.goal_id is not None:
        goal = db.get(FinancialGoal, payload.goal_id)
        if goal is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Linked financial goal not found")

    contribution = HomeContribution(**payload.model_dump())
    db.add(contribution)
    db.commit()
    db.refresh(contribution)
    return serialize_home_contribution(contribution)


@router.patch("/{contribution_id}", response_model=HomeContributionRead)
def update_home_contribution(
    contribution_id: int, payload: HomeContributionUpdate, db: Session = Depends(get_db)
) -> HomeContributionRead:
    contribution = db.get(HomeContribution, contribution_id)
    if contribution is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Home contribution not found")

    updates = payload.model_dump(exclude_unset=True)
    if "goal_id" in updates and updates["goal_id"] is not None:
        goal = db.get(FinancialGoal, updates["goal_id"])
        if goal is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Linked financial goal not found")

    for field, value in updates.items():
        setattr(contribution, field, value)
    db.commit()
    db.refresh(contribution)
    return serialize_home_contribution(contribution)


@router.delete("/{contribution_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_home_contribution(contribution_id: int, db: Session = Depends(get_db)) -> None:
    contribution = db.get(HomeContribution, contribution_id)
    if contribution is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Home contribution not found")
    db.delete(contribution)
    db.commit()
