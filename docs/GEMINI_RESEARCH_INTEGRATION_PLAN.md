# Gemini Research Integration Plan

**Status:** Planning only. No application code, environment files, dependencies, or database state were changed for this review.

## 1. Existing architecture assessment

### Already present

- The repository uses React 19, TypeScript, Vite, Tailwind CSS, and TanStack Query in `frontend/`.
- The backend is a synchronous FastAPI application using SQLAlchemy, Pydantic schemas, Alembic, PostgreSQL in deployment, and SQLite for tests.
- Configuration is loaded by `pydantic-settings` in `backend/app/core/config.py`, with `backend/.env` as the configured env file and unknown settings ignored.
- Research Workspace endpoints are registered under `/api/research` and globally require the existing session authentication dependency.
- `backend/app/services/research_service.py` already supplies an Indian stock and ETF catalog, fundamentals, calculated technical indicators, risk metrics, valuation scenarios, market discovery, and a combined asset bundle. Price history and market information use yfinance; price history has an in-memory 15-minute cache. Quotes and fundamentals use separate in-memory caches.
- The individual asset view already has Overview, Fundamentals, Technicals, Valuation, Risk, and AI Research tabs. The AI Research tab is currently a placeholder.
- Watchlists and user-authored investment notes already have SQLAlchemy models, Pydantic schemas, API routes, migrations, and frontend flows. These are not generated AI reports.
- The research homepage currently exposes an explicitly rule-based market pulse and no latest news items; it is not an AI news research feed.

### Needs modification

- Add a server-only Gemini client and typed settings for the configured model and API key.
- Add a research payload validation/serialization boundary, prompt construction, Gemini response validation, report service, and protected endpoints.
- Replace the AI Research placeholder with report generation, report display, freshness/source disclosure, prior report access, and links to the existing personal notes flow.
- Add report persistence and migration, unless implementation approval chooses an initial non-persistent prototype (not recommended given the requested saved report/history behavior).
- Add server-side request limits and safe logging appropriate to an external AI API call.

### Needs further investigation

- Current source coverage is insufficient for the requested announcements, filings, news, publication dates, and reliable source references. The existing research data mainly comes from yfinance and company/market metadata; no filing/news collector is present. A source provider and its terms, coverage, and any cost must be chosen before planning that work as an implementation commitment.
- Existing watchlists and saved notes do not contain an owner/user foreign key. That fits the current single-owner product design, but per-owner report scoping would need a stable owner identity if multi-user behavior is introduced later.
- The existing source labels in some research schemas describe exchange disclosures, while collection uses yfinance. Implementation should verify that each displayed source label accurately describes the actual field source before reusing it as AI report citation metadata.

## 2. Existing Gemini configuration assessment

The backend `.env` contains these Gemini-related variable names:

- `GEMINI_API_KEY` — configured (value intentionally not included here).
- `GEMINI_MODEL` — configured as `gemini-3.8-flash`.

No Gemini settings are declared in `Settings` today, so `pydantic-settings` currently ignores these variables because `extra="ignore"` is set. The backend loads `.env` from `backend/.env` using `BASE_DIR` based on `backend/app/core/config.py`. The frontend has its own `frontend/.env`, but no Gemini variable should be added there.

Google's current Gemini API model documentation lists `gemini-3.8-flash` as a stable model and supports structured outputs. No model change is recommended based on current evidence. Implementation should still validate the selected model against the SDK/API version when the client is added. [Google Gemini API model list](https://ai.google.dev/gemini-api/docs/models), [Gemini 3.8 Flash capabilities](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash).

## 3. Dependency and SDK assessment

- `backend/requirements.txt` includes FastAPI, SQLAlchemy, Alembic, psycopg, `pydantic-settings`, `python-dotenv`, and yfinance.
- Neither `google-genai` (the current Google Gen AI Python SDK package) nor the legacy `google-generativeai` package is declared.
- The active Python environment also does not have the `google` namespace installed, so neither SDK is importable there.
- Proposed dependency, subject to implementation approval: add and pin a compatible `google-genai` version. Do not install it during the planning stage.

## 4. Proposed architecture and request flow

