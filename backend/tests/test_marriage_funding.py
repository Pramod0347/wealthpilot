from __future__ import annotations

import unittest
from datetime import date
from decimal import Decimal
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models.bank_account import BankAccount
from app.models.financial_goal import FinancialGoal
from app.models.fixed_savings_account import FixedSavingsAccount
from app.models.holding import Holding
from app.models.marriage_plan import MarriageFundingSource, MarriagePlan
from app.api.routes.marriage_plan import update_marriage_plan
from app.schemas.marriage_plan import MarriagePlanUpdate
from app.services.marriage_plan_service import serialize_marriage_plan


def _bank(balance: str) -> BankAccount:
    return BankAccount(bank_name="HDFC", account_name="Salary", account_type="savings", balance=Decimal(balance))


def _holding(value: str, **overrides: object) -> Holding:
    values: dict[str, object] = {
        "symbol": "GOLDBEES", "company_name": "Gold ETF", "asset_type": "etf", "country": "IN",
        "currency": "INR", "fx_rate_to_inr": Decimal("1"), "quantity": Decimal("1"),
        "avg_buy_price": Decimal("1"), "current_price": Decimal(value), "price_source": "yfinance",
        "as_of_date": date(2026, 1, 1),
    }
    values.update(overrides)
    return Holding(**values)


class MarriageFundingTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine, autoflush=False)
        self.plan = MarriagePlan(
            name="Wedding", target_budget=Decimal("3600000"), father_contribution=Decimal("1000000")
        )
        self.db.add(self.plan)
        self.db.commit()

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def _add_source(self, source_type: str, row: object, mode: str = "full", fixed: str | None = None) -> None:
        self.db.add(row)
        self.db.flush()
        self.db.add(MarriageFundingSource(
            marriage_plan_id=self.plan.id, source_type=source_type, source_id=row.id,
            mode=mode, fixed_amount=Decimal(fixed) if fixed else None,
        ))
        self.db.commit()
        self.db.expire_all()

    def _read(self):
        return serialize_marriage_plan(self.db.get(MarriagePlan, self.plan.id), db=self.db)


class FundingValuationTests(MarriageFundingTestCase):
    def test_my_contribution_sums_full_and_fixed_sources(self) -> None:
        self._add_source("bank_account", _bank("200000"))
        self._add_source("fixed_savings", FixedSavingsAccount(account_type="epf", account_name="EPF", current_value=Decimal("480000")))
        self._add_source("holding", _holding("230000"), mode="fixed", fixed="150000")

        plan = self._read()

        self.assertEqual(plan.my_contribution, Decimal("830000"))
        self.assertEqual(plan.saved_amount, Decimal("1830000"))
        self.assertEqual(plan.remaining_budget, Decimal("1770000"))
        holding = next(s for s in plan.funding_sources if s.source_type == "holding")
        self.assertEqual((holding.live_value, holding.counted_amount), (Decimal("230000"), Decimal("150000")))
        self.assertEqual(holding.label, "GOLDBEES · Gold ETF")
        # Amounts are money: always to the paisa, never long decimals.
        self.assertTrue(all(s.live_value.as_tuple().exponent == -2 for s in plan.funding_sources))

    def test_fixed_amount_is_capped_at_live_value(self) -> None:
        self._add_source("bank_account", _bank("50000"), mode="fixed", fixed="80000")
        self.assertEqual(self._read().funding_sources[0].counted_amount, Decimal("50000"))

    def test_deleted_source_counts_zero_and_is_flagged(self) -> None:
        bank = _bank("50000")
        self._add_source("bank_account", bank)
        self.db.delete(self.db.get(BankAccount, bank.id))
        self.db.commit()

        source = self._read().funding_sources[0]
        self.assertTrue(source.missing)
        self.assertEqual(source.counted_amount, Decimal("0"))

    def test_us_holding_counted_in_inr(self) -> None:
        self._add_source("holding", _holding("10", country="US", currency="USD", quantity=Decimal("2")))
        with patch("app.services.holdings_service.get_latest_usd_to_inr_rate", return_value=Decimal("90")):
            self.assertEqual(self._read().funding_sources[0].live_value, Decimal("1800"))

    def test_source_shared_with_active_goal_is_reported(self) -> None:
        bank = _bank("50000")
        self._add_source("bank_account", bank)
        for name, status in (("Car", "active"), ("Old trip", "cancelled")):
            self.db.add(FinancialGoal(
                name=name, goal_type="custom", target_amount=Decimal("1"), status=status,
                linked_source_types=["bank_accounts"], linked_source_map={"bank_accounts": [bank.id]},
            ))
        self.db.commit()

        self.assertEqual(self._read().funding_sources[0].shared_with_goals, ["Car"])



class FundingSourceApiTests(MarriageFundingTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.bank = _bank("200000")
        self.other = _bank("90000")
        self.db.add_all([self.bank, self.other])
        self.db.commit()

    def _update(self, **fields: object):
        return update_marriage_plan(MarriagePlanUpdate(**fields), self.db)

    def test_update_replaces_sources(self) -> None:
        self._update(funding_sources=[{"source_type": "bank_account", "source_id": self.bank.id}])
        plan = self._update(funding_sources=[
            {"source_type": "bank_account", "source_id": self.other.id, "mode": "fixed", "fixed_amount": "40000"}
        ])
        self.assertEqual([s.source_id for s in plan.funding_sources], [self.other.id])
        self.assertEqual(plan.my_contribution, Decimal("40000"))

    def test_update_without_sources_keeps_them(self) -> None:
        self._update(funding_sources=[{"source_type": "bank_account", "source_id": self.bank.id}])
        plan = self._update(name="Our wedding", father_contribution="500000")
        self.assertEqual(len(plan.funding_sources), 1)
        self.assertEqual(plan.saved_amount, Decimal("700000"))

    def test_empty_list_removes_all_sources(self) -> None:
        self._update(funding_sources=[{"source_type": "bank_account", "source_id": self.bank.id}])
        self.assertEqual(self._update(funding_sources=[]).funding_sources, [])

    def test_duplicate_source_rejected_with_422(self) -> None:
        source = {"source_type": "bank_account", "source_id": self.bank.id}
        with self.assertRaises(HTTPException) as raised:
            self._update(funding_sources=[source, source])
        self.assertEqual(raised.exception.status_code, 422)

    def test_saving_after_a_linked_account_was_deleted_drops_it(self) -> None:
        self._update(funding_sources=[
            {"source_type": "bank_account", "source_id": self.bank.id},
            {"source_type": "bank_account", "source_id": self.other.id},
        ])
        self.db.delete(self.db.get(BankAccount, self.bank.id))
        self.db.commit()

        # The browser still lists the deleted account, because it loaded the plan earlier.
        plan = self._update(father_contribution="1", funding_sources=[
            {"source_type": "bank_account", "source_id": self.bank.id},
            {"source_type": "bank_account", "source_id": self.other.id},
        ])
        self.assertEqual([s.source_id for s in plan.funding_sources], [self.other.id])

    def test_unknown_new_source_rejected_with_422_and_nothing_saved(self) -> None:
        with self.assertRaises(HTTPException) as raised:
            self._update(name="Changed", funding_sources=[{"source_type": "holding", "source_id": 999}])
        self.assertEqual(raised.exception.status_code, 422)
        self.db.expire_all()
        self.assertEqual(self.db.get(MarriagePlan, self.plan.id).name, "Wedding")


if __name__ == "__main__":
    unittest.main()
