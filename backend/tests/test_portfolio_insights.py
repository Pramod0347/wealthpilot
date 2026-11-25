from __future__ import annotations

import json
import unittest
from decimal import Decimal
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.models.cashflow_entry import CashflowEntry
from app.models.holding import Holding
from app.services import portfolio_insights_service as svc

FAKE_SIGNALS = {"roe": 22.0, "revenue_growth_yoy": 15.0, "pe_trailing": None, "rsi_14": 40.0}

FAKE_MODEL_OUTPUT = {
    "headline": "Portfolio is steady; one stock needs a look.",
    "overall_tone": "caution",
    "insights": [
        {"category": "stocks", "tone": "warning", "title": "Loser", "detail": "LOSER is down.", "symbol": "loser"},
        {"category": "spending", "tone": "neutral", "title": "Rent", "detail": "Rent is flat.", "symbol": "NOT_HELD"},
    ],
    "stock_watch": [
        {"symbol": "LOSER", "verdict": "has_potential", "reason": "Healthy ROE.", "key_signals": ["roe", "pe_trailing"]},
        {"symbol": "GHOST", "verdict": "weak", "reason": "Not held.", "key_signals": []},
    ],
}


def _holding(symbol: str, name: str, avg: str, price: str, **extra) -> Holding:
    return Holding(
        symbol=symbol,
        company_name=name,
        quantity=Decimal("10"),
        avg_buy_price=Decimal(avg),
        current_price=Decimal(price),
        exchange="NSE",
        **extra,
    )


class PortfolioInsightsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()
        self.db.add_all([
            _holding("WINNER", "Winner Ltd", "100", "150", sector="IT"),
            _holding("LOSER", "Loser Ltd", "200", "150", sector="Auto"),
            _holding("MYFLAT", "Flat in Pune", "1000", "1100", asset_type="other"),
            _holding("CLOSED", "Closed Ltd", "100", "50", status="Closed"),
            CashflowEntry(month="2026-09", entry_type="income", category="Salary", amount=Decimal("100000")),
            CashflowEntry(month="2026-09", entry_type="expense", category="Food", amount=Decimal("10000")),
            CashflowEntry(month="2026-10", entry_type="income", category="Salary", amount=Decimal("100000")),
            CashflowEntry(month="2026-10", entry_type="expense", category="Food", amount=Decimal("15000")),
        ])
        self.db.commit()
        self.signals_patch = patch.object(svc, "_public_signals", return_value=dict(FAKE_SIGNALS))
        self.signals_patch.start()

    def tearDown(self) -> None:
        self.signals_patch.stop()
        self.db.close()
        Base.metadata.drop_all(self.engine)

    def test_context_contains_no_rupee_amounts_or_private_names(self) -> None:
        context = svc._build_context(self.db)
        dumped = json.dumps(context)

        symbols = {item["symbol"] for item in context["holdings"]}
        self.assertEqual(symbols, {"WINNER", "LOSER", "MYFLAT"})  # closed holdings excluded
        self.assertNotIn("Flat in Pune", dumped)  # "other" asset names are masked
        for forbidden in ("100000", "15000", "10000", "invested", "current_value", "pnl", "amount"):
            self.assertNotIn(forbidden, dumped)

        loser = next(item for item in context["holdings"] if item["symbol"] == "LOSER")
        self.assertEqual(loser["return_pct"], -25.0)
        self.assertEqual(loser["signals"], FAKE_SIGNALS)
        winner = next(item for item in context["holdings"] if item["symbol"] == "WINNER")
        self.assertNotIn("signals", winner)  # only losers get public lookups

        food = context["spending"]["top_expense_categories"][0]
        self.assertEqual(food["change_vs_previous_month_pct"], 50.0)

    def test_clean_content_drops_unknown_symbols_and_null_signals(self) -> None:
        context = svc._build_context(self.db)
        content = svc._clean_content(FAKE_MODEL_OUTPUT, context)

        self.assertEqual(content.insights[0].symbol, "LOSER")
        self.assertIsNone(content.insights[1].symbol)
        self.assertEqual([item.symbol for item in content.stock_watch], ["LOSER"])
        self.assertEqual(content.stock_watch[0].key_signals, ["roe"])  # pe_trailing is null

    def test_reuses_recent_report_and_enforces_refresh_cooldown(self) -> None:
        with patch.object(svc.settings, "gemini_api_key", "test-key"), patch.object(
            svc, "generate_json_with_model", return_value=(FAKE_MODEL_OUTPUT, "test-model")
        ) as model:
            first = svc.generate_insights(self.db)
            second = svc.generate_insights(self.db)
            self.assertFalse(first.cached)
            self.assertTrue(second.cached)
            self.assertEqual(first.id, second.id)
            self.assertEqual(model.call_count, 1)
            self.assertEqual(first.model_id, "test-model")

            with self.assertRaises(svc.InsightsRateLimited):
                svc.generate_insights(self.db, refresh=True)

        latest = svc.get_latest_insights(self.db)
        self.assertIsNotNone(latest)
        self.assertEqual(latest.spending_month, "2026-10")


if __name__ == "__main__":
    unittest.main()