1. The authenticated user selects a catalogued NSE/BSE stock or ETF in the existing Research Workspace.
2. The backend resolves and normalizes the symbol using the existing catalog and research service.
3. The backend fetches the existing public market bundle and OHLCV history. A dedicated assembly layer selects only fields suitable for external research and includes source, units, collection time, reporting period, and quality notes.
4. Deterministic Python code computes or reuses the fundamentals, technical indicators, valuation scenarios, and risk measures. Validation rejects non-finite values, preserves missing values as missing, checks units and freshness, and excludes invalid or stale evidence with an explicit quality note.
5. A strict allowlist builds a compact public-only JSON input. It must never query or join holdings, transactions, bank accounts, balances, tax records, or other personal finance tables.
6. The backend calls Gemini with the configured server-side key and model, instructing it to interpret supplied evidence only. Structured output is parsed into a Pydantic report schema. Unsupported facts, invented figures, invalid citations, and missing required sections are rejected or marked unavailable rather than silently accepted.
7. The backend stores a validated report, model/version metadata, evidence snapshot, source references, and timestamps in PostgreSQL. It returns the report to the frontend.
8. React renders the report in the existing asset AI Research tab and can retrieve previous reports. Personal investment notes remain a separate, user-written feature.

Gemini should explain evidence and trade-offs; Python remains the source of all deterministic financial calculations. Prompt instructions alone are not a sufficient control against invented data: report values must be tied to supplied evidence and validated on the server.

## 5. Backend implementation plan

Use the current layout and conventions rather than create a parallel backend:

- `backend/app/core/config.py`: declare optional `gemini_api_key` and `gemini_model` settings that map to the existing environment names. Fail with a clear service-unavailable configuration error when generation is requested without a key; do not log the key.
- `backend/app/services/research_service.py`: continue to own deterministic market/fundamentals/technicals/valuation/risk calculations and existing cache behavior. Avoid putting model calls in this module.
- New `backend/app/services/gemini_client.py` (or equivalent focused service): construct the Google Gen AI SDK client server-side and issue requests with explicit timeouts and safe exception mapping.
- New `backend/app/services/ai_research_service.py`: assemble the allowlisted payload, validate evidence/freshness, construct the prompt, call the client, validate structured output, apply caching/idempotency rules, and persist reports.
- `backend/app/schemas/research.py` or a focused `ai_research.py` schema module: request, report, section, citation/source, and list response schemas with field bounds and enums.
- `backend/app/models/research.py`: add an AI research report model (possibly a separate evidence/source child table only if query needs justify it). Keep saved notes distinct.
- `backend/app/api/routes/research.py`: add protected generation and history/detail endpoints using existing route conventions.
- `backend/alembic/versions/`: add a migration for report persistence and indexes.
- `backend/requirements.txt`: add the selected SDK only after approval.

Avoid logging prompts, full model responses, private tokens, or API keys. Log request IDs, normalized symbol, latency, model ID, token usage when supplied by the SDK, cache hit/miss, and sanitized failure category. Ensure exception messages returned to the browser do not expose provider internals or credentials.

## 6. Frontend implementation plan

- Extend `frontend/src/components/ResearchPage.tsx` and the existing research API/query helpers in `frontend/src/lib/api.ts` (or their established companion module) rather than creating a standalone AI app.
- In the selected asset's existing AI Research tab, add a “Generate research” action, loading/retry/quota/error states, report sections, generated-at and market-data-as-of timestamps, source links, and clear limitations.
- Add saved-report history for the selected symbol, with retrieval of prior reports and an explicit refresh/new generation action.
- Connect personal notes to the existing saved-notes modal and APIs. Do not send note text to Gemini.
- Keep Gemini credentials and model-provider calls entirely on the backend. Do not add a `VITE_GEMINI_*` variable or direct browser-to-Gemini call.
- Preserve current portfolio holdings, transactions, price editing, watchlists, charts, and other existing asset tabs.

## 7. Database changes

No AI report persistence table exists today. Add a `research_reports` table with at minimum:

- ID, normalized symbol, display/name, asset type, status, created timestamp, and market-data-as-of timestamp.
- Model ID and prompt/schema version for reproducibility.
- Validated structured report JSON and compact evidence snapshot / source references used to produce it.
- Optional request fingerprint/cache key and failure metadata that excludes provider secrets and raw sensitive prompts.

Use a unique or indexed fingerprint to reduce duplicate paid/free-tier calls and index `(symbol, created_at)`. Since WealthPilot is currently a personal, single-owner app behind one session auth, all reports should remain behind the existing auth boundary. If user accounts are added, introduce an owner foreign key and enforce per-owner access before enabling that mode. Saved user notes remain in `saved_research_notes` and should not be merged into AI report records.

## 8. Privacy and security design

