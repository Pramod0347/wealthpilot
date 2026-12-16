import unittest
from datetime import date
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models.holding import Holding
from app.models.investment_transaction import InvestmentTransaction
from app.services.investment_transactions_service import (
    adjust_average_buy_price,
    recalculate_holding,
)


class HoldingAverageBuyPriceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)

    def tearDown(self) -> None:
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def test_adjustment_updates_only_buys_in_current_open_position(self) -> None:
        with Session(self.engine) as db:
            holding = Holding(
                symbol="TEST",
                company_name="Test Company",
                quantity=Decimal("4"),
                avg_buy_price=Decimal("25"),
                current_price=Decimal("40"),
                asset_type="stock",
                country="IN",
                currency="INR",
            )
            db.add(holding)
            db.flush()
            db.add_all(
                [
                    InvestmentTransaction(
                        investment_id=holding.id,
                        transaction_type="BUY",
                        quantity=Decimal("1"),
                        price_per_unit=Decimal("8"),
                        transaction_date=date(2025, 1, 1),
                    ),
                    InvestmentTransaction(
                        investment_id=holding.id,
                        transaction_type="SELL",
                        quantity=Decimal("1"),
                        price_per_unit=Decimal("9"),
                        transaction_date=date(2025, 1, 2),
                    ),
                    InvestmentTransaction(
                        investment_id=holding.id,
                        transaction_type="BUY",
                        quantity=Decimal("2"),
                        price_per_unit=Decimal("20"),
                        transaction_date=date(2025, 1, 3),
                    ),
                    InvestmentTransaction(
                        investment_id=holding.id,
                        transaction_type="BUY",
                        quantity=Decimal("2"),
                        price_per_unit=Decimal("30"),
                        transaction_date=date(2025, 1, 4),
                    ),
                ]
            )
            db.flush()

            adjust_average_buy_price(db, holding, Decimal("40"))
            recalculate_holding(db, holding)
            db.flush()

            transactions = (
                db.query(InvestmentTransaction)
                .filter_by(investment_id=holding.id)
                .order_by(InvestmentTransaction.transaction_date)
                .all()
            )
            self.assertEqual(transactions[0].price_per_unit, Decimal("8.0000"))
            self.assertEqual(transactions[2].price_per_unit, Decimal("32.0000"))
            self.assertEqual(transactions[3].price_per_unit, Decimal("48.0000"))
            self.assertEqual(holding.avg_buy_price, Decimal("40.00"))

    def test_closed_holding_cannot_have_average_buy_price_adjusted(self) -> None:
        holding = Holding(
            id=1,
            symbol="TEST",
            company_name="Test Company",
            quantity=Decimal("0"),
            avg_buy_price=Decimal("0"),
            current_price=Decimal("40"),
            asset_type="stock",
            country="IN",
            currency="INR",
        )
        with Session(self.engine) as db:
            with self.assertRaises(HTTPException) as raised:
                adjust_average_buy_price(db, holding, Decimal("25"))
        self.assertEqual(raised.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
