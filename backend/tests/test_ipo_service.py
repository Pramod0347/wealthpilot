from __future__ import annotations

import json
import unittest
from unittest.mock import patch

from app.schemas.research import IPOListing, IPORiskAnalysisRequest
from app.services import ipo_service
from app.services.ipo_service import (
    IPODataSourceError,
    IPOAIUnavailable,
    analyze_ipo_risk,
    get_ipo_listings,
    parse_ipo_listings,
)


def _record(name: str, status: str, category: str, **overrides: str) -> dict[str, str]:
    record = {
        "~ipo_name": name,
        "Name": f"<a href='/gmp/x/1/'>{name}</a> <span>IPO</span><span>{status}</span>",
        "~ipo_status1": status,
        "~ipo_category1": category,
        "~id": "101",
        "~max_gmp1": "25",
        "~gmp_percent_calc": "12.50",
        "Sub": "2.5x",
        "Price (₹)": "200",
        "IPO Size": "&#8377;120.00 Cr",
        "Lot": "75",
        "Open": "11-Dec",
        "Close": "15-Dec",
        "BoA Dt": "16-Dec",
        "Listing": "18-Dec",
        "Updated-On": "<small>9-Dec 23:37</small>",
        "~urlrewrite_folder_name": "/gmp/mainboard-demo-ipo/101/",
    }
    record.update(overrides)
    return record


def _page(records: list[dict[str, str]]) -> str:
    """The provider ships its table data inside the page's Next.js data chunks."""
    flight = '5:["$","div",null,{"rows":' + json.dumps(records) + "}]"
    half = len(flight) // 2  # the data arrives split over several chunks
    return "".join(
        f"<script>self.__next_f.push([1,{json.dumps(part)}])</script>" for part in (flight[:half], flight[half:])
    )


IPO_PAGE = _page([
    _record("Mainboard Demo", "U", "IPO"),
    _record(
        "SME Demo", "O", "SME", **{"~id": "202", "~max_gmp1": "0", "~gmp_percent_calc": "0.00", "Sub": "-",
        "Lot": "1600", "Open": "10-Dec", "~urlrewrite_folder_name": "/gmp/sme-demo-ipo/202/"},
    ),
    _record("Already Listed", "LP", "IPO", **{"~id": "303"}),
])


class IPOServiceTests(unittest.TestCase):
    def test_extracts_mainboard_data_without_claiming_applicant_count(self) -> None:
        listings = parse_ipo_listings(IPO_PAGE, "mainboard")

        self.assertEqual(len(listings), 1)
        listing = listings[0]
        self.assertEqual(listing.id, "101")
        self.assertEqual(listing.name, "Mainboard Demo")
        self.assertEqual(listing.board, "mainboard")
        self.assertEqual(listing.status, "upcoming")
        self.assertEqual(listing.gmp, 25)
        self.assertEqual(listing.gmp_percent, 12.5)
        self.assertEqual(listing.subscription_multiple, 2.5)
        self.assertEqual(listing.close_date, "15-Dec")
        self.assertEqual(listing.issue_size, "₹120.00 Cr")
        self.assertEqual(listing.updated_at, "9-Dec 23:37")
        self.assertEqual(listing.source_url, "https://www.investorgain.com/gmp/mainboard-demo-ipo/101/")
        self.assertFalse(hasattr(listing, "applicant_count"))

    def test_extracts_sme_and_keeps_missing_gmp_or_subscription_unknown(self) -> None:
        listings = parse_ipo_listings(IPO_PAGE, "sme")

        self.assertEqual(len(listings), 1)
        listing = listings[0]
        self.assertEqual(listing.name, "SME Demo")
        self.assertEqual(listing.board, "sme")
        self.assertEqual(listing.status, "open")
        self.assertIsNone(listing.gmp)
        self.assertIsNone(listing.subscription_multiple)
        self.assertEqual(listing.open_date, "10-Dec")
        self.assertEqual(listing.lot_size, 1600)

    def test_both_boards_share_one_download_and_survive_an_outage(self) -> None:
        with (
            patch.object(ipo_service, "_IPO_CACHE", None),
            patch.object(ipo_service, "_download_ipo_page", return_value=IPO_PAGE) as download,
        ):
            first = get_ipo_listings("mainboard")
            self.assertEqual(len(get_ipo_listings("sme")["listings"]), 1)
            download.assert_called_once()

            download.side_effect = IPODataSourceError("down")
            fallback = get_ipo_listings("mainboard", refresh=True)
            self.assertEqual(fallback["fetched_at"], first["fetched_at"])

    def test_outage_without_cached_data_is_reported(self) -> None:
        with (
            patch.object(ipo_service, "_IPO_CACHE", None),
            patch.object(ipo_service, "_download_ipo_page", side_effect=IPODataSourceError("down")),
            self.assertRaises(IPODataSourceError),
        ):
            get_ipo_listings("mainboard")

    def test_unannounced_price_is_unknown_not_zero(self) -> None:
        page = _page([_record("Early Bird", "U", "IPO", **{"Price (₹)": "0", "~max_gmp1": "8", "~gmp_percent_calc": "0.00"})])
        listing = parse_ipo_listings(page, "mainboard")[0]
        self.assertIsNone(listing.issue_price)
        self.assertEqual(listing.gmp, 8)
        self.assertIsNone(listing.gmp_percent)

    def test_page_without_ipo_data_is_reported(self) -> None:
        with self.assertRaises(IPODataSourceError):
            parse_ipo_listings("<html><body>maintenance</body></html>", "mainboard")

    def test_rejects_unknown_board(self) -> None:
        with self.assertRaises(ValueError):
            parse_ipo_listings(IPO_PAGE, "all")

    @patch("app.services.ipo_service.generate_json_with_model")
    def test_ai_analysis_is_structured_and_uses_a_non_advisory_prompt(self, generate) -> None:
        generate.return_value = ({
            "signal": "mixed",
            "risk_level": "unknown",
            "confidence": "low",
            "summary": "The available snapshot is incomplete.",
            "positives": [],
            "risks": ["GMP is speculative."],
            "data_gaps": ["Prospectus financials are unavailable."],
        }, "test-model")
        listing = IPOListing(
            id="101",
            name="Mainboard Demo",
            board="mainboard",
            status="upcoming",
            source_url="https://www.investorgain.com/gmp/mainboard-demo-ipo/101/",
        )

        with patch("app.services.ipo_service.settings.gemini_api_key", "configured"):
            result = analyze_ipo_risk(IPORiskAnalysisRequest(listing=listing))

        self.assertEqual(result.signal, "mixed")
        prompt = " ".join(generate.call_args.args[0].split())
        self.assertIn("Never say an IPO is safe", prompt)
        self.assertIn("subscription multiples are not applicant counts", prompt)

    @patch("app.services.ipo_service.generate_json_with_model")
    def test_ai_analysis_requires_gemini_configuration(self, generate) -> None:
        listing = IPOListing(
            id="101",
            name="Mainboard Demo",
            board="mainboard",
            status="upcoming",
            source_url="https://www.investorgain.com/gmp/mainboard-demo-ipo/101/",
        )
        with patch("app.services.ipo_service.settings.gemini_api_key", ""):
            with self.assertRaises(IPOAIUnavailable):
                analyze_ipo_risk(IPORiskAnalysisRequest(listing=listing))
        generate.assert_not_called()


if __name__ == "__main__":
    unittest.main()
