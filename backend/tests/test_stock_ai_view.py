from __future__ import annotations

import json
import unittest
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.models.holding import Holding
from app.models.holding_snapshot import HoldingSnapshot
from app.models.investment_transaction import InvestmentTransaction
from app.models.security_classification import SecurityClassification
from app.services import classification_service as classifier
from app.services import holding_history_service as history
from app.services import sector_insights_service as sector_ai
from app.services.stock_analytics_service import build_ai_view

D = Decimal
TODAY = date(2026, 11, 11)  # Wednesday


def _prices(start: date, end: date, value: str) -> dict[date, Decimal]:
    out, day = {}, start
    while day <= end:
        if day.weekday() < 5:
            out[day] = D(value)
        day += timedelta(days=1)
    return out


class BuildRowsTests(unittest.TestCase):
    def test_replays_ledger_carries_prices_and_values_today_live(self) -> None:
        holding = Holding(id=1, symbol="ABC", company_name="ABC Ltd", country="IN", current_price=D("130"))
        trades = [
            history._Trade(date(2026, 11, 2), "BUY", D("10"), D("100"), D("0"), D("1")),
            history._Trade(date(2026, 11, 5), "SELL", D("4"), D("120"), D("0"), D("1")),
        ]
        prices = {date(2026, 11, 2): D("100"), date(2026, 11, 3): D("110")}  # gap after the 3rd
        rows = history.build_rows(holding, trades, prices, {}, TODAY)

        by_day = {row["snapshot_date"]: row for row in rows}
        self.assertNotIn(date(2026, 11, 7), by_day)  # Saturday skipped
        self.assertEqual(by_day[date(2026, 11, 4)]["price"], D("110"))  # carried forward
        self.assertEqual(by_day[date(2026, 11, 4)]["quantity"], D("10"))
        self.assertEqual(by_day[date(2026, 11, 5)]["quantity"], D("6"))
        self.assertEqual(by_day[date(2026, 11, 5)]["invested_inr"], D("600.00"))  # avg cost kept on sell
        self.assertEqual(by_day[TODAY]["source"], "live")
        self.assertEqual(by_day[TODAY]["value_inr"], D("780.00"))  # 6 × live 130

    def test_us_cost_uses_trade_fx_and_falls_back_when_rate_is_junk(self) -> None:
        holding = Holding(id=2, symbol="AMZN", company_name="Amazon", country="US", current_price=D("10"), fx_rate_to_inr=D("90"))
        trades = [
            history._Trade(date(2026, 11, 2), "BUY", D("1"), D("10"), D("0"), D("80")),
            history._Trade(date(2026, 11, 3), "BUY", D("1"), D("10"), D("0"), D("0.01")),  # junk rate
        ]
        usd = _prices(date(2026, 11, 1), TODAY, "85")
        with patch.object(history, "_effective_fx_rate", return_value=D("90")):
            rows = history.build_rows(holding, trades, _prices(date(2026, 11, 1), TODAY, "10"), usd, TODAY)
        self.assertEqual(rows[-1]["invested_inr"], D("1650.00"))  # 800 + 850 (day's USD/INR)
        self.assertEqual(rows[-2]["fx_rate_to_inr"], D("85"))

    def test_days_before_provider_data_are_valued_at_cost_and_flagged(self) -> None:
        holding = Holding(id=3, symbol="ETF", company_name="ETF", country="IN", current_price=D("12"))
        trades = [history._Trade(date(2026, 11, 2), "BUY", D("5"), D("10"), D("0"), D("1"))]
        rows = history.build_rows(holding, trades, {date(2026, 11, 9): D("11")}, {}, TODAY)
        first = rows[0]
        self.assertEqual(first["source"], "estimated")
        self.assertEqual(first["value_inr"], D("50.00"))
        self.assertEqual(rows[-2]["source"], "backfill")