- **Public-only boundary:** create an explicit typed allowlist payload from `CompanyResearchBundle`, price history, and later approved public-source records. Do not pass ORM objects, generic database dumps, portfolio context, or free-form personal notes to the model.
- **Authentication:** mount new routes under the already protected research router. Existing `require_auth` is applied globally by `main.py`.
- **Rate limiting:** add per-session throttling and duplicate-request coalescing for report generation; optionally a daily generation ceiling. Return `429` with retry guidance. No dedicated rate-limiter dependency/service currently exists.
- **Request validation:** accept only normalized symbols in the existing Indian stock/ETF catalog for the first release; cap ranges, payload size, prompt size, and source count. Validate provider output against a strict schema and reject extra fields.
- **Credential protection:** load `GEMINI_API_KEY` only on the backend, never expose it through API responses, logs, frontend env, or error text. Existing env key remains untouched.
- **User-specific access:** reports must be reachable only through authenticated API routes. Current app auth is single-owner; future multi-user accounts need explicit owner scoping in the model and every query.
- **Safe logs:** avoid logging input payloads, prompts, generated report text, secret values, or account/portfolio data. Sanitize provider errors and report IDs rather than raw bodies.
- **Existing privacy concern:** `backend/app/main.py` currently writes a dump of holding symbols, asset types, and prices to a hard-coded local scratch path during startup. This is unrelated to Gemini and must not be reused or passed to AI. Review/removing or appropriately protecting this existing export should be a separate approved change before broad privacy assurances are made.
- **Data handling disclosure:** document that public market payloads are sent to Google for generation and verify the applicable Gemini API data-use and retention terms before enabling production calls.

## 9. Free-tier usage and cost controls

- Use only the already configured `gemini-3.8-flash` model unless implementation-time compatibility evidence requires a change; ask before changing it.
- Do not infer Gemini API credits from a consumer Google AI Pro subscription. API quota and billing are separate configuration/eligibility questions and should be checked in the account before rollout.
- Confirm current free-tier availability, rate limits, and model-specific pricing in the Google AI Studio account/docs during implementation; these change over time. Never enable billing or select a paid service without explicit approval.
- Cache by normalized symbol, evidence fingerprint, model ID, and prompt/schema version. Reuse reports within a chosen freshness window, allow explicit refresh, coalesce concurrent requests, and avoid calling the model when evidence has not changed.
- Reuse existing quote/fundamental/history caches; keep prompts compact and pass calculated summaries instead of raw long OHLCV histories.
- Add daily/request ceilings, bounded retries only for transient errors, timeout handling, and graceful provider/quota failure responses. Do not silently fall back to a higher-cost model.
- Record provider-reported token usage when available for cost monitoring, without storing secrets or user financial records.

## 10. Proposed API endpoint specifications

All endpoints below use the existing `/api/research` prefix and authentication dependency.

| Method and path | Purpose | Proposed behavior |
| --- | --- | --- |
| `POST /api/research/asset/{symbol}/ai-reports` | Generate or return a cached report | Validate catalog symbol and optional refresh flag; build public-only evidence server-side; return a typed report. Use `202` only if the implementation is made asynchronous; for an initial synchronous call use `201` on new report and `200` on cache hit. |
| `GET /api/research/asset/{symbol}/ai-reports` | List prior reports for an asset | Return newest first with bounded pagination and summary metadata, not full duplicated evidence payloads. |
| `GET /api/research/ai-reports/{report_id}` | Fetch one saved report | Return only through authenticated access; verify report belongs to the current single-owner scope. |

Generation request should be small and should not accept financial values, portfolio data, prompts, or arbitrary URLs from the browser. It may accept `refresh: boolean` and a supported asset type only if needed. Generation response should include report ID, normalized symbol, model ID, generated time, evidence timestamp, sections, citations with source and publication/collection dates, limitations, and cache status. Expected errors: `401` unauthenticated, `404` unsupported symbol/report, `422` invalid request or invalid model output, `429` rate/quota cap, `502` provider failure, and `503` missing server configuration.

## 11. Suggested folder and file structure

Fit the current repository conventions:

```text
backend/app/
  core/config.py                         # Gemini settings
  api/routes/research.py                 # AI report endpoints alongside research routes
  schemas/research.py                    # or schemas/ai_research.py
  models/research.py                     # persisted AI report model
  services/research_service.py           # deterministic research inputs/calculations
  services/ai_research_service.py        # payload, validation, prompt, persistence
  services/gemini_client.py              # provider SDK boundary
backend/alembic/versions/
  <new_revision>_create_research_reports.py
backend/tests/
  test_ai_research_service.py
  test_ai_research_routes.py
frontend/src/components/ResearchPage.tsx # AI Research tab UI
frontend/src/lib/api.ts                  # API request/response types and calls
```

## 12. Implementation phases and dependencies

