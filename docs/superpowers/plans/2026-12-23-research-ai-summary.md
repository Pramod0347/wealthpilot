# Research AI Summary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trustworthy Research figures, a sourced AI summary as the first thing on every stock, and a tidier Discover page.

**Architecture:** Small pure helpers (quote change, IST, number check, report changes) sit beside the two existing services and hold the rules that need tests. The page is changed to match the backend's field names. The stock view and Discover move out of `ResearchPage.tsx` into `components/research/`.

**Tech Stack:** FastAPI, SQLAlchemy, yfinance, Gemini; React 19, TanStack Query, Tailwind. No new packages, no migration.

**Spec:** `docs/superpowers/specs/2026-12-23-research-ai-summary-design.md`

## Global Constraints

- Only public tickers and market data go to Gemini. `_build_evidence` is the only exit point and takes no database session.
- Quarter ended over **150 days** ago, or year ended over **16 months** ago: "Old data".
- Fewer than **3** analysts: "Not enough analyst coverage".
- One AI call per stock per IST day plus manual refreshes; no automatic retry after a failure.
- Reports saved in today's format must still open.
- Tests: `backend/.venv/bin/python3.14 -m unittest`, `npm test`, `npm run build`. Nothing is committed unless the user asks.

## Review Focus

1. The day *before* the latest session is missing from Yahoo's daily data: change is taken from intraday data or left blank, never from an older day (Task 1).
2. The *latest* day is missing for one index but not others: filled from intraday, not shown as yesterday's move (Task 1).
3. A real market holiday must not be mistaken for missing data (Task 1).
4. A number is right but written differently: "₹2.6 lakh crore", "1,00,000", "24 per cent" (Task 4).
5. The AI fails for a stock with no earlier report: Numbers and Chart still work, and reopening it doesn't call the AI again (Tasks 5, 6).

---

### Task 1: Correct market direction

Cause: Yahoo had no 22 Dec daily close for several indices. The code skipped the gap and compared 23 Dec with 21 Dec, so NIFTY showed −0.14% on a day it rose about 0.31%.

**Files:** Create `backend/app/services/quote_change.py`, `backend/tests/test_quote_change.py`. Modify `research_service.py`, `market_service.py`.

**Produces:** `has_gap(daily: dict[date, float], latest_session: date | None = None) -> bool`; `last_change(daily, intraday: dict[date, float] | None, latest_session=None) -> LastChange(price, previous, change, change_pct, market_date)`; `closes_by_day(frame) -> dict[date, float]`.

- [ ] Tests: missing previous day filled from intraday (25459.90 vs 25446.15, positive); missing latest day filled; holiday (intraday has no such day) uses the earlier close; intraday unavailable gives price with `change is None`; Friday to Monday is not a gap.
- [ ] Implement, then use for `^`, `.NS` and `.BO` symbols in both services. Intraday (15m, 5d) is fetched once, only for symbols with a gap.

### Task 2: Data fixes

**Files:** Create `backend/app/core/ist.py`, `backend/tests/test_research_data_quality.py`. Modify `research_service.py`, `schemas/research.py`, `routes/research.py`.

**Produces:**
- `ist.format_ist(dt) -> str`, `ist.ist_day(dt) -> date` (naive datetimes are UTC).
- `FinancialStatementRow.period_end: str | None`, `.is_old: bool`; `CompanyFundamentals.results_to`, `.growth_as_of`, `.ratios_not_used_for: "banks" | "etfs" | None`; `peers` removed.
- `CompanyOverview.symbol_found: bool`.
- `get_analyst_consensus(symbol) -> AnalystConsensus | None`.
- `CompanyValuationScenarios.scenarios` = low / average / high analyst targets, `analysts_count`, `scenarios_note`; `pe_historical_median` and `target_pe` removed.
- Risk labels `"Not available"`, `"Not used"`; rating `"Not enough data"`; indicator statuses `NOT_AVAILABLE`, `NOT_USED`.
- `get_company_peers(symbol) -> list[PeerComparisonItem]` and `GET /research/asset/{symbol}/peers`, parallel, cached 6 hours.
- `list_watchlists` fills prices with one batched, cached quote request.

