from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class FriendLoanRepaymentBase(BaseModel):
    amount: Decimal = Field(gt=0)
    payment_date: date
    notes: str | None = None


class FriendLoanRepaymentCreate(FriendLoanRepaymentBase):
    pass


class FriendLoanRepaymentRead(FriendLoanRepaymentBase):
    id: int
    loan_id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class FriendLoanBase(BaseModel):
    person_name: str = Field(min_length=1, max_length=120)
    loan_type: str = Field(default="LENT", pattern="^(LENT|BORROWED)$")
    amount: Decimal = Field(gt=0)
    loan_date: date
    due_date: date | None = None
    reason: str = Field(min_length=1, max_length=160)
    notes: str | None = None
    phone: str | None = None


class FriendLoanCreate(FriendLoanBase):
    pass


class FriendLoanUpdate(BaseModel):
    person_name: str | None = Field(default=None, min_length=1, max_length=120)
    loan_type: str | None = Field(default=None, pattern="^(LENT|BORROWED)$")
    amount: Decimal | None = Field(default=None, gt=0)
    loan_date: date | None = None
    due_date: date | None = None
    status: str | None = None
    reason: str | None = Field(default=None, min_length=1, max_length=160)
    notes: str | None = None
    phone: str | None = None


class FriendLoanRead(FriendLoanBase):
    id: int
    recovered_amount: Decimal = Decimal("0")
    remaining_amount: Decimal = Decimal("0")
    status: str
    repayments: list[FriendLoanRepaymentRead] = []
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class FriendLoanSummaryRead(BaseModel):
    total_lent: Decimal
    total_received: Decimal
    total_outstanding: Decimal
    active_friends_count: int
    settled_count: int
    overdue_count: int
