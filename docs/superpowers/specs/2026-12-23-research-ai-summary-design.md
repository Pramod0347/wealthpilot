# Research page: data fixes and AI summary

Status: **approved 2026-12-23**, along with a request to tidy the Discover page (below).
Covers steps 1 and 2 of the audit on 2026-12-23. The daily brief, ask box, compare and IPO
changes are later, separate pieces of work.

## Why

Opening a stock should answer "how is this company doing, and what should I know?" straight
away, from numbers that can be trusted. Today the AI report is the last of six tabs behind a
button, and several figures around it are blank, out of date or misleading.

**Success:** open any NSE stock and, without another click, read a short sourced summary. Every
figure is either correct, dated, or clearly marked "Not available".

**It has failed if** the AI states a number that isn't in the data, old results are described as
recent, or missing data looks like good news.

## What you'll see

Six tabs become three. AI Summary opens first.

```
Tata Consultancy Services  TCS                     ₹ price  ▲ %
[ AI Summary ]  [ Numbers ]  [ Chart ]

 NEUTRAL   One-line verdict in plain English
 Two or three sentences on the overall picture.
 Made today, 10:12 AM · 15 headlines · results to Sep 2026   [Refresh]

 SINCE YOUR LAST REPORT (18 Dec)
  • View changed: Bullish → Neutral
  • Average analyst target: ₹A → ₹B
  • New results: Sep 2026 quarter

 STRENGTHS                    RISKS
 • ...            [source]    • ...            [source]

 WATCH NEXT
 • ...                                         [source]

 Analyst consensus  |  Brokerage calls  |  In the news  |  Older reports
```

| New tab | What it holds |
|---|---|
| **AI Summary** | The above, plus today's consensus, brokerage calls, news and report history |
| **Numbers** | Key stats, results, valuation, financial health, risk, peers, about the company. Valuation, health and risk each start with a one-line AI explanation |
| **Chart** | Price chart, averages, RSI, MACD, support and resistance, with a one-line AI explanation |

- The first time you open a stock each day, the summary is made automatically. Later visits that
  day reuse it. If an older report exists, it shows straight away, labelled with its date, until
  the new one is ready.
- Numbers and Chart never wait for the AI. If it fails, they work as normal without the AI lines.

## Part 1: data fixes

| Problem | Fix |
|---|---|
| MACD always "Neutral", averages blank, valuation P/E "N/A" | Make the page use the field names and formats the backend already sends. Add a test that fails if the two drift apart again |
| Trend, RSI and risk colours never match | Compare against the labels actually sent ("Bullish", "Overbought", "Elevated Risk") |
| Valuation scenarios are always about −20% / 0% / +25% | Replace with the analysts' low, average and high targets, naming how many analysts. Fewer than 3 analysts: "Not enough analyst coverage" |
| `pe_historical_median` is just P/E × 0.95 | Delete it. It isn't a real median (and isn't shown today) |
| Missing beta shows "1.00x" | Show "Not available" |
| Missing debt or liquidity counts as low or moderate risk | Show "Not available" and leave it out of the rating. "Low Risk" needs every relevant measure present. If price history is missing, the rating is "Not enough data" |
| Debt and liquidity ratios on banks and ETFs | Show "Not used for banks / ETFs" |
| HDFC Bank's 2025 quarter treated as recent | Date every result. A quarter that ended over 150 days ago, or a financial year over 16 months ago, is marked "Old data" on the page |
| Peer P/E blank | Fetch P/E, P/B and price for up to 4 peers, in parallel, cached for 6 hours. Loaded separately so the page doesn't wait |
| "Audited NSE filings" labels | Say "Yahoo Finance" |
| Times labelled IST are UTC | Convert to real IST in one shared helper |

150 days allows for a quarter's results normally arriving 45 to 60 days after the next quarter ends.

## Part 2: AI summary

