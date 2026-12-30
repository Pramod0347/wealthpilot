from __future__ import annotations

import unittest
from decimal import Decimal
from datetime import datetime
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.models.research import ResearchWatchlist, ResearchWatchlistItem, SavedResearchNote
from app.schemas.research import (
    ResearchWatchlistCreate,
    ResearchWatchlistItemCreate,
    SavedResearchNoteCreate,
    SavedResearchNoteUpdate,
)
from app.services.research_service import (
    add_watchlist_item,
    create_saved_research_note,
    create_watchlist,
    delete_saved_research_note,
    delete_watchlist,
    delete_watchlist_item,
    ensure_default_watchlist,
    list_saved_research_notes,
    list_watchlists,
    search_symbols,
    update_saved_research_note,
)


class ResearchWorkspaceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)
        quotes = patch("app.services.research_service.get_cached_quotes", return_value={})
        quotes.start()
        self.addCleanup(quotes.stop)

    def tearDown(self) -> None:
        Base.metadata.drop_all(self.engine)

    def test_search_catalog_stocks_and_etfs(self) -> None:
        # Search Reliance
        rel_results = search_symbols("RELIANCE")
        self.assertTrue(len(rel_results) > 0)
        self.assertEqual(rel_results[0].symbol, "RELIANCE.NS")
        self.assertEqual(rel_results[0].asset_type, "STOCK")

        # Search ETF
        etf_results = search_symbols("GOLDBEES", asset_type="ETF")
        self.assertTrue(len(etf_results) > 0)
        self.assertEqual(etf_results[0].symbol, "GOLDBEES.NS")
        self.assertEqual(etf_results[0].asset_type, "ETF")

        # Search by sector
        tech_results = search_symbols("Technology")
        self.assertTrue(len(tech_results) > 0)

        # Fallback unknown symbol
        unknown_results = search_symbols("ZOMATOXYZ")
        self.assertTrue(len(unknown_results) > 0)
        self.assertEqual(unknown_results[0].display_symbol, "ZOMATOXYZ")
        self.assertEqual(unknown_results[0].symbol, "ZOMATOXYZ.NS")

    def test_watchlist_lifecycle(self) -> None:
        with self.Session() as db:
            # 1. Default watchlist created automatically
            def_wl = ensure_default_watchlist(db)
            self.assertEqual(def_wl.name, "Core Watchlist")

            # 2. Add ticker to watchlist
            item = add_watchlist_item(
                db,
                def_wl.id,
                ResearchWatchlistItemCreate(
                    symbol="TCS.NS",
                    name="Tata Consultancy Services Ltd",
                    asset_type="STOCK",
                    target_price=Decimal("4200.00"),
                    notes="Solid cashflow generator",
                ),
            )
            self.assertEqual(item.symbol, "TCS.NS")
            self.assertEqual(item.name, "Tata Consultancy Services Ltd")

            # 3. Add ETF
            item2 = add_watchlist_item(
                db,
                def_wl.id,
                ResearchWatchlistItemCreate(
                    symbol="NIFTYBEES.NS",
                    name="Nippon India Nifty 50 BeES ETF",
                    asset_type="ETF",
                ),
            )
            self.assertEqual(item2.symbol, "NIFTYBEES.NS")

            # 4. List watchlists
            watchlists = list_watchlists(db)
            self.assertEqual(len(watchlists), 1)
            self.assertEqual(len(watchlists[0].items), 2)

            # 5. Prevent duplicate item in watchlist
            with self.assertRaises(ValueError):
                add_watchlist_item(
                    db,
                    def_wl.id,
                    ResearchWatchlistItemCreate(
                        symbol="TCS.NS",
                        name="Tata Consultancy Services Ltd",
                        asset_type="STOCK",
                    ),
                )

            # 6. Delete watchlist item
            delete_watchlist_item(db, def_wl.id, item.id)
            watchlists_after = list_watchlists(db)
            self.assertEqual(len(watchlists_after[0].items), 1)

    def test_saved_research_notes_lifecycle(self) -> None:
        with self.Session() as db:
            # 1. Create research note
            note = create_saved_research_note(
                db,
                SavedResearchNoteCreate(
                    symbol="INFY.NS",
                    company_name="Infosys Limited",
                    title="AI Cloud Acceleration Thesis",
                    thesis="Strong enterprise deal momentum and digital transformation contracts.",
                    rating="BULLISH",
                    target_price=Decimal("2100.00"),
                    horizon="12 Months",
                ),
            )
            self.assertEqual(note.symbol, "INFY.NS")
            self.assertEqual(note.rating, "BULLISH")

            # 2. List notes
            all_notes = list_saved_research_notes(db)
            self.assertEqual(len(all_notes), 1)
            self.assertEqual(all_notes[0].title, "AI Cloud Acceleration Thesis")

            # 3. Filter notes by symbol
            infy_notes = list_saved_research_notes(db, symbol="INFY.NS")
            self.assertEqual(len(infy_notes), 1)
            tcs_notes = list_saved_research_notes(db, symbol="TCS.NS")
            self.assertEqual(len(tcs_notes), 0)

            # 4. Update note
            updated = update_saved_research_note(
                db, note.id, SavedResearchNoteUpdate(rating="NEUTRAL", target_price=Decimal("1950.00"))
            )
            self.assertEqual(updated.rating, "NEUTRAL")
            self.assertEqual(updated.target_price, Decimal("1950.00"))

            # 5. Delete note
            delete_saved_research_note(db, note.id)
            self.assertEqual(len(list_saved_research_notes(db)), 0)

    def test_company_research_bundle_aggregation(self) -> None:
        from app.services.research_service import get_company_research_bundle

        bundle = get_company_research_bundle("RELIANCE.NS")
        self.assertEqual(bundle.symbol, "RELIANCE.NS")
        self.assertIsNotNone(bundle.overview)
        self.assertIsNotNone(bundle.fundamentals)
        self.assertIsNotNone(bundle.technicals)
        self.assertIsNotNone(bundle.valuation)
        self.assertIsNotNone(bundle.risk)
        self.assertEqual(bundle.overview.symbol, "RELIANCE.NS")

    def test_research_home_data_structure(self) -> None:
        from app.services import research_service

        research_service._RESEARCH_HOME_CACHE = None
        quotes = {
            "^NSEI": {
                "price": 25000.0,
                "change": 200.0,
                "change_pct": 0.8,
                "volume": None,
                "market_date": datetime(2026, 10, 29),
            },
            "INR=X": {
                "price": 88.0,
                "change": 0.1,
                "change_pct": 0.1,
                "volume": None,
                "market_date": datetime(2026, 10, 29),
            },
            "RELIANCE.NS": {
                "price": 1500.0,
                "change": 30.0,
                "change_pct": 2.0,
                "volume": 2_500_000.0,
                "market_date": datetime(2026, 10, 29),
            },
        }
        with patch.object(research_service, "_fetch_research_quotes", return_value=quotes):
            home_data = research_service.get_research_home_data(force_refresh=True)

        self.assertEqual(len(home_data.indices), 6)
        self.assertEqual(home_data.indices[0].price, 25000.0)
        self.assertEqual(home_data.top_gainers[0].symbol, "RELIANCE.NS")
        self.assertEqual(home_data.top_gainers[0].price, 1500.0)
        self.assertEqual(home_data.top_gainers[0].volume_display, "2.5M")
        self.assertEqual(home_data.most_active[0].symbol, "RELIANCE.NS")
        self.assertIsNotNone(home_data.ai_pulse)
        self.assertEqual(home_data.last_updated, "29 Oct 2026")
        self.assertEqual(home_data.latest_news, [])
        research_service._RESEARCH_HOME_CACHE = None
        self.assertIsNotNone(home_data.last_updated)


if __name__ == "__main__":
    unittest.main()
