from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes.holdings import list_holdings
from app.core.database import Base
from app.models.holding import Holding
from app.services import price_refresh_service
from app.services.price_refresh_service import is_market_open, refresh_holding_prices

# Wednesday 16 Dec 2026, 11:00 IST: NSE open, US closed.
IN_SESSION = datetime(2026, 12, 16, 5, 30, tzinfo=timezone.utc)
# Saturday.
WEEKEND = datetime(2026, 12, 19, 5, 30, tzinfo=timezone.utc)


def _holding(symbol: str, **overrides: object) -> Holding:
    values: dict[str, object] = {
        "symbol": symbol,
        "company_name": symbol,
        "asset_type": "stock",
        "country": "IN",
        "currency": "INR",
        "fx_rate_to_inr": Decimal("1"),
        "quantity": Decimal("1"),
        "avg_buy_price": Decimal("10"),
        "current_price": Decimal("10"),
        "price_source": "yfinance",
    }
    values.update(overrides)
    return Holding(**values)


class LivePriceRefreshTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        snapshot = patch.object(price_refresh_service, "upsert_today_snapshot")
        snapshot.start()
        self.addCleanup(snapshot.stop)

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def _refresh(self, fetch, **kwargs: object):
        with patch.object(price_refresh_service, "fetch_latest_market_price", side_effect=fetch):
            return refresh_holding_prices(self.db, **kwargs)

    def test_market_hours(self) -> None:
        self.assertTrue(is_market_open("IN", IN_SESSION))
        self.assertFalse(is_market_open("US", IN_SESSION))
        self.assertFalse(is_market_open("IN", WEEKEND))
        # 09:35 New York, in winter (EST) and in summer (EDT).
        self.assertTrue(is_market_open("US", datetime(2026, 12, 16, 14, 35, tzinfo=timezone.utc)))
        self.assertTrue(is_market_open("US", datetime(2026, 7, 15, 13, 35, tzinfo=timezone.utc)))

    def test_refresh_never_overwrites_a_manual_price(self) -> None:
        self.db.add_all([_holding("HDFCBANK"), _holding("AMZN", country="US", price_source="manual")])
        self.db.commit()

        result = self._refresh(lambda _symbol: Decimal("25"))

        prices = {h.symbol: (h.current_price, h.price_source) for h in self.db.query(Holding)}
        self.assertEqual(prices["HDFCBANK"], (Decimal("25"), "yfinance"))
        self.assertEqual(prices["AMZN"], (Decimal("10"), "manual"))
        self.assertEqual(result.updated_count, 1)

    def test_manual_price_saved_while_fetching_wins(self) -> None:
        self.db.add(_holding("HDFCBANK"))
        self.db.commit()

        def fetch(_symbol: str) -> Decimal:
            with Session(self.engine) as other:
                row = other.query(Holding).one()
                row.current_price = Decimal("99")
                row.price_source = "manual"
                other.commit()
            return Decimal("25")

        self._refresh(fetch)

        self.assertEqual(self.db.query(Holding).one().current_price, Decimal("99"))

    def test_one_failure_does_not_block_other_symbols(self) -> None:
        self.db.add_all([_holding("GOOD"), _holding("BAD")])
        self.db.commit()

        def fetch(symbol: str) -> Decimal:
            if symbol == "BAD.NS":
                raise RuntimeError("provider down")
            return Decimal("25")

        result = self._refresh(fetch)

        self.assertEqual(result.updated_count, 1)
        self.assertEqual([failure.symbol for failure in result.failures], ["BAD"])

    def test_live_poll_only_fetches_open_markets_or_stale_prices(self) -> None:
        recent = IN_SESSION - timedelta(minutes=5)
        self.db.add_all([
            _holding("HDFCBANK", last_price_refreshed_at=recent),
            _holding("MSFT", country="US", last_price_refreshed_at=recent),
            _holding("AAPL", country="US", last_price_refreshed_at=recent - timedelta(hours=2)),
            _holding("PPFAS", asset_type="mutual_fund", exchange_symbol="122639", last_price_refreshed_at=recent),
        ])
        self.db.commit()
        fetched: list[str] = []

        def fetch(symbol: str) -> Decimal:
            fetched.append(symbol)
            return Decimal("25")

        result = self._refresh(fetch, live_only=True, now=IN_SESSION)

        self.assertEqual(sorted(fetched), ["AAPL", "HDFCBANK.NS"])
        self.assertTrue(result.market_open)

    def test_listing_holdings_keeps_manual_pricing(self) -> None:
        self.db.add(_holding("GOLDBEES", exchange_symbol="GOLDBEES.NS", price_source="manual"))
        self.db.commit()

        self.assertEqual(list_holdings(self.db)[0].price_source, "manual")


if __name__ == "__main__":
    unittest.main()