class AIViewTests(unittest.TestCase):
    def setUp(self) -> None:
        history._LAST_ATTEMPT.clear()
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()

        def add(symbol, asset_type, sector, qty, avg, price, country="IN"):
            holding = Holding(
                symbol=symbol, company_name=f"{symbol} Ltd", asset_type=asset_type, sector=sector, country=country,
                quantity=D(qty), avg_buy_price=D(avg), current_price=D(price), exchange="NSE",
            )
            self.db.add(holding)
            self.db.flush()
            self.db.add(InvestmentTransaction(
                investment_id=holding.id, transaction_type="BUY", quantity=D(qty), price_per_unit=D(avg),
                transaction_date=date(2026, 10, 1), fees=0, taxes=0, exchange_rate=1,
            ))

        add("BANKA", "stock", "Banking", "10", "100", "120")   # value 1200
        add("BANKB", "stock", " Banking ", "10", "100", "80")  # value 800, sector whitespace normalised
        add("FUND", "mutual_fund", "Mutual Fund", "100", "10", "80")  # value 8000
        add("MYFLAT", "other", None, "1", "500", "500")

        # The user's typed sector is ignored: AI classifications decide the categories.
        def classified(market_symbol, asset_class, sector, industry, cap, style):
            self.db.add(SecurityClassification(
                market_symbol=market_symbol, name=market_symbol, asset_class=asset_class, sector=sector,
                industry=industry, market_cap=cap, style=style, evidence={"source": "test"}, source="ai",
            ))

        classified("BANKA.NS", "indian_equity", "Banking", "Private Bank", "large", "cyclical")
        classified("BANKB.NS", "indian_equity", "Financial Services", "NBFC", "mid", "growth")
        classified("FUND.NS", "debt", "Debt", "Short Duration Debt", "none", "defensive")
        self.db.commit()

    def tearDown(self) -> None:
        self.db.close()
        Base.metadata.drop_all(self.engine)

    def _view(self):
        with patch.object(history, "_fetch_prices", return_value=_prices(date(2026, 9, 1), TODAY, "100")), \
             patch.object(history, "_today", return_value=TODAY), \
             patch("app.services.stock_analytics_service.date") as fake_date:
            fake_date.today.return_value = TODAY
            return build_ai_view(self.db)

    def test_sectors_concentration_and_history(self) -> None:
        with patch.object(classifier, "_yahoo_profile") as yahoo:
            view = self._view()
            yahoo.assert_not_called()  # MYFLAT is "other" with no linked ticker: never looked up
        self.assertTrue(view.history_rebuilt)
        self.assertEqual(view.classification.classified, 4)
        self.assertEqual([s.label for s in view.sectors], ["Banking", "Financial Services"])  # equity only
        banking = view.sectors[0]
        self.assertEqual(banking.return_pct, 20.0)
        self.assertEqual(banking.share_pct, 60.0)  # 1200 of 2000 equity
        exposures = {e.label: e.weight_pct for e in view.exposures}
        self.assertEqual(set(exposures), {"Debt", "Indian Equity", "Other"})
        flat = next(h for h in view.holdings if h.symbol == "MYFLAT")
        self.assertEqual((flat.asset_class, flat.sector), ("Other", "Other"))
        # Funds are excluded from single-stock concentration.
        self.assertEqual(view.concentration.largest_stock, "BANKA")
        self.assertEqual(view.concentration.level, "moderately_concentrated")  # BANKA ~11.4% > 10%
        self.assertEqual(view.history[0].date, date(2026, 10, 1))
        self.assertEqual(view.history[-1].date, TODAY)

    def test_second_load_does_not_refetch_and_ledger_edit_invalidates(self) -> None:
        self._view()
        with patch.object(history, "_fetch_prices") as fetch, patch.object(history, "_today", return_value=TODAY):
            self.assertFalse(history.ensure_history(self.db))
            fetch.assert_not_called()
        banka = self.db.scalar(select(Holding).where(Holding.symbol == "BANKA"))
        history.invalidate_holding_history(self.db, banka.id)
        history._LAST_ATTEMPT.clear()
        with patch.object(history, "_fetch_prices", return_value={}) as fetch, patch.object(history, "_today", return_value=TODAY):
            self.assertTrue(history.ensure_history(self.db))
            self.assertEqual(fetch.call_count, 1)

    def test_ai_context_has_no_amounts_or_private_names(self) -> None:
        context = sector_ai.build_context(self._view())
        dumped = json.dumps(context)
        self.assertNotIn("MYFLAT", dumped)
        for forbidden in ("1200", "8000", "invested", "\"value\"", "pnl"):
            self.assertNotIn(forbidden, dumped)
        self.assertIn("Banking", [s["sector"] for s in context["equity_sectors"]])

    def test_clean_drops_unknown_sectors_and_existing_from_missing(self) -> None:
        names = ["Mutual Funds", "Banking"]
        raw = {
            "headline": "h", "summary": "s",
            "sectors": [
                {"sector": "Banking", "stance": "balanced", "outlook": "neutral", "comment": "c"},
                {"sector": "Crypto", "stance": "overweight", "outlook": "positive", "comment": "x"},
                {"sector": "Mutual Funds", "stance": "overweight", "outlook": "positive", "comment": "m"},
            ],
            "risks": [{"title": "t", "detail": "d"}] * 5, "ideas": [],
            "missing_sectors": ["IT", "Banking", "Pharma"],
        }
        content = sector_ai._clean(raw, names)
        self.assertEqual([s.sector for s in content.sectors], ["Mutual Funds", "Banking"])
        self.assertEqual(content.missing_sectors, ["IT", "Pharma"])
        self.assertEqual(len(content.risks), 3)



