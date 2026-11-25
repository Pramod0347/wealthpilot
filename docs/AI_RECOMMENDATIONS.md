# WealthPilot AI Integration & Architecture Roadmap

A comprehensive guide and technical specification for integrating Artificial Intelligence into **WealthPilot**, tailored specifically for personal wealth management, Indian equity markets, portfolio analytics, and tax optimization.

---

## 1. Executive Summary & Vision

WealthPilot already provides robust tracking for net worth, bank accounts, credit cards, investments, financial goals, and Indian tax calculations. However, personal finance applications typically suffer from two friction points:
1. **Data Ingestion Friction**: Users dislike manual data entry for transactions, trade contract notes, and bank/credit card statements.
2. **Analysis Paralysis**: Dashboards show plenty of charts and numbers, but fail to answer the user's primary underlying questions:
   - *"Am I on track to meet my goals?"*
   - *"Where am I leaking money?"*
   - *"Which credit card or payment method should I use right now?"*
   - *"How can I legally minimize my tax liability this financial year?"*

By integrating AI, WealthPilot shifts from a **passive ledger** to an **active, intelligent Wealth Co-Pilot**.

---

## 2. Core AI Feature Pillars

```mermaid
flowchart TD
    subgraph Data Layer
        DB[(PostgreSQL / SQLite)]
        Market[Live Market Feeds]
        Docs[PDFs / Statements / Images]
    end

    subgraph AI Core Engine
        Ingest[1. Smart Document Parser]
        Copilot[2. WealthPilot Copilot Agent]
        Health[3. Autonomous Portfolio Doctor]
        TaxAI[4. Indian Tax Optimizer]
        Cashflow[5. Categorization & Leakage Hunter]
    end

    subgraph User Experience
        Dash[Executive Morning Briefing]
        Chat[Chat Drawer / ⌘+K Assistant]
        Alerts[Proactive Telegram / WhatsApp / In-App Alerts]
    end

    Docs --> Ingest
    Ingest --> DB
    DB --> Copilot
    DB --> Health
    DB --> TaxAI
    DB --> Cashflow
    Market --> Health
    Copilot --> Chat
    Health --> Dash
    TaxAI --> Dash
    Cashflow --> Alerts
```

---

### Pillar 1: Smart Ingestion & Document Intelligence *(Immediate User Win)*
*Eliminates 90% of manual data entry.*

* **CAS / CAMS / KFintech Statement Parser**:
  * Users drag-and-drop their monthly Consolidated Account Statement (CAS) PDF.
  * AI parses mutual fund schemes, folio numbers, units, purchase NAVs, and ISINs, automatically synchronizing portfolio holdings.
* **Credit Card & Bank E-Statement Extractor**:
  * Ingests monthly credit card PDF statements (HDFC, ICICI, SBI, Axis, Amex).
  * Automatically extracts total dues, minimum dues, billing cycle dates, and individual itemized transactions.
* **Brokerage Contract Note Ingestion**:
  * Ingests trade confirmation PDFs from Zerodha, Groww, AngelOne, or Upstox.
  * Extracts exact trade prices, brokerage, STT, exchange charges, and updates stock holdings with correct cost basis.

---

### Pillar 2: WealthPilot Copilot *(Conversational Financial Assistant)*
*A floating slide-over assistant or global command palette (`⌘ + K`) connected directly to WealthPilot's database via Tool/Function Calling.*

* **Real-Time Data Inquiries**:
  * *"How much liquid cash do I have across all my savings and sweep accounts?"*
  * *"Which credit card bill is due next, and what is the total amount?"*
  * *"How much did I spend on food delivery and dining out over the last 60 days?"*
* **Contextual Decision Support**:
  * *"I need to make a ₹60,000 electronics purchase. Which card has the best billing cycle buffer right now to maximize my interest-free days?"*
  * *"I just received a ₹1.5 Lakh bonus. Based on my active goals, where should I allocate it first?"*
* **Scenario Simulations**:
  * *"If I increase my monthly mutual fund SIP by ₹15,000, how many months earlier will I hit my ₹20L Car downpayment goal?"*

---

### Pillar 3: Autonomous Portfolio Doctor & Daily Executive Briefing
*Transforms raw tables into actionable, narrative synthesis.*

* **Morning / Weekly Executive Digest**:
  * A 3-bullet summary greeting the user on the dashboard:
    > *"Nifty dropped 0.7% yesterday, but your net worth grew +0.3% fueled by your 24K Indian Gold and defensive banking holdings. Your Car goal is pacing 2 months ahead of target."*
