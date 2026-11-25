# WealthPilot AI: A Practical Architecture Guide

This guide explains how to grow the existing Research Workspace into a broader WealthPilot AI feature while keeping the design understandable and suitable for a personal learning project.

## Short answer: keep one backend for now

Do **not** create a separate AI backend yet. Keep FastAPI as the one application backend and organize its AI code into clear modules. Your frontend, authentication, PostgreSQL database, market data services, and portfolio calculations already live there. A second deployed backend would add another service to secure, deploy, monitor, and debug before there is a real scaling need.

“One backend” does not mean “one giant file.” Keep responsibilities separated inside the existing application:

```text
React UI
   │ authenticated HTTP requests
   ▼
FastAPI routes ── validate request and auth
   │
   ├── Research services ── public stock/ETF data and calculations
   ├── Portfolio services ── private holdings and deterministic projections
   ├── AI orchestration ── choose context, call model, validate response
   └── PostgreSQL ── reports, source snapshots, and personal notes
                         │
                         └── Gemini API (server-to-server only)
```

The existing `backend/app/services/research_service.py` already handles stock research inputs and calculations. The existing `/api/research` routes are authenticated, and the AI Research tab already exists in `ResearchPage.tsx` as a placeholder. Add a focused AI service alongside these pieces; do not move the existing market or portfolio features into a new app.

Consider a separately deployed AI service later only if it needs independent scaling, a different runtime, background GPU workloads, or a release schedule that no longer fits the main backend.

## Two AI jobs, with different data permissions

WealthPilot AI will have two related jobs. Keep them distinct in code and in the data each can access.

### 1. Public asset research

Question: “What does the available evidence say about this stock or ETF?”

1. FastAPI gets public market data for the selected symbol.
2. Python validates the data and calculates ratios, technical indicators, and risk measures.
3. The AI receives a compact, explicitly selected public research payload.
4. It explains the evidence in a typed report: summary, bull/bear factors, risks, what to monitor, and what would weaken the thesis.
5. The backend validates and saves the report with its data date and sources.

This can be built first because it does not need personal portfolio records.

### 2. Private portfolio decision support

Question: “Given my actual portfolio and goals, what should I review?”

1. FastAPI authenticates the owner and calls existing portfolio/analytics services.
2. Python calculates exposure, concentration, cash flows, goal progress, and scenario results.
3. A portfolio context builder selects only the facts needed for the question. For example, a concentration review might need position weights and sectors, not bank account numbers or transaction descriptions.
4. The AI explains trade-offs and possible actions to investigate, linking each point to the calculation or source that supports it.
5. The result is saved as private analysis and shown with the assumptions and date used.

Unlike public stock research, portfolio analysis necessarily uses private data. Sending that context to a cloud model means those selected facts leave WealthPilot and go to the model provider. Minimize and remove direct identifiers, keep the two data paths separate, and decide explicitly whether that trade-off is acceptable. If you do not want private portfolio context sent to a cloud provider, use local inference for that feature or limit the cloud model to anonymized calculated summaries.

The AI should be a **decision-support explainer**, not a trading system. It should not claim certainty or place trades. Keep actions such as buying/selling behind a human decision and a separate explicit confirmation flow.

## Keep calculations outside the LLM

Use Python for arithmetic and rules that must be repeatable:

- Portfolio values, allocations, performance, and concentration.
- Financial ratios, technical indicators, scenario calculations, and goal projections.
- Units, currencies, missing-value checks, date/freshness checks, and access control.

Use Gemini for language tasks:

- Summarize a validated set of facts.
- Explain what a calculation means and its limitations.
- Compare supplied bull and bear arguments.
- Identify questions, risks, and events to monitor from supplied sources.

Ask for structured JSON that matches a Pydantic schema, then validate it on the backend. Structured output makes the response easier to parse; it does **not** prove that the response is true. Check any numeric claims against the input facts and attach source IDs to factual statements. Google's Gen AI SDK supports Pydantic schemas for structured output. [Google structured outputs](https://ai.google.dev/gemini-api/docs/structured-output)

## Where should each responsibility go?

| Responsibility | Suggested place | Why |
| --- | --- | --- |
| Authentication and API validation | Existing FastAPI routes/dependencies | Reuse the current session boundary. |
| Market and company data | Existing research services, extended as needed | Keeps provider-specific collection out of prompts and UI. |
| Financial arithmetic | Existing/new deterministic Python services | Results are testable and repeatable. |
| Public vs. private context selection | Separate context builder functions | Makes data boundaries visible and reviewable. |
| Gemini SDK call | Small `gemini_client.py` module | One provider boundary for timeouts, errors, and model config. |
| Prompt assembly/report validation | `ai_research_service.py` or similar | Keeps orchestration out of route handlers. |
| Saved AI reports | SQLAlchemy model plus Alembic migration | Supports history, provenance, and later review. |
| Display and actions | Existing Research Workspace React component | No separate AI application is needed. |

Example future structure, adapted to the repo’s current conventions:

