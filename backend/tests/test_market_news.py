from __future__ import annotations

import unittest
from unittest.mock import MagicMock, patch

from app.schemas.research import MarketIndexItem, MarketNewsItem
from app.services import market_news_service as svc

RSS = b"""<?xml version="1.0"?><rss><channel>
<item><title>Sensex falls 600 points as FIIs sell, crude oil jumps - Mint</title><source>Mint</source>
  <pubDate>Wed, 18 Nov 2026 10:00:00 GMT</pubDate><link>https://example.com/1</link></item>
<item><title>Sensex falls 600 points as FIIs sell, crude oil jumps - Moneycontrol</title><source>Moneycontrol</source>
  <pubDate>Wed, 18 Nov 2026 09:00:00 GMT</pubDate><link>https://example.com/dup</link></item>
<item><title>Stock Market Live Updates: - ET</title><source>ET</source>
  <pubDate>Wed, 18 Nov 2026 11:00:00 GMT</pubDate><link>https://example.com/junk</link></item>
<item><title>HDFC Bank Q2 results: net profit rises 12% - ET</title><source>ET</source>
  <pubDate>Wed, 18 Nov 2026 11:30:00 GMT</pubDate><link>https://example.com/2</link></item>
</channel></rss>"""


def _index(name: str, pct: float | None) -> MarketIndexItem:
    return MarketIndexItem(name=name, symbol=name, price=100, change=1, change_pct=pct, currency="INR", status="ok")


def _news(id_: str, title: str) -> MarketNewsItem:
    return MarketNewsItem(id=id_, title=title, summary="", source="Mint", published_at="18 Nov",
                          category="MARKETS", sentiment=svc._sentiment(title), url=f"https://x/{id_}")


class MarketNewsTests(unittest.TestCase):
    def test_headlines_deduped_classified_and_market_stories_first(self) -> None:
        response = MagicMock()
        response.read.return_value = RSS
        response.__enter__.return_value = response
        with patch.object(svc.urllib.request, "urlopen", return_value=response):
            items = svc.fetch_market_headlines()

        self.assertEqual([i.title for i in items], [
            "Sensex falls 600 points as FIIs sell, crude oil jumps",
            "HDFC Bank Q2 results: net profit rises 12%",
        ])
        self.assertEqual(items[0].sentiment, "BEARISH")
        self.assertEqual(items[1].category, "EARNINGS")
        self.assertEqual(items[0].published_at, "18 Nov, 3:30 PM")  # IST

    def test_repeated_stories_live_pages_and_predictions_are_left_out(self) -> None:
        titles = [
            "Sensex gains 134 points, Nifty ends above 25,500 as banks rally",
            "Closing bell: Sensex gains 134 points; Nifty above 25,500",
            "Stock Market LIVE Updates: Sensex, Nifty open higher",
            "Nifty prediction for Thursday: key levels",
            "Stocks to watch tomorrow: TCS, Infosys",
            "RBI holds repo rate at policy meeting",
        ]
        rows = [{"title": t, "publisher": "Mint", "published": None, "url": None} for t in titles]
        kept = [row for row in rows if not svc._JUNK.search(row["title"])]
        with patch.object(svc, "_fetch_rss", side_effect=[kept, []]):
            items = svc.fetch_market_headlines()
        self.assertEqual([i.title for i in items], [titles[0], titles[5]])

    def test_old_stories_and_extra_round_ups_are_left_out(self) -> None:
        titles = [
            "Sensex climbs over 600 points, Nifty trades above 15,700",
            "Closing bell: markets recover late",
            "Sensex and Nifty edge up as crude cools",
            "Nifty reclaims 25,500 while Sensex adds modest gains",
            "Banks lead Sensex, Nifty rebound; realty shines",
            "Sensex, Nifty snap losing streak on global cues",
            "RBI holds repo rate at policy meeting",
        ]
        rows = [{"title": t, "publisher": "Mint", "published": None, "url": None} for t in titles]
        with patch.object(svc, "_fetch_rss", side_effect=[rows, []]):
            items = svc.fetch_market_headlines(25526.0)
        self.assertEqual([i.title for i in items], [*titles[1:5], titles[6]])

    def test_unknown_direction_never_claims_a_rise_or_fall(self) -> None:
        with patch.object(svc, "generate_json_with_model", side_effect=svc.GeminiGenerationError("off")):
            result = svc.build_market_explainer([_index("NIFTY 50", None)], [_news("n1", "Sensex falls")])
        self.assertEqual((result.direction, result.headline), ("UNKNOWN", "What moved the market today"))

    def test_network_failure_returns_empty(self) -> None:
        with patch.object(svc.urllib.request, "urlopen", side_effect=TimeoutError):
            self.assertEqual(svc.fetch_market_headlines(), [])

    def test_ai_explainer_drops_unsourced_reasons(self) -> None:
        headlines = [_news("n1", "Sensex falls as FIIs sell")]
        raw = {"summary": "FII selling dragged markets.", "reasons": [
            {"text": "FIIs sold heavily", "source_ids": ["n1"]},
            {"text": "Made-up reason", "source_ids": ["n99"]},
        ]}
        with patch.object(svc, "generate_json_with_model", return_value=(raw, "m")):
            result = svc.build_market_explainer([_index("NIFTY 50", -0.8)], headlines)

        self.assertEqual(result.direction, "DOWN")
        self.assertEqual(result.headline, "Why the market fell today")
        self.assertEqual(result.generated_by, "AI")
        self.assertEqual([r.text for r in result.reasons], ["FIIs sold heavily"])
        self.assertEqual(result.index_moves, ["NIFTY 50 -0.80%"])

    def test_falls_back_to_matching_headlines_without_gemini(self) -> None:
        headlines = [_news("n1", "Sensex falls 500 points"), _news("n2", "Nifty jumps to record high")]
        with patch.object(svc, "generate_json_with_model", side_effect=svc.GeminiGenerationError("off")):
            result = svc.build_market_explainer([_index("NIFTY 50", 1.2)], headlines)

        self.assertEqual(result.headline, "Why the market rose today")
        self.assertEqual(result.generated_by, "HEADLINES")
        self.assertEqual([r.source_ids for r in result.reasons], [["n2"]])


if __name__ == "__main__":
    unittest.main()