* **Concentration & Risk Warnings**:
  * Identifies single-stock or sectoral over-concentration (e.g. *"Warning: HDFC Bank accounts for 34% of your domestic equity. Consider diversifying to mitigate single-stock risk."*).
* **Cash Drag & Yield Optimization**:
  * Detects excessive cash sitting in 3%–3.5% regular savings accounts and calculates the exact missed interest compared to auto-sweep FDs or liquid funds.

---

### Pillar 4: Indian Tax Optimizer AI *(Flagship Differentiator)*
*Tied directly to WealthPilot's existing Tax Center.*

* **Old vs New Tax Regime Simulation**:
  * Computes accurate tax liability under both Section 115BAC (New) and the Old Regime based on actual home loan interest, 80C, 80D, and NPS investments, providing a clear dollar-for-dollar recommendation.
* **Tax-Loss & Tax-Gain Harvesting Advisor (Prior to March 31st)**:
  * Analyzes unrealized equity gains against the annual **₹1.25 Lakh LTCG tax exemption**.
  * Recommends specific tax-loss harvesting sales to offset short-term capital gains before the financial year closes.
* **Deduction Gap Analysis**:
  * Detects underutilized tax-saving opportunities (e.g. ₹50,000 NPS Section 80CCD(1B) benefit).

---

### Pillar 5: Smart Categorization & Subscription Leakage Hunter
*Automatic hygiene for transactions and recurring payments.*

* **Intelligent Merchant Mapping**:
  * Automatically maps raw bank strings (`UPI/5291.../SWIGGY` $\rightarrow$ `Food & Dining`, `ACH/HDFCLIFE/...` $\rightarrow$ `Insurance`).
* **Subscription & Phantom Expense Hunter**:
  * Identifies recurring monthly/annual debits (Netflix, AWS, gym, Spotify, insurance premiums) and highlights price increases or duplicate subscriptions.

---

## 3. Recommended Architecture & Tech Stack

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Frontend as React 19 Frontend
    participant FastApi as FastAPI Backend (/api/ai/...)
    participant Agent as Copilot Orchestrator (Pydantic-AI / LiteLLM)
    participant Tools as Local Database Tools
    participant LLM as LLM Engine (Gemini 2.0 Flash / OpenAI / Ollama)

    User->>Frontend: "Can I afford a ₹50,000 laptop this month?"
    Frontend->>FastApi: POST /api/ai/chat (prompt, conversation_id)
    FastApi->>Agent: Run agent with registered tools
    Agent->>LLM: Prompt + Tool Definitions
    LLM-->>Agent: Call Tool: get_monthly_cashflow_summary()
    Agent->>Tools: Query DB (Cashflow & Bank balances)
    Tools-->>Agent: Liquid Cash: ₹1.8L, Discretionary Buffer: ₹32,000
    Agent->>LLM: Tool Result + Formatting Request
    LLM-->>Agent: Final Response with breakdown
    Agent-->>FastApi: Formatted response & citations
    FastApi-->>Frontend: Server-Sent Events (SSE) Stream
    Frontend-->>User: Renders Markdown & Action Pills
