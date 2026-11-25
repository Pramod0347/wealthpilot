from __future__ import annotations

import unittest
from unittest.mock import Mock, patch

from app.schemas.research import (
    CompanyFundamentals,
    CompanyOverview,
    CompanyResearchBundle,
    CompanyRisk,
    CompanyTechnicals,
    CompanyValuationScenarios,
)
from app.services import research_service


class ResearchMarketCacheTests(unittest.TestCase):
    def setUp(self) -> None:
        research_service._BUNDLE_CACHE.clear()

    def tearDown(self) -> None:
        research_service._BUNDLE_CACHE.clear()

    def test_bundle_uses_short_quote_cache_and_supports_explicit_refresh(self) -> None:
        initial_overview = CompanyOverview(symbol="RELIANCE.NS", display_symbol="RELIANCE", name="Reliance", current_price=100)
        refreshed_overview = initial_overview.model_copy(update={"current_price": 105})
        overview_fetch = Mock(side_effect=[initial_overview, refreshed_overview])
        fundamentals = CompanyFundamentals(symbol="RELIANCE.NS")
        technicals = CompanyTechnicals(symbol="RELIANCE.NS")
        risk = CompanyRisk(symbol="RELIANCE.NS")
        valuation = CompanyValuationScenarios(symbol="RELIANCE.NS")

        with (
            patch.object(research_service, "get_company_overview", overview_fetch),
            patch.object(research_service, "get_company_fundamentals", return_value=fundamentals),
            patch.object(research_service, "get_company_technicals", return_value=technicals),
            patch.object(research_service, "get_company_risk", return_value=risk),
            patch.object(research_service, "get_company_valuation_scenarios", return_value=valuation),
        ):
            first_bundle = research_service.get_company_research_bundle("RELIANCE")
            cached_bundle = research_service.get_company_research_bundle("RELIANCE.NS")
            refreshed_bundle = research_service.get_company_research_bundle("RELIANCE", force_refresh=True)

        self.assertIsInstance(first_bundle, CompanyResearchBundle)
        self.assertIs(cached_bundle, first_bundle)
        self.assertEqual(refreshed_bundle.overview.current_price, 105)
        self.assertEqual(overview_fetch.call_count, 2)
        overview_fetch.assert_any_call("RELIANCE.NS", force_refresh=False)
        overview_fetch.assert_any_call("RELIANCE.NS", force_refresh=True)
        self.assertEqual(research_service.QUOTE_CACHE_TTL_SECONDS, 60)
        self.assertEqual(research_service.BUNDLE_CACHE_TTL_SECONDS, 60)
        self.assertEqual(research_service.FUNDAMENTALS_CACHE_TTL_SECONDS, 6 * 60 * 60)


if __name__ == "__main__":
    unittest.main()
