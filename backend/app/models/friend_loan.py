from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import Date, DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class FriendLoan(Base):
    __tablename__ = "friend_loans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    person_name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    loan_type: Mapped[str] = mapped_column(String(20), nullable=False, default="LENT")  # "LENT" or "BORROWED"
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    recovered_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False, default=Decimal("0"))
    loan_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")  # "PENDING", "PARTIALLY_SETTLED", "SETTLED"
    reason: Mapped[str] = mapped_column(String(160), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    repayments: Mapped[list["FriendLoanRepayment"]] = relationship(
        "FriendLoanRepayment",
        back_populates="loan",
        cascade="all, delete-orphan",
        order_by="desc(FriendLoanRepayment.payment_date), desc(FriendLoanRepayment.created_at)",
        lazy="selectin",
    )

    @property
    def remaining_amount(self) -> Decimal:
        return max(Decimal("0.00"), (self.amount or Decimal("0")) - (self.recovered_amount or Decimal("0")))


class FriendLoanRepayment(Base):
    __tablename__ = "friend_loan_repayments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    loan_id: Mapped[int] = mapped_column(
        ForeignKey("friend_loans.id", ondelete="CASCADE"), nullable=False, index=True
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    payment_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    loan: Mapped["FriendLoan"] = relationship("FriendLoan", back_populates="repayments")