**What the AI receives.** Only public data: the current inputs (price position, results, analyst
consensus, headlines), plus valuation, risk and technical figures already calculated by the app.
Old or missing items are named in a `data_gaps` list. Old quarters, and growth figures that can't
be dated to a recent quarter, are left out instead of being passed as recent.

**What it returns.** The current report fields plus:
- `summary`: 2–3 sentences
- `watch_next`: up to 3 points, each with a source
- `section_notes`: one line each for valuation, health, risk and chart
- strengths and risks gain sources; today they have none

**Checks before anything is shown**
- Points without a valid source are dropped, as now for news.
- **New number check:** each number in the AI's text must match the supplied data, allowing for
  rounding. A point with an unmatched number is dropped. If the verdict or summary fails, the
  report is rejected and the last saved one stays.
- `data_gaps` are shown by the app itself, not left for the AI to mention.

**"Since your last report"** is worked out in Python, not by the AI: view, average target, newest
quarter, risk rating, and headlines not seen before. It compares with the latest report from an
earlier day. With none, the section is hidden.

**Which stocks.** Any NSE symbol where Yahoo returns a price and identifies a stock or ETF, not
just the built-in list. Others get "We couldn't find this symbol".

**Quota**
- One AI call per stock per day (IST), plus manual refreshes.
- Two requests at once for the same stock share one call.
- A failure is not retried automatically. The page shows the last saved report, the reason and a
  Try again button.

## Privacy

Only public tickers and market data go to Gemini. No holdings, amounts, watchlist notes, theses or
target prices. A test checks the exact set of fields sent. Automatic summaries do mean Google sees
each public ticker you open, where today it sees only those you press the button for.

## Discover page (added with approval)

- **Wrong market direction.** Yahoo sometimes has no closing price for a day. The app skipped the gap
  and compared with an older day, so it said the market fell on a day it rose. It now fills the gap
  from 15-minute data. If it can't, it shows no change instead of a wrong one.
- Market Pulse, mostly empty and repeating the index figures, is merged into one "Today's market" card.
- Index tiles show full names. Index levels lose the ₹ sign.
- Watchlist prices are fetched, not left blank.
- News shows six headlines with "Show more", without near-duplicates, live pages and price predictions.

## Approaches considered

1. **Automatic on first open each day (picked).** AI-first, and cost follows what you actually read.
   The first view takes a little longer.
2. **Keep the button.** Cheapest, but the page isn't AI-first.
3. **Prepare the whole watchlist overnight.** Instant, but spends quota on stocks you may not open
   and needs a scheduler.

For the mismatched fields, the page changes rather than the backend, because the AI and existing
tests already use the backend's names.

## Building notes

- Backend: `research_service.py` (fixes), `ai_research_service.py` (inputs, checks, changes),
  `schemas/research.py`, and a new peers endpoint.
- Frontend: move the stock view out of the 2,800-line `ResearchPage.tsx` into
  `components/research/` as `AssetSummaryTab`, `AssetNumbersTab` and `AssetChartTab`.
- No database change: reports are stored as JSON. Reports in today's
  format must still open: the history list accepts both versions, new fields are optional, and
  strengths and risks may be plain text (old) or sourced points (new).
- No new packages.

**Tests:** page/backend field match, missing and old data, bank and ETF risk, IST times, analyst
scenarios, number check (including rounding and Indian formats such as 1,00,000 and crore),
changes since last report, one call per day, simultaneous requests, private fields never sent.
Then check TCS, HDFC Bank, Tata Motors PV and GOLDBEES against live data in the browser.

## Limits

- News is still headlines only. Reading full articles needs a source that allows it.
- Yahoo can be late or incomplete for Indian companies. This design shows that honestly; it does
  not fix it. A better data source would be a separate decision.
- The number check catches invented figures, not a poor interpretation of correct ones.
- This is research help, not advice to buy or sell.

## My calls to check

1. The summary runs automatically once a day per stock.
2. Six tabs become three.
3. The old P/E scenarios go, replaced by analyst targets.
4. Cut-offs for old data: 150 days for quarters, 16 months for years.
