import unittest
import math
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from app.services import market_price_service
from app.models.holding import Holding
from app.services.holdings_service import resolve_price_history_symbol


class FakeSeries:
    def __init__(self, value: int) -> None:
        self.value = value
        self.empty = False
        self.iloc = self

    def dropna(self) -> "FakeSeries":
        return self

    def __getitem__(self, _index: int) -> int:
        return self.value


class FakeHistory:
    empty = False
    columns = ("Close",)

    def __init__(self, close: int) -> None:
        self.close = close

    def __getitem__(self, _column: str) -> FakeSeries:
        return FakeSeries(self.close)


class MarketPriceServiceTests(unittest.TestCase):
    def test_chart_history_drops_non_finite_data_and_fills_missing_ohlc(self) -> None:
        import pandas as pd

        from app.services import price_history_service

        fake_history = pd.DataFrame(
            [
                {"Open": 10.0, "High": 12.0, "Low": 9.0, "Close": 11.0, "Volume": 100.0},
                {"Open": float("nan"), "High": 13.0, "Low": 10.0, "Close": 12.0, "Volume": float("nan")},
                {"Open": 10.0, "High": 12.0, "Low": 9.0, "Close": float("nan"), "Volume": 100.0},
            ],
            index=pd.to_datetime(["2026-10-28", "2026-10-29", "2026-10-30"]),
        )

        class FakeTicker:
            def history(self, **_kwargs: object) -> pd.DataFrame:
                return fake_history

        fake_yfinance = SimpleNamespace(Ticker=lambda _symbol: FakeTicker())
        with (
            patch.object(price_history_service, "_load_yfinance", return_value=fake_yfinance),
            patch.dict(price_history_service._PRICE_HISTORY_CACHE, {}, clear=True),
        ):
            rows = price_history_service.fetch_price_history("NAN-REGRESSION", "1M")

        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[1]["open"], 12.0)
        self.assertEqual(rows[1]["volume"], 0)
        self.assertTrue(all(
            isinstance(row[key], (int, float)) and math.isfinite(row[key])
            for row in rows
            for key in ("open", "high", "low", "close", "volume")
        ))

    def test_ambuja_chart_uses_exchange_ticker_for_common_symbol_variants(self) -> None:
        for symbol in ("AMBUJACEM", "AMZUJA CEM"):
            with self.subTest(symbol=symbol):
                holding = Holding(symbol=symbol, company_name="Ambuja Cements", asset_type="stock")
                self.assertEqual(resolve_price_history_symbol(holding), "AMBUJACEM.NS")

    def test_bare_exchange_symbol_gets_indian_market_suffix_for_chart(self) -> None:
        holding = Holding(
            symbol="AMBUJACEM",
            company_name="Ambuja Cements",
            asset_type="stock",
            country="IN",
            exchange="NSE",
            exchange_symbol="AMBUJACEM",
        )

        self.assertEqual(resolve_price_history_symbol(holding), "AMBUJACEM.NS")

    def test_generic_gold_chart_uses_gold_etf_history(self) -> None:
        holding = Holding(symbol="GOLD", company_name="Gold", asset_type="other", sector="Gold")

        self.assertEqual(resolve_price_history_symbol(holding), "GOLDBEES.NS")

    def test_legacy_icici_scheme_code_fetches_current_mfapi_scheme(self) -> None:
        with patch.object(
            market_price_service,
            "_fetch_mf_nav_from_mfapi",
            return_value=Decimal("70.54"),
        ) as fetch_nav:
            price = market_price_service.fetch_latest_market_price("120292")

        self.assertEqual(price, Decimal("70.54"))
        fetch_nav.assert_called_once_with("120754")

    def test_icici_scheme_code_is_canonicalized_for_nav_history(self) -> None:
        from app.services import price_history_service

        class FakeResponse:
            def __enter__(self) -> "FakeResponse":
                return self

            def __exit__(self, *_args: object) -> None:
                return None

            def read(self) -> bytes:
                return b'{"status":"SUCCESS","data":[{"date":"29-10-2026","nav":"70.54"}]}'

        with patch("urllib.request.urlopen", return_value=FakeResponse()) as urlopen:
            rows = price_history_service.fetch_mf_nav_history("120292", "1Y")

        self.assertEqual(rows[0]["value"], 70.54)
        self.assertIn("/mf/120754", urlopen.call_args.args[0].full_url)

    def test_refresh_reads_current_fast_info_without_reusing_stale_price(self) -> None:
        prices = iter((704, 721))

        class FakeTicker:
            def __init__(self, _symbol: str) -> None:
                self.fast_info = {"last_price": next(prices)}

            def history(self, **_kwargs: object) -> None:
                return None

        fake_yfinance = SimpleNamespace(Ticker=FakeTicker)
        with patch.object(market_price_service, "_load_yfinance", return_value=fake_yfinance):
            first_price = market_price_service.fetch_latest_market_price("QQQ")
            refreshed_price = market_price_service.fetch_latest_market_price("QQQ")

        self.assertEqual(first_price, Decimal("704"))
        self.assertEqual(refreshed_price, Decimal("721"))

    def test_prefers_fresh_intraday_price_over_stale_fast_info(self) -> None:
        class FakeTicker:
            fast_info = {"last_price": 704}

            def history(self, **kwargs: object) -> FakeHistory | None:
                if kwargs["interval"] == "1m":
                    return FakeHistory(721)
                return None

        fake_yfinance = SimpleNamespace(Ticker=lambda _symbol: FakeTicker())
        with patch.object(market_price_service, "_load_yfinance", return_value=fake_yfinance):
            price = market_price_service.fetch_latest_market_price("QQQ")

        self.assertEqual(price, Decimal("721"))


if __name__ == "__main__":
    unittest.main()
