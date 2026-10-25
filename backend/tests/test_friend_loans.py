from __future__ import annotations

import unittest
from datetime import date
from decimal import Decimal

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.database import Base
from app.models.friend_loan import FriendLoan, FriendLoanRepayment
from app.schemas.friend_loan import FriendLoanRead, FriendLoanSummaryRead


class FriendLoanTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)

    def tearDown(self) -> None:
        Base.metadata.drop_all(self.engine)

    def test_create_loan_and_repayment_ledger(self) -> None:
        with self.Session() as db:
            loan = FriendLoan(
                person_name="Rahul Sharma",
                loan_type="LENT",
                amount=Decimal("15000.00"),
                recovered_amount=Decimal("0.00"),
                loan_date=date(2026, 10, 15),
                due_date=date(2026, 11, 15),
                status="PENDING",
                reason="Medical emergency",
                notes="Will repay in 2 installments",
                phone="+919876543210",
            )
            db.add(loan)
            db.commit()
            db.refresh(loan)

            self.assertEqual(loan.person_name, "Rahul Sharma")
            self.assertEqual(loan.status, "PENDING")
            self.assertEqual(loan.remaining_amount, Decimal("15000.00"))

            # Add 1st partial repayment of 5000
            rep1 = FriendLoanRepayment(
                loan_id=loan.id,
                amount=Decimal("5000.00"),
                payment_date=date(2026, 10, 20),
                notes="GPay UPI part 1",
            )
            db.add(rep1)
            loan.recovered_amount = Decimal("5000.00")
            loan.status = "PARTIALLY_SETTLED"
            db.commit()
            db.refresh(loan)

            self.assertEqual(loan.status, "PARTIALLY_SETTLED")
            self.assertEqual(loan.recovered_amount, Decimal("5000.00"))
            self.assertEqual(loan.remaining_amount, Decimal("10000.00"))

            # Add 2nd repayment of 10000 to fully settle
            rep2 = FriendLoanRepayment(
                loan_id=loan.id,
                amount=Decimal("10000.00"),
                payment_date=date(2026, 10, 24),
                notes="GPay UPI final balance",
            )
            db.add(rep2)
            loan.recovered_amount = Decimal("15000.00")
            loan.status = "SETTLED"
            db.commit()
            db.refresh(loan)

            self.assertEqual(loan.status, "SETTLED")
            self.assertEqual(loan.remaining_amount, Decimal("0.00"))
            self.assertEqual(len(loan.repayments), 2)

            # Test schema serialization
            read_model = FriendLoanRead.model_validate(loan)
            self.assertEqual(read_model.person_name, "Rahul Sharma")
            self.assertEqual(len(read_model.repayments), 2)
            self.assertEqual(read_model.status, "SETTLED")


if __name__ == "__main__":
    unittest.main()
