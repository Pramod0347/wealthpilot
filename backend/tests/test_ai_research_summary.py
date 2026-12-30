from __future__ import annotations

import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from time import sleep
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base
from app.models.research import AIResearchReport
from app.schemas.research import (
    AIResearchSource,
    AnalystConsensus,
    CompanyFundamentals,
    CompanyOverview,
    CompanyRisk,
    CompanyTechnicals,
    FinancialStatementRow,
)
from app.services import ai_research_service as svc

HEADLINES = [AIResearchSource(id="n1", name="Mint", title="TCS profit rises 24%", data_as_of="2026-12-20")]


def _claim(text: str, *ids: str) -> dict:
    return {"text": text, "source_ids": list(ids)}


def _raw(**changes: object) -> dict:
    return {
        "stance": "bullish",
        "headline": "Steady growth at a fair price.",
        "summary": "Revenue grew 11.2% over the year. Analysts are mostly positive.",
        "performance": [],
        "news": [],
        "analyst_calls": [],
        "bull_points": [_claim("Profit up 24%", "n1"), _claim("Growing fast"), _claim("Margins of 91%", "fundamentals")],
        "bear_points": [_claim("Trading below its high", "market")],
        "watch_next": [_claim("The next quarterly results", "fundamentals")],
        "section_notes": {"valuation": "Priced at 22 times earnings.", "risk": "Moves 77% a year.", "chart": None},
        **changes,
    }


