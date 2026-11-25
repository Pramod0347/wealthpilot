import unittest
from unittest.mock import patch

from fastapi import HTTPException

from app.api.routes.holdings import get_holding_technicals
from app.models.holding import Holding


class _DB:
    def __init__(self, holding: Holding | None) -> None:
        self.holding = holding

    def get(self, _model: type[Holding], _holding_id: int) -> Holding | None:
        return self.holding


class HoldingsChartTechnicalsTests(unittest.TestCase):
    def test_uses_portfolio_history_symbol_for_pivot_levels(self) -> None:
        holding = Holding(
            id=5,
            symbol="GOLD",
            company_name="Gold",
            asset_type="other",
            country="IN",
        )
        expected = object()

        with (
            patch("app.api.routes.holdings.resolve_price_history_symbol", return_value="GOLDBEES.NS"),
            patch("app.api.routes.holdings.get_company_technicals", return_value=expected) as get_technicals,
        ):
            result = get_holding_technicals(5, _DB(holding))  # type: ignore[arg-type]

        self.assertIs(result, expected)
        get_technicals.assert_called_once_with("GOLDBEES.NS")

    def test_mutual_fund_does_not_offer_daily_pivot_levels(self) -> None:
        holding = Holding(
            id=5,
            symbol="ICICI_SHORT_TERM_FUND",
            company_name="ICICI Prudential Short Term Fund",
            asset_type="mutual_fund",
            country="IN",
        )

        with self.assertRaises(HTTPException) as raised:
            get_holding_technicals(5, _DB(holding))  # type: ignore[arg-type]

        self.assertEqual(raised.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