class ClassificationTests(unittest.TestCase):
    def test_clean_enforces_taxonomy_and_prefers_real_market_cap(self) -> None:
        evidence = {
            "CDSL.NS": {"name": "CDSL", "market_cap_bucket": "small"},
            "120754": {"name": "ICICI Short Term"},
        }
        raw = {"classifications": [
            {"symbol": "CDSL.NS", "asset_class": "indian_equity", "sector": "Financial Services", "industry": "Depository",
             "market_cap": "large", "style": "growth", "rationale": "r"},
            {"symbol": "120754", "asset_class": "debt", "sector": "Debt", "industry": "Short Duration",
             "market_cap": "multi", "style": "defensive", "rationale": "r"},
            {"symbol": "GHOST.NS", "asset_class": "indian_equity", "sector": "Banking", "industry": "x",
             "market_cap": "large", "style": "growth", "rationale": "r"},
            {"symbol": "CDSL.NS", "asset_class": "indian_equity", "sector": "Crypto", "industry": "x",
             "market_cap": "large", "style": "growth", "rationale": "dup"},
        ]}
        out = {row["market_symbol"]: row for row in classifier.clean_classifications(raw, evidence)}
        self.assertEqual(set(out), {"CDSL.NS", "120754"})
        self.assertEqual(out["CDSL.NS"]["market_cap"], "small")  # Yahoo's real number beats the model
        self.assertEqual(out["120754"]["market_cap"], "none")  # debt has no cap

    def test_cap_buckets(self) -> None:
        self.assertEqual(classifier.cap_bucket(2.9e11, "INR"), "small")  # ₹29k cr
        self.assertEqual(classifier.cap_bucket(9.6e11, "INR"), "mid")
        self.assertEqual(classifier.cap_bucket(1.6e12, "INR"), "large")
        self.assertEqual(classifier.cap_bucket(5e9, "USD"), "mid")
        self.assertIsNone(classifier.cap_bucket(None, "INR"))

    def test_user_override_is_never_replaced(self) -> None:
        engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(engine)
        db = sessionmaker(bind=engine)()
        db.add(SecurityClassification(
            market_symbol="CDSL.NS", name="CDSL", asset_class="indian_equity", sector="Capital Goods & Defence",
            industry="Mine", market_cap="small", style="growth", evidence={}, source="user",
        ))
        db.commit()
        classifier._upsert(db, {
            "market_symbol": "CDSL.NS", "name": "CDSL", "asset_class": "indian_equity", "sector": "Financial Services",
            "industry": "Depository", "market_cap": "small", "style": "growth", "theme": None, "rationale": None, "evidence": {},
        }, model_id="m")
        db.commit()
        row = db.scalar(select(SecurityClassification))
        self.assertEqual((row.sector, row.source), ("Capital Goods & Defence", "user"))
        db.close()


if __name__ == "__main__":
    unittest.main()