class AISummaryTests(unittest.TestCase):
    def setUp(self) -> None:
        engine = create_engine("sqlite:///:memory:", poolclass=StaticPool, connect_args={"check_same_thread": False})
        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.Session = sessionmaker(bind=engine)
        self.db = self.Session()
        self.addCleanup(self.db.close)
        svc._FAILURES.clear()
        self.addCleanup(svc._FAILURES.clear)

        self.fundamentals = CompanyFundamentals(
            symbol="TCS.NS", pe_trailing=22.1, revenue_growth_yoy=11.2, growth_as_of="2026-09-30", growth_is_old=False,
            results_to="Sep 2026",
            quarterly_statements=[FinancialStatementRow(period="Sep 2026", revenue=65799, net_income=12000)],
        )
        self.overview = CompanyOverview(
            symbol="TCS.NS", display_symbol="TCS", name="Tata Consultancy Services", current_price=2500, fifty_two_week_high=3000
        )
        consensus = AnalystConsensus(rating="buy", analysts_count=41, target_mean=2700)
        self.model = self._patch("generate_json_with_model", return_value=(_raw(), "test-model"))
        self._patch("get_company_overview", side_effect=lambda *a, **k: self.overview)
        self._patch("get_company_fundamentals", side_effect=lambda *a: self.fundamentals)
        self._patch("get_company_technicals", return_value=CompanyTechnicals(symbol="TCS.NS", rsi_14=55))
        self._patch("get_company_risk", return_value=CompanyRisk(symbol="TCS.NS", overall_risk_rating="Low Risk", leverage_risk="Low", liquidity_risk="Low"))
        self._patch("get_analyst_consensus", return_value=consensus)
        self._patch("_fetch_headlines", return_value=HEADLINES)
        settings = self._patch("settings")
        settings.gemini_api_key = "test"

    def _patch(self, name: str, **kwargs: object):
        patcher = patch.object(svc, name, **kwargs)
        self.addCleanup(patcher.stop)
        return patcher.start()

    def _save(self, *, days_ago: float, version: str = svc.PROMPT_VERSION, snapshot: dict | None = None, report: dict | None = None) -> None:
        self.db.add(AIResearchReport(
            symbol="TCS.NS", company_name="TCS", asset_type="STOCK", model_id="m", prompt_version=version,
            evidence_fingerprint="x", evidence_snapshot=snapshot or {}, report=report or {"stance": "neutral", "headline": "Old"},
            created_at=datetime.now(timezone.utc) - timedelta(days=days_ago),
        ))
        self.db.commit()

    # ── Privacy ──
    def test_only_these_fields_reach_the_model(self) -> None:
        evidence, *_ = svc._build_evidence("TCS")
        shape = {key: sorted(value) if isinstance(value, dict) else None for key, value in evidence.items()}
        self.assertEqual(shape, {
            "symbol": None, "company_name": None, "asset_type": None, "sector": None,
            "price": ["current", "from_52w_high_pct"],
            "analyst_consensus": ["analysts_count", "current_price", "rating", "target_high", "target_low", "target_mean", "upside_pct"],
            "performance": ["earnings_growth_yoy_pct", "growth_quarter", "operating_margin_pct", "profit_margin_pct",
                            "recent_quarters_rs_crore", "revenue_growth_yoy_pct", "roe_pct"],
            "valuation": ["dividend_yield_pct", "ev_to_ebitda", "pe_forward", "pe_trailing", "price_to_book"],
            "risk": ["beta", "biggest_fall_1y_pct", "current_ratio", "debt_risk", "debt_to_equity", "rating",
                     "short_term_bills_risk", "yearly_volatility_pct"],
            "chart": ["long_term_trend", "momentum", "rsi_14", "rsi_condition",
                      "vs_200_day_avg_pct", "vs_20_day_avg_pct", "vs_50_day_avg_pct"],
            "data_gaps": None, "headlines": None,
        })
        self.assertEqual(set(evidence["headlines"][0]), {"id", "title", "publisher", "date"})
        self.assertEqual(set(evidence["performance"]["recent_quarters_rs_crore"][0]), {"period", "revenue", "net_profit"})

    # ── Old data ──
    def test_old_quarters_and_undated_growth_are_left_out(self) -> None:
        self.fundamentals = CompanyFundamentals(
            symbol="TCS.NS", pe_trailing=22.1, revenue_growth_yoy=11.2, growth_is_old=True,
            quarterly_statements=[FinancialStatementRow(period="Jun 2025", revenue=1, is_old=True)],
        )
        evidence, *_ = svc._build_evidence("TCS")
        self.assertEqual(evidence["performance"]["recent_quarters_rs_crore"], [])
        self.assertNotIn("revenue_growth_yoy_pct", evidence["performance"])
        self.assertIn("Quarterly revenue and profit are only available up to Jun 2025", evidence["data_gaps"])
        self.assertIn("Recent growth figures are not available", evidence["data_gaps"])

    def test_earlier_quarters_are_kept_behind_a_recent_one(self) -> None:
        self.fundamentals.quarterly_statements.append(FinancialStatementRow(period="Jun 2026", revenue=64000, is_old=True))
        evidence, *_ = svc._build_evidence("TCS")
        self.assertEqual([q["period"] for q in evidence["performance"]["recent_quarters_rs_crore"]], ["Sep 2026", "Jun 2026"])

    def test_risk_levels_say_they_are_risks(self) -> None:
        evidence, *_ = svc._build_evidence("TCS")
        self.assertEqual(evidence["risk"]["short_term_bills_risk"], "Low risk")

    # ── Checks on the answer ──
    def test_unsourced_and_wrong_figures_are_dropped(self) -> None:
        result = svc.generate_or_get_report(self.db, "TCS")
        self.assertEqual([p.text for p in result.report.bull_points], ["Profit up 24%"])
        self.assertEqual(result.report.section_notes.valuation, "Priced at 22 times earnings.")
        self.assertIsNone(result.report.section_notes.risk)
        self.assertEqual((result.headline_count, result.results_to, result.changes), (1, "Sep 2026", None))

    def test_wrong_figure_in_summary_rejects_the_report(self) -> None:
        self.model.return_value = (_raw(summary="Revenue grew 45%."), "m")
        with self.assertRaises(svc.AIResearchProviderFailure):
            svc.generate_or_get_report(self.db, "TCS")
        self.assertEqual(svc.list_reports(self.db, "TCS"), [])

    # ── One call a day ──
    def test_same_day_is_reused_and_refresh_makes_a_new_one(self) -> None:
        first = svc.generate_or_get_report(self.db, "TCS")
        again = svc.generate_or_get_report(self.db, "TCS")
        self.assertEqual((again.id, again.cached, self.model.call_count), (first.id, True, 1))
        self.assertNotEqual(svc.generate_or_get_report(self.db, "TCS", force_refresh=True).id, first.id)
        self.assertEqual(self.model.call_count, 2)

    def test_a_new_ist_day_makes_a_new_report(self) -> None:
        self._save(days_ago=1)
        svc.generate_or_get_report(self.db, "TCS")
        self.assertEqual(self.model.call_count, 1)

    def test_failure_is_not_repeated_until_the_user_asks(self) -> None:
        self.model.side_effect = svc.GeminiGenerationError("busy")
        for _ in range(2):
            with self.assertRaisesRegex(svc.AIResearchProviderFailure, "busy"):
                svc.generate_or_get_report(self.db, "TCS")
        self.assertEqual(self.model.call_count, 1)
        self.model.side_effect = None
        svc.generate_or_get_report(self.db, "TCS", force_refresh=True)
        self.assertEqual(self.model.call_count, 2)

    def test_simultaneous_requests_share_one_call(self) -> None:
        def slow(*_: object, **__: object):
            sleep(0.2)
            return _raw(), "m"

        self.model.side_effect = slow

        def request(force: bool) -> int:
            with self.Session() as db:
                return svc.generate_or_get_report(db, "TCS", force_refresh=force).id

        for force in (False, True):
            self.model.reset_mock()
            with ThreadPoolExecutor(2) as pool:
                ids = list(pool.map(request, [force, force]))
            self.assertEqual((len(set(ids)), self.model.call_count), (1, 1), f"force={force}")

    # ── Changes and older reports ──
    def test_changes_compare_with_an_earlier_day(self) -> None:
        self._save(days_ago=5, snapshot={"consensus": {"target_mean": 2600}, "headlines": []})
        svc.generate_or_get_report(self.db, "TCS")
        latest = svc.generate_or_get_report(self.db, "TCS", force_refresh=True)
        self.assertEqual(latest.changes.items, [
            "View changed: Neutral → Bullish", "Average analyst target: ₹2,600 → ₹2,700", "1 new headline",
        ])

    def test_reports_in_the_old_format_still_open(self) -> None:
        self._save(days_ago=3, version="news-basics-v1", report={
            "stance": "bullish", "headline": "Good", "performance": [], "news": [], "analyst_calls": [],
            "bull_points": ["Plain text"], "bear_points": [],
        })
        report = svc.list_reports(self.db, "TCS")[0]
        self.assertEqual(report.report.bull_points, ["Plain text"])
        self.assertIsNone(report.report.summary)

    # ── Symbols ──
    def test_unknown_symbol(self) -> None:
        self.overview = CompanyOverview(symbol="X.NS", display_symbol="X", name="X", symbol_found=False)
        with self.assertRaisesRegex(svc.AIResearchInvalidSymbol, "couldn't find this symbol"):
            svc.generate_or_get_report(self.db, "X")
        self.model.assert_not_called()


if __name__ == "__main__":
    unittest.main()
