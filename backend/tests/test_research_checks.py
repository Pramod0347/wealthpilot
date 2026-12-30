from __future__ import annotations

import unittest

from app.services.research_checks import NumberChecker, changes_since

EVIDENCE = {
    "symbol": "ABC99",
    "price": {"current": 2497.35, "from_52w_high_pct": -12.34},
    "performance": {
        "revenue_growth_yoy_pct": 11.2,
        "pe_trailing": 22.14,
        "recent_quarters_rs_crore": [{"period": "Sep 2026", "revenue": 65799.0, "net_profit": 100200.0}],
    },
    "headlines": [
        {"id": "n77", "title": "ABC wins Rs 1.2 lakh crore order; Q2 profit jumps 24%, broker sees Rs 3,100", "date": "2026-12-15"},
    ],
}


class NumberCheckTests(unittest.TestCase):
    def setUp(self) -> None:
        self.checker = NumberChecker(EVIDENCE)

    def test_accepts_figures_that_are_in_the_data(self) -> None:
        for text in (
            "Shares are 12.3% below the 52-week high.",
            "Shares are about 12 per cent below their high.",
            "Trades at 22.1x earnings, or roughly 22 times.",
            "Revenue was ₹65,799 crore in the Sep 2026 quarter.",
            "Revenue was about ₹66,000 crore in Q2 FY27.",
            "Revenue of ₹0.66 lakh crore.",
            "Profit was near ₹1,00,000 crore.",
            "Won a ₹1.2 trillion order on 15 Dec.",
            "Profit rose 24% and a broker sees ₹3,100.",
            "Below its 200-day average, unlike the NIFTY 50 and 5G peers.",
            "Growth of 11–12% looks steady.",
            "No figures here.",
        ):
            self.assertTrue(self.checker.ok(text), text)

    def test_rejects_figures_that_are_not(self) -> None:
        for text in (
            "Revenue grew 18%.",
            "Trades at 30x earnings.",
            "Revenue was ₹70,000 crore.",
            "Revenue was ₹65,799 lakh crore.",
            "Growth was 22%.",            # 22 is the P/E, not a percentage
            "A fall of 15%.",             # 15 is only a day in a date
            "Margins hit 77%.",           # 77 is only a headline id
            "Margins hit 99%.",           # 99 is only in the symbol
            "Results in Q3 were strong.",
            "Results in FY25 were strong.",
            "Announced on 16 Dec.",
            "Announced in Nov 2026.",
        ):
            self.assertFalse(self.checker.ok(text), text)


class ChangesTests(unittest.TestCase):
    OLD = {"stance": "bullish", "target_mean": 2600.2, "results_to": "Jun 2026", "risk_rating": "Low Risk",
           "headline_titles": ["ABC wins order"]}

    def test_lists_what_changed(self) -> None:
        new = {"stance": "neutral", "target_mean": 2710.0, "results_to": "Sep 2026", "risk_rating": "Moderate Risk",
               "headline_titles": ["ABC wins order!", "ABC opens plant"]}
        self.assertEqual(changes_since(self.OLD, new), [
            "View changed: Bullish → Neutral",
            "Average analyst target: ₹2,600 → ₹2,710",
            "New results: Sep 2026 quarter",
            "Risk rating: Low Risk → Moderate Risk",
            "1 new headline",
        ])

    def test_nothing_changed(self) -> None:
        self.assertEqual(changes_since(self.OLD, {**self.OLD, "target_mean": 2600.4}), [])

    def test_facts_missing_from_old_reports_are_skipped(self) -> None:
        self.assertEqual(changes_since({"stance": "neutral"}, {**self.OLD, "stance": "neutral"}), [])


if __name__ == "__main__":
    unittest.main()