1. **Preflight decisions:** verify API account quota/data terms, exact SDK support for configured model and structured outputs, review existing data source accuracy and the startup holdings dump, decide the public news/filings source, define freshness thresholds and cache window.
2. **Backend foundation:** add settings, SDK boundary, typed schemas, public-only payload assembler, deterministic validation, safe errors/logging, and unit coverage with a mocked Gemini client.
3. **Persistence and API:** add report model/migration, deduplication/cache policy, protected generation/history/detail routes, request throttling, and route/service tests.
4. **Frontend integration:** implement generate/history/report display, freshness and citations, loading/error/quota UI, and access to existing personal notes.
5. **Hardening and rollout:** verify privacy boundaries, schema rejection behavior, usage ceilings, API terms/quota behavior, deployment env configuration, and acceptance criteria. Keep the feature disabled or fail closed until the server key/model config are validated.

Phases 1–3 depend on confirming an appropriate public source plan and provider quota constraints. The initial release can use existing market/fundamental/technical evidence and label market outlook/events as unavailable if no reliable news/filings source is selected; it should not fabricate those sections.

## 13. Testing strategy

This is a proposed strategy; no tests were run as part of this planning-only review.

- Unit tests for allowlist payload assembly proving private models and user notes cannot be included.
- Validation tests for missing, stale, non-finite, wrong-unit, or internally inconsistent market evidence.
- Mocked SDK tests for successful structured output, malformed JSON, schema violations, invented numeric values, timeouts, quota errors, and provider failures.
- Persistence tests for migrations, report history ordering, idempotency/cache hits, and refresh behavior.
- API tests for auth enforcement, unsupported symbols, malformed requests, rate limits, safe errors, and report access control.
- Frontend checks for loading, empty, success, stale data, missing sources, quota/error, retry, history, and notes integration states.
- End-to-end privacy test or mock assertion that Gemini client input never contains holdings, transactions, bank, credit-card, tax, or note content.
- A small manually reviewed set of NSE stocks and ETFs to check citations, asset-specific interpretation, and factual grounding. Do not treat model output as financial advice or as a substitute for source verification.

## 14. Acceptance criteria

- Only backend code calls Gemini; browser bundles and API responses contain no Gemini API key.
- The configured model `gemini-3.8-flash` is used unless a compatibility issue is documented and approved.
- Every model input is built from an explicit public-data allowlist, with no personal portfolio or financial account information.
- Python-calculated indicators and ratios remain deterministic and are not generated or recalculated by Gemini.
- Reports use a validated structured schema and clearly distinguish facts, interpretation, missing evidence, and limitations.
- Every factual source claim includes a verifiable source reference and date, or is marked unavailable; no unsupported news/events are invented.
- Report generation, retrieval, and history are authenticated; request limits, deduplication, safe logging, and graceful quota/provider failure behavior are present.
- Reports are saved and retrievable per asset; user notes remain separate and private.
- The AI Research UI lives in the existing individual asset view and preserves existing portfolio, charts, holdings, transactions, and price-editing behavior.
- No paid API/billing change is made without explicit approval; free-tier limits are verified before launch.

## 15. Risks, limitations, and unresolved decisions

- **Model quota/pricing:** account eligibility and free quotas vary; a configured API key does not prove usable free quota. Verify current account limits before rollout.
- **Public-source coverage:** current yfinance-derived research does not provide robust primary filing, announcement, or news citations. Choose a source and verify terms before promising those report sections.
- **Data freshness/accuracy:** third-party market data may be delayed, missing, mislabeled, or inconsistent. Preserve field-level source/freshness and show limitations.
- **Model grounding:** structured output does not guarantee factual accuracy. Server validation, evidence-linked claims, citations, and careful UI language remain necessary.
- **ETF metrics:** equity-company ratios should not be shown as applicable to ETFs. Add asset-type-specific report schemas/section behavior before expanding beyond stocks and basic ETFs.
- **Synchronous latency:** model generation may take longer than existing research endpoints; consider a background job only if measured latency justifies added complexity.
- **Existing startup export:** a startup routine writes holding data to a local scratch file. Review this separately as a privacy issue before claiming personal data never leaves the private boundary.
- **Single-owner data model:** current auth is one owner, not multi-tenant. If multi-user support is later introduced, report ownership and all query scoping must change before launch.
- **Configuration quality:** Gemini key and model variables exist in `.env`, but neither is wired into backend settings. The configured model is currently documented as stable and structured-output-capable; no model change is recommended. The API key's validity was not tested, and no value was exposed.
- **Approval needed before implementation:** approve the source provider for news/filings (and any associated terms/cost), whether the startup holdings export should be removed/protected, report retention policy and cache window, and the proposed report generation limits. No implementation or dependency installation should begin until explicit approval.
