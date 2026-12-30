from __future__ import annotations

import unittest
from unittest.mock import MagicMock, patch

from app.schemas.research import AIResearchSource
from app.services import ai_research_service as svc
from app.services.research_service import _rating_from_mean

RSS = b"""<?xml version="1.0"?><rss><channel>
<item><title>CDSL Q2 results: Net profit jumps 24% - The Economic Times</title><source>The Economic Times</source>
  <pubDate>Fri, 31 Oct 2026 10:00:00 GMT</pubDate><link>https://example.com/1</link></item>
<item><title>CDSL Q2 results: Net profit jumps 24% - The Economic Times</title><source>The Economic Times</source>
  <pubDate>Fri, 31 Oct 2026 10:00:00 GMT</pubDate><link>https://example.com/dup</link></item>
<item><title>Central Depository Services (CDSL.NS) Stock Price, News, Quote &amp; History - Yahoo</title><source>Yahoo</source>
  <pubDate>Fri, 31 Oct 2026 10:00:00 GMT</pubDate><link>https://example.com/junk</link></item>
<item><title>BSE shares rally 6% after Q2 - IIFL</title><source>IIFL</source>
  <pubDate>Fri, 31 Oct 2026 10:00:00 GMT</pubDate><link>https://example.com/other</link></item>
</channel></rss>"""


def _headline(id_: str, title: str) -> AIResearchSource:
    return AIResearchSource(id=id_, name="Publisher", title=title)


class AIResearchNewsTests(unittest.TestCase):
    def test_headlines_are_deduped_relevant_and_not_quote_pages(self) -> None:
        response = MagicMock()
        response.read.return_value = RSS
        response.__enter__.return_value = response
        with patch.object(svc.urllib.request, "urlopen", return_value=response):
            headlines = svc._fetch_headlines("CDSL.NS", "Central Depository Services (India) Ltd")

        self.assertEqual(len(headlines), 1)
        self.assertEqual(headlines[0].id, "n1")
        self.assertEqual(headlines[0].title, "CDSL Q2 results: Net profit jumps 24%")  # publisher suffix removed
        self.assertEqual(headlines[0].name, "The Economic Times")
        self.assertEqual(headlines[0].data_as_of, "2026-10-31")

    def test_news_fetch_failure_returns_no_headlines(self) -> None:
        with patch.object(svc.urllib.request, "urlopen", side_effect=TimeoutError):
            self.assertEqual(svc._fetch_headlines("CDSL.NS", "CDSL"), [])

    def test_clean_content_enforces_sources_brokers_and_targets(self) -> None:
        headlines = [
            _headline("n1", "Motilal Oswal maintains Buy on CDSL, target Rs 1,600"),
            _headline("n2", "CDSL Q2 profit jumps 24%"),
        ]
        raw = {
            "stance": "bullish",
            "headline": "Strong quarter.",
            "performance": [{"title": "Profit up", "detail": "Up 24%.", "tone": "positive", "source_ids": ["fundamentals", "bogus"]}],
            "news": [
                {"title": "Results", "detail": "Profit up.", "tone": "positive", "source_ids": ["n2"]},
                {"title": "Made up", "detail": "No source.", "tone": "negative", "source_ids": ["n99"]},
            ],
            "analyst_calls": [
                {"broker": "Motilal Oswal", "call": "buy", "target_price": 1600, "source_id": "n1"},
                {"broker": "Motilal Oswal", "call": "buy", "target_price": 2000, "source_id": "n1"},
                {"broker": "Jefferies", "call": "sell", "target_price": None, "source_id": "n1"},
                {"broker": "Kotak", "call": "buy", "target_price": None, "source_id": "n9"},
            ],
            "bull_points": [{"text": t, "source_ids": ["fundamentals"]} for t in "abcd"] + ["unsourced"],
            "bear_points": [],
        }
        content = svc._clean_content(raw, headlines)

        self.assertEqual(content.performance[0].source_ids, ["fundamentals"])
        self.assertEqual([item.title for item in content.news], ["Results"])  # unsourced news dropped
        self.assertEqual(len(content.analyst_calls), 2)  # broker must be named in the cited headline
        self.assertEqual(content.analyst_calls[0].target_price, 1600)
        self.assertIsNone(content.analyst_calls[1].target_price)  # 2000 is not in the headline
        self.assertEqual(len(content.bull_points), 3)

    def test_rating_from_mean(self) -> None:
        self.assertEqual(_rating_from_mean(1.2), "strong buy")
        self.assertEqual(_rating_from_mean(2.1), "buy")
        self.assertEqual(_rating_from_mean(2.8), "hold")
        self.assertIsNone(_rating_from_mean(None))


if __name__ == "__main__":
    unittest.main()
