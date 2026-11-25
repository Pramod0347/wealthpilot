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
