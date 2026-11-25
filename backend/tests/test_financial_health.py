from __future__ import annotations

import json
import re
import unittest
from datetime import date
from decimal import Decimal
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.models.bank_account import BankAccount
from app.models.cashflow_entry import CashflowEntry
from app.models.credit_card import CreditCard
from app.models.financial_goal import FinancialGoal
from app.services import financial_ai_service as ai
from app.services import financial_health_service as health

D = Decimal


class FakeDate(date):
    @classmethod
    def today(cls):  # noqa: D401
        return date(2026, 11, 12)


class FinancialHealthTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()
        for month in ("2026-08", "2026-09", "2026-10"):
            self.db.add(CashflowEntry(month=month, entry_type="income", category="Salary", amount=D("100000")))
            self.db.add(CashflowEntry(month=month, entry_type="expense", category="House Rent", amount=D("20000")))
            self.db.add(CashflowEntry(month=month, entry_type="expense", category="Dining Out", amount=D("10000")))
        # In-progress month: income logged, no expenses yet — must not count as a 100% savings month.
        self.db.add(CashflowEntry(month="2026-11", entry_type="income", category="Salary", amount=D("100000")))
        self.db.add(BankAccount(bank_name="Secret Bank", balance=D("90000"), account_type="savings"))
        self.db.add(CreditCard(
            card_name="Platinum", bank_name="Secret Bank", last4="1234", total_limit=D("100000"),
            billing_cycle_start=date(2026, 10, 1), billing_cycle_end=date(2026, 10, 31), due_date=date(2026, 11, 20),
            current_bill_amount=D("40000"), used_amount=D("40000"), status="due_soon",
        ))
        self.db.add(FinancialGoal(
            name="Secret Wedding", goal_type="custom", target_amount=D("1000000"), current_amount=D("100000"),
            target_date=date(2027, 11, 1), status="active",
        ))
        self.db.commit()
        self.date_patch = patch.object(health, "date", FakeDate)
        self.date_patch.start()

    def tearDown(self) -> None:
        self.date_patch.stop()
        self.db.close()
        Base.metadata.drop_all(self.engine)

    def test_metrics_skip_partial_month_and_score(self) -> None:
        m = health.build_financial_health(self.db)
        self.assertEqual([p.month for p in m.months], ["2026-08", "2026-09", "2026-10"])
        self.assertEqual(m.avg_savings_rate, 70.0)
        self.assertEqual(m.emergency_months, 3.0)  # 90k / 30k
        self.assertEqual(m.card_utilization_pct, 40.0)
        pillars = {p.key: p.score for p in m.pillars}
        self.assertEqual(pillars["savings"], 100)
        self.assertEqual(pillars["emergency"], 60)
        self.assertEqual(pillars["credit"], 60)  # 40% utilization
        self.assertEqual(m.goals[0].ref, "Goal 1")
        self.assertTrue(any("2026-11" in gap for gap in m.data_gaps))

    def test_ai_context_has_no_amounts_or_names(self) -> None:
        context = ai.build_context(health.build_financial_health(self.db))
        dumped = json.dumps(context)
        for secret in ("Secret Bank", "Platinum", "Secret Wedding", "1234", "100000", "90000", "40000"):
            self.assertNotIn(secret, dumped)
        self.assertIsNone(re.search(r'"value"|"amount"|"income":|"expense":', dumped))
        self.assertEqual(context["credit"]["cards"][0]["ref"], "Card A")
        self.assertEqual(context["goals"][0]["ref"], "Goal 1")

    def test_clean_normalises_plan_and_computes_rupees_in_python(self) -> None:
        m = health.build_financial_health(self.db)
        raw = {
            "headline": "h", "summary": "s",
            "pillars": [{"key": k, "verdict": "okay", "insight": "i", "action": "a"} for k in ("goals", "savings", "savings", "bogus")],
            "priorities": [{"title": "t", "detail": "d", "impact": "high", "pillar": "credit"}] * 6,
            "surplus_plan": [
                {"bucket": "emergency_fund", "pct": 30, "reason": "r"},
                {"bucket": "investing", "pct": 30, "reason": "r"},
                {"bucket": "investing", "pct": 20, "reason": "dup"},
                {"bucket": "crypto", "pct": 20, "reason": "x"},
            ],
            "spending_types": [{"category": "House Rent", "type": "need"}, {"category": "Ghost", "type": "need"}],
            "goal_notes": [{"goal_ref": "Goal 1", "note": "n"}, {"goal_ref": "Goal 9", "note": "x"}],
            "spending_insight": "x", "watchouts": ["a", "", "b", "c", "d"],
        }
        content = ai._clean(raw, m)
        self.assertEqual([p.key for p in content.pillars], ["savings", "goals"])
        self.assertEqual(len(content.priorities), 4)
        plan = {p.bucket: p for p in content.surplus_plan}
        self.assertEqual(plan["investing"].pct, 62.5)  # (30+20)/80
        self.assertEqual(plan["emergency_fund"].monthly_amount, 26200.0)  # 37.5% of ₹70k surplus, rounded to 100
        split = {s.type: s.share_of_spend_pct for s in content.spend_split}
        self.assertEqual(split, {"need": 66.7, "want": 33.3})  # unclassified "Dining Out" → want
        self.assertEqual([g.goal_ref for g in content.goal_notes], ["Goal 1"])
        self.assertEqual(content.watchouts, ["a", "b", "c"])


if __name__ == "__main__":
    unittest.main()
