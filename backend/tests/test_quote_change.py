from __future__ import annotations

import unittest
from datetime import date, datetime
from unittest.mock import MagicMock, patch

import pandas as pd

from app.services import market_service, research_service
from app.services.quote_change import closes_by_day, has_gap, last_change

# Real NIFTY figures: Yahoo's daily data had no 22 Dec 2026 close.
MON, TUE, WED = date(2026, 12, 21), date(2026, 12, 22), date(2026, 12, 23)
DAILY = {MON: 25495.6, WED: 25525.05}
INTRADAY = {MON: 25495.6, TUE: 25446.15, WED: 25525.0}


def _frame(closes: dict[date, float | None]) -> pd.DataFrame:
    index = pd.DatetimeIndex([datetime(d.year, d.month, d.day, 10) for d in closes])
    return pd.DataFrame({"Close": list(closes.values()), "Volume": [100.0] * len(closes)}, index=index)


class QuoteChangeTests(unittest.TestCase):
    def test_missing_previous_day_is_filled_from_intraday(self) -> None:
        self.assertTrue(has_gap(DAILY))
        result = last_change(DAILY, INTRADAY)
        self.assertEqual(result.previous, 25446.15)
        self.assertEqual(result.price, 25525.05)  # the daily close wins where both exist
        self.assertAlmostEqual(result.change_pct, 0.31, places=2)

    def test_missing_latest_day_is_filled_from_intraday(self) -> None:
        daily = {MON: 100.0, TUE: 90.0}
        self.assertFalse(has_gap(daily))
        self.assertTrue(has_gap(daily, WED))
        result = last_change(daily, {TUE: 90.0, WED: 99.0}, WED)
        self.assertEqual((result.market_date, result.previous, result.price), (WED, 90.0, 99.0))

    def test_holiday_is_not_missing_data(self) -> None:
        result = last_change(DAILY, {MON: 25495.6, WED: 25525.0})
        self.assertEqual(result.previous, 25495.6)

    def test_unknown_gap_gives_price_but_no_change(self) -> None:
        for intraday in (None, {}):
            result = last_change(DAILY, intraday)
            self.assertEqual(result.price, 25525.05)
            self.assertIsNone(result.change)
            self.assertIsNone(result.change_pct)

    def test_weekend_is_not_a_gap(self) -> None:
        self.assertFalse(has_gap({date(2026, 12, 18): 1.0, MON: 2.0}))

    def test_missing_closes_are_left_out(self) -> None:
        self.assertEqual(closes_by_day(_frame({MON: 1.0, TUE: None, WED: 2.0})), {MON: 1.0, WED: 2.0})
        self.assertEqual(closes_by_day(None), {})

    def test_research_quotes_repair_only_symbols_with_a_gap(self) -> None:
        daily = pd.concat({
            "^NSEI": _frame({MON: 25495.6, TUE: None, WED: 25525.05}),
            "TCS.NS": _frame({MON: 100.0, TUE: 110.0, WED: 121.0}),
        }, axis=1)
        yf = MagicMock()
        yf.download.side_effect = [daily, pd.concat({"^NSEI": _frame(INTRADAY)}, axis=1)]
        with patch.object(research_service, "_load_yfinance", return_value=yf):
            quotes = research_service._download_quotes(["^NSEI", "TCS.NS"])
        self.assertGreater(quotes["^NSEI"]["change_pct"], 0)
        self.assertAlmostEqual(quotes["TCS.NS"]["change_pct"], 10.0)
        self.assertEqual(yf.download.call_args_list[1].kwargs["tickers"], "^NSEI")

    def test_header_ticker_repairs_the_gap_too(self) -> None:
        ticker = MagicMock()
        ticker.history.return_value = _frame(INTRADAY)
        change, change_pct = market_service._index_change(ticker, _frame({MON: 25495.6, WED: 25525.05}))
        self.assertAlmostEqual(change, 78.9, places=1)
        self.assertGreater(change_pct, 0)

        ticker.history.side_effect = RuntimeError("offline")
        self.assertEqual(
            market_service._index_change(ticker, _frame({MON: 25495.6, WED: 25525.05})), (None, None)
        )


if __name__ == "__main__":
    unittest.main()
