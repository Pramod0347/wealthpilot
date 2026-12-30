from __future__ import annotations

import unittest
from datetime import date, datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pandas as pd
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.core.ist import format_ist, ist_day
from app.models.research import ResearchWatchlistItem
from app.services import research_service as svc

TODAY = datetime.now(timezone.utc).date()


def _epoch(day: date) -> int:
    return int(datetime(day.year, day.month, day.day, tzinfo=timezone.utc).timestamp())


def _statement(ends: list[date]) -> pd.DataFrame:
    columns = [pd.Timestamp(end) for end in ends]
    return pd.DataFrame([[1e10] * len(ends), [2e9] * len(ends)], index=["Total Revenue", "Net Income"], columns=columns)


def _bars(count: int = 250, swing: float = 0.002) -> list[dict]:
    closes = [100 * (1 + swing * (-1) ** i) for i in range(count)]
    return [{"time": str(i), "open": c, "high": c, "low": c, "close": c, "volume": 1} for i, c in enumerate(closes)]


class ResearchDataQualityTests(unittest.TestCase):
    def setUp(self) -> None:
        for cache in (svc._INFO_CACHE, svc._OVERVIEW_CACHE, svc._FUNDAMENTALS_CACHE, svc._PEERS_CACHE, svc._QUOTES_CACHE):
            cache.clear()
            self.addCleanup(cache.clear)

    def _with_info(self, info: dict, *, quarters: list[date] = (), years: list[date] = (), bars: list[dict] | None = None):
        ticker = MagicMock(info=info, balance_sheet=None, cashflow=None)
        ticker.financials = _statement(list(years)) if years else None
        ticker.quarterly_financials = _statement(list(quarters)) if quarters else None
        yf = MagicMock()
        yf.Ticker.return_value = ticker
        for target in (
            patch.object(svc, "_load_yfinance", return_value=yf),
            patch.object(svc, "fetch_price_history", return_value=_bars() if bars is None else bars),
        ):
            target.start()
            self.addCleanup(target.stop)
        return yf

    # ── Times ──
    def test_ist_labels_are_really_ist(self) -> None:
        late_evening_utc = datetime(2026, 12, 23, 20, 0, tzinfo=timezone.utc)
        self.assertEqual(format_ist(late_evening_utc), "24 Dec 2026, 01:30 AM IST")
        self.assertEqual(ist_day(late_evening_utc.replace(tzinfo=None)), date(2026, 12, 24))

    # ── Old results ──
    def test_old_results_are_marked_and_growth_is_dated(self) -> None:
        recent, old = TODAY - timedelta(days=80), TODAY - timedelta(days=151)
        self._with_info(
            {"mostRecentQuarter": _epoch(recent), "revenueGrowth": 2.5},
            quarters=[old],
            years=[TODAY - timedelta(days=480), TODAY - timedelta(days=500)],
        )
        funds = svc.get_company_fundamentals("HDFCBANK")
        self.assertTrue(funds.quarterly_statements[0].is_old)
        self.assertEqual([row.is_old for row in funds.annual_statements], [False, True])
        self.assertFalse(funds.growth_is_old)
        self.assertEqual(funds.results_to, recent.strftime("%b %Y"))
        self.assertEqual(funds.revenue_growth_yoy, 250.0)

    def test_revenue_uses_operating_revenue_when_yahoo_has_no_total(self) -> None:
        ends = [TODAY - timedelta(days=80)]
        self._with_info({}, quarters=ends, years=ends)
        ticker = svc._load_yfinance().Ticker("TCS.NS")
        ticker.financials = ticker.financials.rename(index={"Total Revenue": "Operating Revenue"})
        ticker.quarterly_financials = ticker.quarterly_financials.rename(index={"Total Revenue": "Operating Revenue"})
        funds = svc.get_company_fundamentals("TCS")
        self.assertEqual(funds.annual_statements[0].revenue, 1000.0)
        self.assertEqual(funds.quarterly_statements[0].revenue, 1000.0)

    def test_quarter_of_150_days_is_not_old_and_undated_growth_is(self) -> None:
        self._with_info({"revenueGrowth": 0.1}, quarters=[TODAY - timedelta(days=150)])
        funds = svc.get_company_fundamentals("TCS")
        self.assertFalse(funds.quarterly_statements[0].is_old)
        self.assertTrue(funds.growth_is_old)

    # ── Risk ──
    def test_missing_debt_is_not_good_news(self) -> None:
        self._with_info({"currentRatio": 2.0})
        risk = svc.get_company_risk("TCS")
        self.assertEqual(risk.leverage_risk, "Not available")
        self.assertEqual(risk.overall_risk_rating, "Moderate Risk")
        self.assertIsNone(risk.beta)

    def test_low_risk_needs_every_measure(self) -> None:
        self._with_info({"currentRatio": 2.0, "debtToEquity": 10})
        self.assertEqual(svc.get_company_risk("TCS").overall_risk_rating, "Low Risk")

    def test_no_debt_at_all_is_low_not_missing(self) -> None:
        self._with_info({"currentRatio": 2.0, "debtToEquity": 0})
        risk = svc.get_company_risk("TCS")
        self.assertEqual((risk.leverage_risk, risk.risk_indicators[2].value_display), ("Low", "0.0x"))

    def test_banks_and_etfs_do_not_use_debt_ratios(self) -> None:
        self._with_info({"industry": "Banks - Regional", "debtToEquity": 900, "currentRatio": 0.1})
        bank = svc.get_company_risk("HDFCBANK")
        self.assertEqual((bank.leverage_risk, bank.overall_risk_rating), ("Not used", "Low Risk"))
        self.assertEqual(bank.risk_indicators[2].value_display, "Not used for banks")
        svc._INFO_CACHE.clear()
        self.assertEqual(svc.get_company_risk("GOLDBEES").risk_indicators[3].value_display, "Not used for ETFs")

    def test_no_price_history_means_no_rating(self) -> None:
        self._with_info({"currentRatio": 2.0, "debtToEquity": 10}, bars=[])
        self.assertEqual(svc.get_company_risk("TCS").overall_risk_rating, "Not enough data")

    # ── Analyst scenarios ──
    def test_scenarios_are_analyst_targets(self) -> None:
        self._with_info({
            "currentPrice": 100, "numberOfAnalystOpinions": 3,
            "targetLowPrice": 80, "targetMeanPrice": 110, "targetHighPrice": 150,
        })
        valuation = svc.get_company_valuation_scenarios("TCS")
        self.assertEqual(
            [(s.scenario, s.target_price, s.implied_upside_pct) for s in valuation.scenarios],
            [("Low target", 80, -20), ("Average target", 110, 10), ("High target", 150, 50)],
        )
        self.assertEqual(valuation.analysts_count, 3)

    def test_two_analysts_are_not_enough(self) -> None:
        self._with_info({"currentPrice": 100, "numberOfAnalystOpinions": 2, "targetMeanPrice": 110})
        valuation = svc.get_company_valuation_scenarios("TCS")
        self.assertEqual((valuation.scenarios, valuation.scenarios_note), ([], "Not enough analyst coverage"))

    # ── Symbols ──
    def test_etf_outside_the_list_is_recognised_and_unknown_symbol_is_flagged(self) -> None:
        self._with_info({"quoteType": "EQUITY", "longName": "Some Fund House Nifty ETF", "regularMarketPrice": 10})
        self.assertEqual(svc.get_company_overview("NEWFUND").asset_type, "ETF")
        svc._INFO_CACHE.clear()
        self._with_info({})
        self.assertFalse(svc.get_company_overview("NOTREAL1").symbol_found)

    # ── Peers and watchlist ──
    def test_peers_have_ratios_and_are_cached(self) -> None:
        yf = self._with_info({"currentPrice": 50, "trailingPE": 20, "priceToBook": 4})
        peers = svc.get_company_peers("TCS")
        self.assertEqual(len(peers), 4)
        self.assertTrue(all(p.pe_trailing == 20 and p.price_to_book == 4 and p.symbol != "TCS.NS" for p in peers))
        calls = yf.Ticker.call_count
        svc.get_company_peers("TCS")
        self.assertEqual(yf.Ticker.call_count, calls)
        self.assertEqual(svc.get_company_peers("GOLDBEES"), [])

    def test_watchlist_prices_are_fetched_once(self) -> None:
        engine = create_engine("sqlite:///:memory:")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        with sessionmaker(bind=engine)() as db:
            watchlist = svc.ensure_default_watchlist(db)
            for symbol in ("RELIANCE.NS", "GONE.NS"):
                db.add(ResearchWatchlistItem(watchlist_id=watchlist.id, symbol=symbol, name=symbol, asset_type="STOCK"))
            db.commit()
            quote = {"price": 1500.0, "change": 15.0, "change_pct": 1.0}
            with patch.object(svc, "_download_quotes", return_value={"RELIANCE.NS": quote}) as download:
                items = {item.symbol: item for item in svc.list_watchlists(db)[0].items}
                svc.list_watchlists(db)
        self.assertEqual(items["RELIANCE.NS"].current_price, 1500.0)
        self.assertIsNone(items["GONE.NS"].current_price)
        download.assert_called_once()


if __name__ == "__main__":
    unittest.main()
