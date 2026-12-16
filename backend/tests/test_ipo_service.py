from __future__ import annotations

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


IPO_TABLE = """
<table>
  <tr><th>Name▲▼</th><th>GMP▲▼</th><th>🔥Rating</th><th>Sub</th>
      <th>Price (₹)</th><th>IPO Size</th><th>Lot</th><th>Open</th>
      <th>Close</th><th>BoA Dt</th><th>Listing</th><th>Updated-On</th><th>Anchor</th></tr>
  <tr><td><a href="/gmp/mainboard-demo-ipo/101/">Mainboard Demo IPOU</a></td>
      <td>₹25 (12.50%)20 ↓ / 25 ↑</td><td>🔥</td><td>2.5x</td><td>200</td>
      <td>₹120.00 Cr</td><td>75</td><td>11-Dec</td><td>15-Dec</td>
      <td>16-Dec</td><td>18-Dec</td><td>9-Dec 23:37</td><td>✅</td></tr>
  <tr><td><a href="/gmp/sme-demo-ipo/202/">SME Demo BSE SMEO</a></td>
      <td>₹-- (0.00%)0 ↓ / 0 ↑</td><td>🔥</td><td>-</td><td>80-84</td>
      <td>₹40.00 Cr</td><td>1,600</td><td>10-DecGMP: 0</td><td>12-Dec</td>
      <td>15-Dec</td><td>17-Dec</td><td>9-Dec 23:30</td><td>❌</td></tr>
  <tr><td><a href="/gmp/allotted-ipo/303/">Already Allotted IPOCAllotted</a></td>
      <td>₹12 (5.00%)</td><td>🔥</td><td>15x</td><td>240</td>
      <td>₹80.00 Cr</td><td>60</td><td>1-Dec</td><td>3-Dec</td>
      <td>4-Dec</td><td>8-Dec</td><td>9-Dec 23:00</td><td>✅</td></tr>
</table>
"""


class IPOServiceTests(unittest.TestCase):
    def test_extracts_mainboard_data_without_claiming_applicant_count(self) -> None:
        listings = parse_ipo_listings(IPO_TABLE, "mainboard")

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
        self.assertFalse(hasattr(listing, "applicant_count"))

    def test_extracts_sme_and_keeps_missing_gmp_or_subscription_unknown(self) -> None:
        listings = parse_ipo_listings(IPO_TABLE, "sme")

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
            patch.object(ipo_service, "_download_ipo_page", return_value=IPO_TABLE) as download,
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

    def test_rejects_unknown_board(self) -> None:
        with self.assertRaises(ValueError):
            parse_ipo_listings(IPO_TABLE, "all")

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