```

### Technology Matrix

| Layer | Recommended Tool | Alternative | Rationale |
| :--- | :--- | :--- | :--- |
| **Primary Cloud LLM** | **Google Gemini 2.0 Flash** | **OpenAI gpt-4o-mini** | Ultra-low latency, generous free tier, 1M+ token context (ideal for multi-page statements), and strict `json_schema` support. |
| **Local / Privacy-First LLM** | **Ollama (`Qwen 2.5 14B` / `Llama 3.3 70B`)** | **DeepSeek-R1 (Local)** | Completely free; financial data never leaves the user's local machine. |
| **Agent / Tool Framework** | **Pydantic-AI** or **LiteLLM** | **LangChain** | Native integration with FastAPI and existing Pydantic models with minimal bloat. |
| **Document OCR & Parsing** | **Gemini Multi-Modal Vision** | **Unstructured.io / pdfplumber** | Direct PDF/Image ingestion without brittle regex or complex external OCR pipelines. |
| **Vector DB (Optional)** | **pgvector** (inside PostgreSQL) | **ChromaDB / SQLite VSS** | Uses the existing PostgreSQL database without adding another infrastructure dependency. |

---

## 4. Privacy, Security & Data Governance

Financial data is extremely sensitive. WealthPilot should adhere to strict privacy standards:

1. **Local-First Function Calling**:
   * The LLM never receives raw database dumps.
   * Only aggregated summaries (e.g., `total_liquid_cash: 250000`) are passed via function call arguments.
2. **PII Masking**:
   * Redact sensitive personal identifiers (PAN numbers, full bank account numbers, customer IDs) before sending any text to external model APIs.
3. **Local LLM Toggle**:
   * Allow users to select "Local Ollama" in application settings for complete offline air-gapped privacy.
4. **Zero-Data-Retention (ZDR)**:
   * When using cloud APIs (OpenAI or Google Vertex), configure zero-data-retention headers so data is never used for model training.

---

## 5. Phased Implementation Roadmap

### Phase 1: Dashboard Insights & Briefing *(1–2 Days)*
* **Deliverable**: Automated 3-bullet AI insight card on the main Dashboard.
* **Scope**:
  - Implement `backend/app/services/insight_service.py` to aggregate net worth changes, goal pacing, and upcoming credit card bills.
  - Call Gemini 2.0 Flash / gpt-4o-mini to generate a clean, executive narrative summary.
  - Render with smooth glassmorphism styling in `Dashboard.tsx`.

### Phase 2: WealthPilot Copilot Drawer *(3–4 Days)*
* **Deliverable**: Floating AI Chat Drawer (`⌘ + K` or floating action button).
* **Scope**:
  - Create FastAPI endpoint `/api/ai/chat` supporting Server-Sent Events (SSE) for streaming.
  - Implement read-only tools: `get_portfolio_summary`, `get_credit_card_dues`, `get_financial_goals`, and `get_bank_balances`.
  - Frontend chat component with quick-prompt suggestions (*"Card Dues"*, *"Goal Status"*, *"Liquid Cash"*).

### Phase 3: Statement & Bill Parsing *(1 Week)*
* **Deliverable**: Drag-and-drop PDF ingestion for bank accounts, credit cards, and CAS.
* **Scope**:
  - FastAPI endpoint `/api/ai/parse-document`.
  - Structured extraction using multimodal LLM (Gemini Vision) returning validated Pydantic schemas.
  - Review & Confirm modal in frontend before saving records to the database.

### Phase 4: Tax Harvesting & Rebalancing Engine *(2 Weeks)*
* **Deliverable**: Intelligent recommendations in `TaxCenterPage.tsx` and `PortfolioPage.tsx`.
* **Scope**:
  - LTCG ₹1.25L exemption harvesting calculation.
  - Automated detection of Old vs New tax regime savings.
  - Sectoral rebalancing recommendations.

---

## 6. Sample Backend Implementation (FastAPI + Pydantic-AI)

```python
# backend/app/services/ai_copilot_service.py
from pydantic_ai import Agent, RunContext
from sqlalchemy.orm import Session
from app.services.dashboard_service import get_dashboard_summary
from app.services.credit_cards_service import get_all_credit_cards
from app.services.financial_goals_service import get_goals_summary

wealth_agent = Agent(
    "google-gla:gemini-2.0-flash",
    system_prompt=(
        "You are WealthPilot AI, an elite private wealth advisor for Indian retail investors. "
        "Provide concise, actionable insights using Indian numbering (Lakhs, Crores) and INR (₹). "
        "Base your answers strictly on the verified data retrieved from tools."
    ),
)

@wealth_agent.tool
def get_user_wealth_overview(ctx: RunContext[Session]) -> dict:
    """Retrieve net worth, total assets, liabilities, and liquid cash."""
    db = ctx.deps
    summary = get_dashboard_summary(db)
    return {
        "net_worth": summary.net_worth,
        "total_assets": summary.total_assets,
        "total_liabilities": summary.total_liabilities,
        "liquid_cash": summary.total_bank_balance,
    }

@wealth_agent.tool
def get_credit_cards_status(ctx: RunContext[Session]) -> list[dict]:
    """Retrieve credit card limits, dues, and upcoming due dates."""
    db = ctx.deps
    cards = get_all_credit_cards(db)
    return [
        {
            "card_name": c.card_name,
            "bank": c.bank_name,
            "current_bill": c.current_bill_amount,
            "due_date": str(c.due_date),
            "status": c.status,
        }
        for c in cards
    ]
```