- [ ] Tests for each rule above, including HDFC Bank's Jun 2025 quarter marked old, missing debt never "Low", "Low Risk" needing every measure, 2 analysts vs 3.
- [ ] Implement. Replace `ZOMATO.NS` with `ETERNAL.NS`; unknown symbols return `symbol_found=False`.

### Task 3: Page and backend can't drift apart

**Files:** Create `backend/tests/test_frontend_contract.py`. Modify `frontend/src/lib/api.ts`.

- [ ] Test: for each research type in `api.ts`, every field name exists on the matching Pydantic model, and number/string kinds agree. Run it first: it must fail on `macd_line`, `trailing_pe` and the averages.
- [ ] Correct the types.

### Task 4: AI checks

**Files:** Create `backend/app/services/research_checks.py`, `backend/tests/test_research_checks.py`.

**Produces:** `NumberChecker(evidence).ok(text: str) -> bool`; `changes_since(previous: dict, current: dict) -> list[str]`.

- [ ] Number tests: rounding (12.34 → 12.3 and 12), 1,00,000, crore and lakh crore, `%` only matches percentages, dates and "200-day" allowed, Q2 FY27 allowed for a Sep 2026 quarter, headline figures allowed, invented figures rejected, a day in a date isn't evidence for a percentage.
- [ ] Changes tests: view, target, new quarter, risk, new headlines; fields missing from old reports are skipped.

### Task 5: AI summary

**Files:** Modify `ai_research_service.py`, `schemas/research.py`, `routes/research.py`. Create `backend/tests/test_ai_research_summary.py`.

**Produces:** `PROMPT_VERSION = "research-summary-v2"`. Content adds `summary`, `watch_next`, `section_notes`; `bull_points`/`bear_points` are `list[str | AIResearchClaim]`. Report adds `data_gaps`, `changes`, `headline_count`, `results_to`.

- [ ] Tests: exact evidence keys; old quarters left out and named in `data_gaps`; undatable growth left out; unsourced or mismatched points dropped; bad summary rejected with nothing saved; same-day reuse and next-IST-day regeneration; two threads make one call; v1 report opens; unknown symbol gives the friendly message.
- [ ] Implement.

### Task 6: Stock view

**Files:** Create `components/research/{AssetSummaryTab,AssetNumbersTab,AssetChartTab}.tsx`, `lib/researchLabels.ts`, `frontend/tests/researchLabels.test.ts`. Modify `ResearchPage.tsx`, `queries/hooks.ts`, `queries/queryKeys.ts`.

- [ ] Label tests: "Bullish (Golden Alignment)" positive, "Overbought" warning, "Elevated Risk" negative, "Not enough data" neutral.
- [ ] Three tabs, summary first. Automatic request once per stock, `retry: false`, not repeated on remount; older report shown meanwhile. Peers load on their own.

### Task 7: Discover page

**Files:** Create `components/research/DiscoverHome.tsx`. Modify `ResearchPage.tsx`, `market_news_service.py`.

```
[ NIFTY 50 ][ SENSEX ][ BANK NIFTY ][ NIFTY IT ][ GOLD ][ NASDAQ ]   full names, no ₹ on index levels
[ Today's market: why it moved, 2-4 reasons with sources          ]   replaces the empty Pulse card
[ Your watchlist, with prices ][ Movers: gainers/losers/active    ]
[ News: 6 headlines, "Show more"                                  ]
```

- [ ] News test: near-duplicate stories collapse, and "live" pages and price predictions are left out.
- [ ] Build it. An unknown direction reads "What moved the market today", never rose or fell.

### Task 8: Verify

- [ ] Full backend tests, frontend tests and build.
- [ ] Live data check: TCS, HDFC Bank, TMPV, GOLDBEES, and index direction against the 15-minute data.
- [ ] Preview both screens in headless Chrome, wide and narrow, light and dark. Remove preview files.
