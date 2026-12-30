from __future__ import annotations

import unittest
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.database import Base
from app.models.holding import Holding
from app.services import day_change_service as service
from app.services.quote_change import LastChange

NOW = datetime(2026, 12, 16, 5, 30, tzinfo=timezone.utc)  # Wednesday, NSE open
DAY = date(2026, 12, 16)


def _holding(symbol: str, **overrides: object) -> Holding:
    values: dict[str, object] = {
        "symbol": symbol, "company_name": symbol, "asset_type": "stock", "country": "IN", "currency": "INR",
        "fx_rate_to_inr": Decimal("1"), "quantity": Decimal("10"), "avg_buy_price": Decimal("10"),
        "current_price": Decimal("10"), "price_source": "yfinance",
    }
    return Holding(**{**values, **overrides})


class DayChangeTests(unittest.TestCase):
    def setUp(self) -> None:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        service._cache.clear()
        self.addCleanup(service._cache.clear)

    def _run(self, quotes: dict[str, LastChange | None], now: datetime = NOW):
        with patch.object(service, "_fetch_change", side_effect=lambda symbol: quotes[symbol]) as fetch:
            return service.get_day_change(self.db, now), fetch.call_count

    def test_totals_weigh_each_stock_and_convert_us_ones(self) -> None:
        self.db.add_all([_holding("AAA"), _holding("USX", country="US", currency="USD", quantity=Decimal("2"))])
        self.db.commit()
        with patch("app.services.holdings_service.get_latest_usd_to_inr_rate", return_value=Decimal("90")):
            result, _ = self._run({"AAA.NS": LastChange(98, 100, DAY), "USX": LastChange(11, 10, date(2026, 12, 15))})
        # 10 x -2 = -20 on 1000; 2 x 1 x 90 = +180 on 1800
        self.assertEqual(result.change_amount, Decimal("160.00"))
        self.assertEqual(result.change_pct, Decimal("5.71"))
        self.assertEqual(result.market_date, DAY)
        self.assertEqual([item.symbol for item in result.items], ["USX", "AAA"])

    def test_leaves_out_funds_manual_prices_and_sold_holdings(self) -> None:
        self.db.add_all([
            _holding("AAA"), _holding("122639", asset_type="mutual_fund"),
            _holding("MAN", price_source="manual"), _holding("OLD", quantity=Decimal("0")),
        ])
        self.db.commit()
        result, calls = self._run({"AAA.NS": LastChange(101, 100, DAY)})
        self.assertEqual(calls, 1)
        self.assertEqual([item.symbol for item in result.items], ["AAA"])

    def test_unknown_previous_close_is_reported_not_guessed(self) -> None:
        self.db.add(_holding("AAA"))
        self.db.commit()
        result, _ = self._run({"AAA.NS": LastChange(101, None, DAY)})
        self.assertIsNone(result.change_amount)
        self.assertIsNone(result.change_pct)
        self.assertEqual(result.missing, ["AAA"])

    def test_cache_and_failed_refresh_keeps_last_answer(self) -> None:
        self.db.add(_holding("AAA"))
        self.db.commit()
        self._run({"AAA.NS": LastChange(101, 100, DAY)})
        _, calls = self._run({"AAA.NS": None}, NOW + timedelta(seconds=30))
        self.assertEqual(calls, 0)
        result, calls = self._run({"AAA.NS": None}, NOW + timedelta(minutes=2))
        self.assertEqual(calls, 1)
        self.assertEqual(result.change_amount, Decimal("10.00"))


if __name__ == "__main__":
    unittest.main()