```text
backend/app/
  api/routes/research.py
  services/research_service.py       # public asset research and calculations
  services/portfolio_service.py      # existing portfolio calculations
  services/ai_research_service.py    # context → prompt → validation → persistence
  services/gemini_client.py          # Google Gen AI SDK boundary
  schemas/ai_research.py             # report and request schemas
  models/research.py                 # saved research reports and notes
```

The API route should be thin: authenticate, validate the symbol/request, call the service, and return a typed response. It should not contain the prompt or query every financial table itself.

## RAG: useful later for documents, unnecessary for current numbers

RAG means **retrieval-augmented generation**. The app searches a collection of documents for relevant passages, then gives those passages to the model as evidence.

Use RAG when WealthPilot needs to answer questions from a growing library of unstructured material, such as company filings, earnings-call transcripts, policy documents, or personal notes. A typical pipeline is:

```text
Document → extract text + metadata → split into passages → index
Question → retrieve relevant passages → send passages + question to model
        → answer with citations back to the original passages
```

Do **not** start with RAG for structured numbers already in PostgreSQL or returned by existing services. Query those directly and calculate with Python. Embedding numbers into a vector index can make exact financial questions less reliable and adds moving parts.

For a free learning version, PostgreSQL plus the open-source `pgvector` extension can store vectors, but creating embeddings still needs an embedding model. A local embedding model can avoid per-request API charges at the cost of CPU/RAM and setup. Start RAG only after you have a real document source and a requirement to search it. Keep the original URL, publisher, publication date, retrieval date, and passage/page reference so the UI can cite sources.

## MCP: an integration protocol, not a required AI backend

MCP (Model Context Protocol) lets an AI client discover and call tools, read resources, or use prompt templates exposed by a server. It is useful when you want WealthPilot data/actions to be available to multiple compatible AI clients or an external agent.

For the current React app, ordinary authenticated FastAPI endpoints are simpler. The app already knows which endpoint to call, so MCP would add protocol and authorization work without improving the core flow. If later you want an IDE assistant or desktop AI client to ask “show my portfolio allocation,” you could add a small MCP adapter that calls the same internal services. Do not give an MCP tool broad database access; expose narrow, read-only tools first, enforce authentication, and require confirmation for any future write/action tool. MCP defines tools as model-invoked actions and resources as data the application chooses to provide. [MCP Python SDK concepts](https://py.sdk.modelcontextprotocol.io/get-started/first-steps/)

## Cost and privacy for a personal learning project

- The configured Gemini model is `gemini-3.8-flash`. As of November 8, 2026, Google lists free input/output tokens for this model on the API free tier, with limited quotas. Free-tier data may be used to improve Google products. Account eligibility and quotas can change; check the API project's active limits before relying on them. [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing), [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)
- The same pricing page currently lists paid rates of $0.75 per million input tokens and $3.75 per million output tokens through December 31, 2026, then $1.50 and $7.50 respectively starting January 1, 2027. This is current provider pricing, not a guarantee of what your account will receive. Do not enable billing unless you choose to.
- Gemini Search grounding is a separate feature and the pricing page says it is not available on the free tier for Gemini 3.8 Flash. Avoid turning it on accidentally. Start with public evidence from your chosen data providers and cite those sources.
- Keep `GEMINI_API_KEY` on the backend only. Do not put it in a `VITE_` variable, frontend bundle, database report, or logs.
- Add report caching, a refresh button, request ceilings, concise prompts, and graceful handling for quota errors. Never silently switch to a paid model or paid search feature.
- For the first public-stock research release, keep private holdings and account information out of the Gemini payload entirely. For a later portfolio assistant, document exactly which derived portfolio fields are sent and make the boundary explicit in the UI/settings.

## A sensible learning and implementation sequence

1. **Understand current data:** trace one asset from the React selection, through `/api/research`, to `research_service.py`; note which values are calculated and which come from yfinance.
2. **Build a no-AI report schema:** create a typed Python object from current data and validate missing values, units, and timestamps.
3. **Add one Gemini call:** pass only public asset evidence, request a small structured report, and validate the result. Keep the SDK behind `gemini_client.py`.
4. **Save and display reports:** add report persistence/history and implement the existing AI Research tab.
5. **Add source documents/RAG only if needed:** first collect dated, attributable filings/news; then index and retrieve passages. Do not add a vector database before having documents and a retrieval use case.
6. **Add portfolio analysis separately:** calculate portfolio metrics in Python, create a private context builder, and decide on cloud vs. local model privacy before sending anything personal.
7. **Consider MCP only for interoperability:** expose a few narrow read-only tools if you want compatible external AI clients to use WealthPilot. The web app itself can keep using REST.

For each phase, test the data boundary and failure cases before adding more capability: missing data, stale data, invalid model JSON, model timeout, quota exhaustion, and attempts to include private fields in a public research request.

## Recommendation

Start with one modular FastAPI backend and public stock/ETF research. Add portfolio-level AI as a second capability inside the same backend, with a separate private context builder and explicit cloud-data decision. Use direct database/services for numeric facts, not RAG. Defer MCP until you want WealthPilot to integrate with other AI clients. This gives you a real AI learning path without paying for extra infrastructure or obscuring the current application architecture.
