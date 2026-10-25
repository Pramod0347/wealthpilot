from __future__ import annotations

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.models.friend_loan import FriendLoan, FriendLoanRepayment
from app.schemas.friend_loan import (
    FriendLoanCreate,
    FriendLoanRead,
    FriendLoanRepaymentCreate,
    FriendLoanRepaymentRead,
    FriendLoanSummaryRead,
    FriendLoanUpdate,
)

router = APIRouter(prefix="/friend-loans", tags=["friend-loans"])


def serialize_repayment(r: FriendLoanRepayment) -> FriendLoanRepaymentRead:
    return FriendLoanRepaymentRead(
        id=r.id,
        loan_id=r.loan_id,
        amount=r.amount,
        payment_date=r.payment_date,
        notes=r.notes,
        created_at=r.created_at,
        updated_at=r.updated_at,
    )


def serialize_friend_loan(loan: FriendLoan) -> FriendLoanRead:
    recovered = loan.recovered_amount or Decimal("0")
    remaining = max(Decimal("0"), (loan.amount or Decimal("0")) - recovered)
    return FriendLoanRead(
        id=loan.id,
        person_name=loan.person_name,
        loan_type=loan.loan_type,
        amount=loan.amount,
        recovered_amount=recovered,
        remaining_amount=remaining,
        loan_date=loan.loan_date,
        due_date=loan.due_date,
        status=loan.status,
        reason=loan.reason,
        notes=loan.notes,
        phone=loan.phone,
        repayments=[serialize_repayment(r) for r in (loan.repayments or [])],
        created_at=loan.created_at,
        updated_at=loan.updated_at,
    )


def recalculate_loan_status(loan: FriendLoan) -> None:
    total_recovered = sum((r.amount for r in loan.repayments), Decimal("0"))
    loan.recovered_amount = total_recovered
    if total_recovered >= loan.amount:
        loan.status = "SETTLED"
    elif total_recovered > Decimal("0"):
        loan.status = "PARTIALLY_SETTLED"
    else:
        loan.status = "PENDING"


@router.get("/summary", response_model=FriendLoanSummaryRead)
def get_friend_loans_summary(db: Session = Depends(get_db)) -> FriendLoanSummaryRead:
    today = date.today()
    loans = db.scalars(select(FriendLoan)).all()

    total_lent = Decimal("0")
    total_received = Decimal("0")
    active_friends: set[str] = set()
    settled_count = 0
    overdue_count = 0

    for l in loans:
        amt = l.amount or Decimal("0")
        rec = l.recovered_amount or Decimal("0")

        if l.loan_type == "LENT":
            total_lent += amt
            total_received += rec
        else:
            # Borrowed
            total_received += amt

        if l.status == "SETTLED":
            settled_count += 1
        else:
            active_friends.add(l.person_name.strip().lower())
            if l.due_date and l.due_date < today:
                overdue_count += 1

    total_outstanding = max(Decimal("0"), total_lent - total_received)

    return FriendLoanSummaryRead(
        total_lent=total_lent,
        total_received=total_received,
        total_outstanding=total_outstanding,
        active_friends_count=len(active_friends),
        settled_count=settled_count,
        overdue_count=overdue_count,
    )


@router.get("", response_model=list[FriendLoanRead])
def list_friend_loans(
    status_filter: str | None = Query(None, alias="status"),
    loan_type: str | None = Query(None, alias="type"),
    search: str | None = None,
    db: Session = Depends(get_db),
) -> list[FriendLoanRead]:
    stmt = (
        select(FriendLoan)
        .options(selectinload(FriendLoan.repayments))
        .order_by(
            # Outstanding first, then settled
            (FriendLoan.status == "SETTLED"),
            FriendLoan.due_date.asc().nullslast(),
            FriendLoan.loan_date.desc(),
            FriendLoan.created_at.desc(),
        )
    )

    if status_filter:
        stmt = stmt.where(FriendLoan.status == status_filter)
    if loan_type:
        stmt = stmt.where(FriendLoan.loan_type == loan_type)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            (FriendLoan.person_name.ilike(term))
            | (FriendLoan.reason.ilike(term))
            | (FriendLoan.notes.ilike(term))
        )

    loans = db.scalars(stmt).all()
    return [serialize_friend_loan(l) for l in loans]


@router.post("", response_model=FriendLoanRead, status_code=status.HTTP_201_CREATED)
def create_friend_loan(payload: FriendLoanCreate, db: Session = Depends(get_db)) -> FriendLoanRead:
    loan = FriendLoan(**payload.model_dump())
    db.add(loan)
    db.commit()
    db.refresh(loan)
    return serialize_friend_loan(loan)


@router.get("/{loan_id}", response_model=FriendLoanRead)
def get_friend_loan(loan_id: int, db: Session = Depends(get_db)) -> FriendLoanRead:
    loan = db.scalar(
        select(FriendLoan)
        .options(selectinload(FriendLoan.repayments))
        .where(FriendLoan.id == loan_id)
    )
    if loan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Friend loan record not found")
    return serialize_friend_loan(loan)


@router.patch("/{loan_id}", response_model=FriendLoanRead)
def update_friend_loan(
    loan_id: int, payload: FriendLoanUpdate, db: Session = Depends(get_db)
) -> FriendLoanRead:
    loan = db.scalar(
        select(FriendLoan)
        .options(selectinload(FriendLoan.repayments))
        .where(FriendLoan.id == loan_id)
    )
    if loan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Friend loan record not found")

    updates = payload.model_dump(exclude_unset=True)
    for field, val in updates.items():
        setattr(loan, field, val)

    recalculate_loan_status(loan)
    db.commit()
    db.refresh(loan)
    return serialize_friend_loan(loan)


@router.delete("/{loan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_friend_loan(loan_id: int, db: Session = Depends(get_db)) -> None:
    loan = db.get(FriendLoan, loan_id)
    if loan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Friend loan record not found")
    db.delete(loan)
    db.commit()


@router.post("/{loan_id}/repayments", response_model=FriendLoanRead, status_code=status.HTTP_201_CREATED)
def add_loan_repayment(
    loan_id: int, payload: FriendLoanRepaymentCreate, db: Session = Depends(get_db)
) -> FriendLoanRead:
    loan = db.scalar(
        select(FriendLoan)
        .options(selectinload(FriendLoan.repayments))
        .where(FriendLoan.id == loan_id)
    )
    if loan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Friend loan record not found")

    repayment = FriendLoanRepayment(loan_id=loan.id, **payload.model_dump())
    db.add(repayment)
    db.flush()

    # Refresh loan repayments and update status
    db.refresh(loan)
    recalculate_loan_status(loan)
    db.commit()
    db.refresh(loan)
    return serialize_friend_loan(loan)


@router.delete("/{loan_id}/repayments/{repayment_id}", response_model=FriendLoanRead)
def delete_loan_repayment(
    loan_id: int, repayment_id: int, db: Session = Depends(get_db)
) -> FriendLoanRead:
    loan = db.scalar(
        select(FriendLoan)
        .options(selectinload(FriendLoan.repayments))
        .where(FriendLoan.id == loan_id)
    )
    if loan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Friend loan record not found")

    repayment = db.get(FriendLoanRepayment, repayment_id)
    if repayment is None or repayment.loan_id != loan.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repayment record not found")

    db.delete(repayment)
    db.flush()

    db.refresh(loan)
    recalculate_loan_status(loan)
    db.commit()
    db.refresh(loan)
    return serialize_friend_loan(loan)
