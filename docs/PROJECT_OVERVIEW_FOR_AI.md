# WealthPilot — Comprehensive Project & Architecture Overview

> **Purpose of this document:**  
> This file is a complete briefing document designed to be provided to an AI model (such as Claude, ChatGPT, or local LLMs via Ollama) to give it full context about the **WealthPilot** project. Use this document as the prompt preamble when brainstorming, designing, or implementing AI/LLM features, RAG pipelines, or autonomous agent capabilities.

---

## 1. What is WealthPilot?

**WealthPilot** is a production-grade, self-hosted, privacy-first **Personal Wealth Operating System & Financial Intelligence Platform**. 

It is tailored for high-net-worth individuals, tech professionals, and modern investors who need unified tracking across multi-asset portfolios, Indian financial instruments, global investments (US equities), banking, credit cards, household contributions, goals, and Indian Income Tax planning.

### Core Philosophy
1. **Self-Hosted & Privacy-First**: All financial records, bank balances, and investment positions remain strictly within the user's private database. Zero third-party tracking or mandatory SaaS lock-in.
2. **Unified Multi-Asset Ledger**: Eliminates fragmentation across Zerodha/Groww (stocks/mutual funds), Indmoney (US stocks), net banking apps, credit card portals, and Excel sheets.
3. **Active Intelligence over Passive Dashboards**: Instead of just showing charts, WealthPilot links transactions to financial goals, tracks real-time valuation and FX rates, compares tax regimes, and alerts on upcoming bills.

---

## 2. Technical Stack & Architecture

```mermaid
flowchart TD
    subgraph Frontend ["Frontend (Single-Page Application)"]
        UI["React 19 + TypeScript"]
        Vite["Vite 7 + Tailwind CSS 4"]
        Charts["Lightweight Charts v5 + Recharts"]
        Query["@tanstack/react-query v5"]
    end

    subgraph Backend ["Backend API (FastAPI)"]
        API["FastAPI (Python 3.11+)"]
        ORM["SQLAlchemy 2.0 + Pydantic v2"]
        Migrations["Alembic Migrations"]
        MarketService["Market Feed Engine (yfinance + MFAPI)"]
    end

    subgraph Database ["Persistence Layer"]
        DB[("PostgreSQL 15+ / SQLite")]
    end

    subgraph External ["External Market Feeds (Zero Auth / Free)"]
        YF["Yahoo Finance (NSE, BSE, NASDAQ, NYSE)"]
        MF["MFAPI.in (Indian AMFI Mutual Fund NAVs)"]
    end

    UI --> API
    API --> ORM --> DB
    MarketService --> YF
    MarketService --> MF
```

### Backend
- **Framework**: FastAPI (asynchronous Python REST API)
- **Database ORM**: SQLAlchemy 2.0 (mapped column style)
- **Database Migrations**: Alembic
- **Primary Database**: PostgreSQL (production/local) or SQLite (test/dev)
- **Data Validation & Serialization**: Pydantic v2 schemas
- **Market Price Feeds**:
  - `yfinance`: Live/EOD prices and historical OHLCV data for Indian equities (`NSE:TICKER`, `BSE:TICKER`) and US equities (`NASDAQ`, `NYSE`).
  - `MFAPI`: Daily closing Net Asset Values (NAVs) for Indian Mutual Funds using official AMFI scheme codes.
- **Security & Privacy**: Client-side privacy masking (`PrivateValue`), local auth tokens, strict schema isolation.

### Frontend
- **Framework**: React 19 + TypeScript + Vite 7
- **Styling**: Tailwind CSS v4 with unified design tokens (inter font, slate/teal/emerald palettes, responsive glassmorphism)
- **Dark Mode**: Native system + toggleable theme context (`useTheme()`)
- **State & Caching**: TanStack Query (`@tanstack/react-query` v5) with query-key invalidation
- **Interactive Charting**:
  - `lightweight-charts` v5 (TradingView's open-source canvas engine for high-performance financial candlestick & area charts with purchase price lines).
  - `recharts` v3 (for portfolio performance timeline and net worth growth curves).
- **Icons**: `lucide-react`

---

## 3. Database Schema & Data Models

WealthPilot organizes financial life into 15 normalized domain models:

| Model | Table Name | Purpose & Key Fields |
| :--- | :--- | :--- |
| **`Holding`** | `holdings` | Stocks, ETFs, Mutual Funds, Gold. Fields: `symbol`, `company_name`, `asset_type`, `country` (IN/US), `currency` (INR/USD), `exchange`, `exchange_symbol`, `quantity`, `avg_buy_price`, `current_price`, `price_source` (yfinance/mfapi/manual), `fx_rate_to_inr`, `sector`. |
| **`InvestmentTransaction`** | `investment_transactions` | Granular buy/sell ledger for each holding: `transaction_type` (BUY/SELL), `transaction_mode` (SIP/One Time), `quantity`, `price_per_unit`, `fees`, `taxes`, `exchange_rate`, `transaction_date`. Automatically recalculates holding quantity & avg buy price. |
| **`BankAccount`** | `bank_accounts` | Savings, salary, and current accounts: `bank_name`, `account_type`, `account_number_mask`, `balance`, `currency`, `interest_rate`, `status`. |
| **`Deposit`** | `deposits` | Fixed Deposits (FD) & Recurring Deposits (RD): `deposit_type`, `principal_amount`, `interest_rate`, `start_date`, `maturity_date`, `maturity_amount`, `compounding_frequency`. |
| **`FixedSavingsAccount`**| `fixed_savings_accounts` | Long-term government/retirement savings: `EPF`, `PPF`, `VPF`, `NPS`, `SSY`. Tracks employer/employee contributions, accumulated corpus, and annual interest. |
| **`CreditCard`** | `credit_cards` | Credit card accounts: `card_name`, `bank_name`, `credit_limit`, `available_limit`, `billing_cycle_day`, `payment_due_day`. |
| **`CreditCardBill`** | `credit_card_bills` | Monthly statements: `bill_date`, `due_date`, `total_amount_due`, `minimum_amount_due`, `is_paid`, `paid_at`, `payment_transaction_id`. |
| **`EMIPayment`** | `emi_payments` | Loan & card EMI installments: `loan_name`, `principal`, `monthly_emi`, `tenure_months`, `remaining_months`, `interest_rate`, `end_date`. |
| **`Transaction`** | `transactions` | Everyday income/expense records: `date`, `amount`, `type` (INCOME/EXPENSE/TRANSFER), `category`, `sub_category`, `source_account_id`, `destination_account_id`, `notes`. |
| **`HomeContribution`** | `home_contributions` | Shared family/household spends: `contributor_name`, `amount`, `category` (Groceries, Utilities, Rent, Maintenance), `date`, `notes`, `financial_goal_id` (auto-links to House goals). |
| **`FinancialGoal`** | `financial_goals` | Life goals (House, Retirement, Car, Emergency Fund): `name`, `target_amount`, `current_amount`, `target_date`, `category`, `priority`, `status` (In Progress, Achieved). |
| **`TaxYear`** | `tax_years` | Indian tax planning: `financial_year` (e.g., 2024-2025), `regime` (OLD/NEW), `gross_income`, `deductions_80c`, `deductions_80d`, `deductions_nps`, `hra_exemption`, `home_loan_interest`, `calculated_tax`. |
| **`PortfolioSnapshot`** | `portfolio_snapshots` | Daily end-of-day wealth snapshots: `snapshot_date`, `net_worth`, `total_investments`, `total_cash`, `total_liabilities`. Powers the historical net worth growth curve. |
| **`ScheduledPayment`** | `scheduled_payments` | Recurring bills & SIP calendar: `title`, `amount`, `frequency`, `due_day`, `category`, `auto_debit`. |
| **`CashflowEntry`** | `cashflow_entries` | Monthly cashflow forecasting & budget variance. |

---

## 4. Key Functional Modules & Current Features

### 1. Executive Dashboard & Net Worth Tracker
- **Real-Time Net Worth**: Aggregates `(Investments + Cash + Fixed Deposits + Retirement Corpus) - (Credit Card Dues + Loan EMIs)`.
- **KPI Comparison**: Compares today's net worth vs yesterday's snapshot, month-start, and year-start with delta and percentage change.
- **Asset Allocation Visualizer**: Interactive breakdown between Indian Equities, US Equities, Mutual Funds, Fixed Deposits, Gold, and Cash.
- **Privacy Mode**: Global one-click toggle to obfuscate numbers (`••••`) during screen-sharing or public usage.

### 2. Stocks & Multi-Market Investment Hub (`StocksPage.tsx`)
- **Indian Stocks & ETFs**: Real-time tracking of NSE/BSE equities with auto-ticker matching (`RELIANCE.NS`, `TCS.NS`, `GOLDBEES.NS`).
- **US Equities**: Direct tracking of NASDAQ/NYSE assets (`AAPL`, `NVDA`, `QQQ`) with automated FX conversion (USD to INR rate tracking).
- **Mutual Funds**: Native tracking of AMFI Scheme codes (`122639` PPFAS, `120754` ICICI) with automatic daily NAV sync from MFAPI.
- **Embedded Interactive Canvas Charting**:
  - Zero-login, self-hosted canvas charting powered by `lightweight-charts` v5.
  - Candlestick and Area/Line views with multiple timeframes: `1W · 1M · 3M · 6M · 1Y · 3Y · 5Y · ALL`.
  - **Purchase Price Highlight Line**: Dashed horizontal amber line across the chart at the user's exact **Average Buy Price** with an axis label and toolbar badge.
  - Direct full-screen technical modal view on row click.
- **One-Click Fundamental Deep Dive**: Direct quick-launch links to **Tickertape** (valuation scorecards & peer ratios), **TradingView**, and **Google Finance**.
- **Portfolio Weight & Gainers/Losers**: Highlights top drivers and top drags in the portfolio.

### 3. Banking, Deposits & Fixed Savings
- Centralized tracking of bank balances and interest earnings.
- FD maturity dates, compounding frequencies, and premature withdrawal alerts.
- Dedicated EPF / PPF / NPS passbook tracker for long-term retirement compounding.

### 4. Credit Cards & Liabilities Management
- Statement cycle calendar, unbilled spends, and total due monitoring.
- Timely reminders before due dates to avoid interest and late fees.
- EMI amortization schedules tracking active tenures and remaining principal.

### 5. Transactions & Home Contributions Hub
- Unified transaction ledger with categorization (Food, Shopping, Housing, Transit, Investment).
- **Home Contributions Tracker**: Specifically built for managing shared family expenses (parents' medical bills, home renovation, utility bills). Automatically syncs with financial goals categorized under `house`.

### 6. Goal Planning & Wealth Bucketing
- Goal progress tracking against inflation-adjusted target amounts.
- Categorization of goals (House, Retirement, Emergency, Travel).
- Automated milestone computation and projected completion dates.

### 7. Indian Tax Center (`TaxCenterPage.tsx`)
- **Old vs. New Tax Regime Simulator**: Direct head-to-head tax liability calculation based on updated Finance Act tax slabs.
- **Deductions Tracker**: Tracks Section 80C (₹1.5L ceiling), Section 80D (Health Insurance for self & parents), Section 80CCD(1B) (NPS additional ₹50k), Section 24(b) (Home loan interest up to ₹2L), Standard Deduction, and HRA exemptions.
- **Capital Gains Estimator**: Distinguishes Short-Term Capital Gains (STCG) from Long-Term Capital Gains (LTCG) for equities and mutual funds.

---

## 5. Motivation for Adding AI / LLM / Ollama

While WealthPilot is functionally rich, the current workflows require manual data entry and tabular analysis. Adding AI transforms WealthPilot into an **Autonomous Financial Intelligence Copilot**.

### Key Friction Points AI Will Solve:
1. **Manual Ingestion Friction**: Users receive monthly PDFs and emails (Credit card e-statements, Zerodha contract notes, CAS mutual fund statements, bank statements). Parsing these automatically with a local/cloud LLM eliminates manual logging.
2. **Analysis Paralysis**: Instead of browsing 10 different pages, the user should be able to ask natural language questions:
   - *"How much did I spend on dining out last month across all credit cards?"*
   - *"If I sell 50 shares of TCS today, what will be my capital gains tax liability under the new budget rules?"*
   - *"Am I on track to buy my home by December 2027 based on my last 6 months' savings rate?"*
3. **Smart Expense Categorization**: Auto-tagging obscure transaction descriptions (e.g. `UPI/5243124/SWIGGY_BLR` → Food & Dining).
4. **Proactive Advisory & Portfolio Doctor**: Autonomous weekly/monthly audits flagging high concentration risk, un-invested cash drag, overlapping mutual funds, or upcoming credit card bill deadlines.

---

## 6. Target AI Architecture & Integration Points

When discussing with Claude / ChatGPT / Ollama, here are the architectural avenues open for discussion:

```mermaid
flowchart LR
    subgraph Data Sources
        P1[Bank & Credit Card PDFs]
        P2[Zerodha / CAMS CAS PDFs]
        P3[SMS & Email Receipts]
        P4[WealthPilot DB Tables]
    end

    subgraph LLM Processing Layer
        LocalLLM["Local LLMs via Ollama\n(Llama 3.3, Mistral, Qwen 2.5, DeepSeek R1)"]
        CloudLLM["Cloud LLMs\n(Claude 3.5 Sonnet, GPT-4o, Gemini 2.0 Flash)"]
    end

    subgraph Capabilities
        C1["Document Parser & Trade Ingestion"]
        C2["Natural Language DB Agent / SQL Copilot"]
        C3["Portfolio Doctor & Rebalancing Insights"]
        C4["Indian Tax Strategy Advisor"]
        C5["Transaction Auto-Categorizer"]
    end

    P1 & P2 & P3 --> LocalLLM & CloudLLM --> C1
    P4 --> LocalLLM & CloudLLM --> C2 & C3 & C4 & C5
```

### Questions to Explore with the AI Assistant:
1. **Local vs Cloud Setup**:
   - How can we run local models via **Ollama** (e.g., `llama3.2:3b`, `mistral`, `qwen2.5-coder`, or `deepseek-r1`) so financial data never leaves the machine?
   - How to create a hybrid fallback where complex document OCR uses multimodal cloud APIs (Claude/OpenAI/Gemini), while everyday queries run locally?
2. **Tool-Calling Agent vs RAG**:
   - How to structure a FastAPI route (`/api/ai/chat`) where the LLM has Function Calling / Tool Calling access to existing endpoints (`list_holdings`, `get_net_worth`, `query_transactions`, `get_tax_summary`) rather than doing naive vector search?
3. **Document Ingestion Engine**:
   - Best Python libraries (`pdfplumber`, `pypdf`, `tesseract`, or LLM vision) to extract structured JSON from Indian bank statements (HDFC, ICICI, SBI, Axis) and broker trade confirmations.
4. **Prompt Engineering & System Prompt**:
   - Crafting the persona of a savvy Indian Chartered Accountant (CA) + SEBI RIA-style wealth analyst who understands LTCG/STCG, 80C, Nifty 50, US stock taxation (Schedule FA, TCS on LRS), and goal-based asset allocation.
5. **UI / UX Experience in React**:
   - How to embed an interactive Copilot Drawer (`⌘+K` or floating action bubble) with suggested prompts, streaming responses, and action buttons that can pre-fill transactions or edit positions directly.

---

## 7. Quick Codebase Directory Map

```text
wealthpilot/
├── backend/
│   ├── app/
│   │   ├── api/routes/          # FastAPI endpoints (holdings, transactions, tax, goals, etc.)
│   │   │   ├── holdings.py      # Stock/MF management + price-history endpoint
│   │   │   ├── transactions.py  # Income, expense & transfer ledger
│   │   │   ├── tax.py           # Indian Old vs New tax calculation
│   │   │   ├── portfolio.py     # Net worth snapshots & performance
│   │   │   └── home_contributions.py # Household spend sync
│   │   ├── models/              # SQLAlchemy 2.0 database models
│   │   ├── schemas/             # Pydantic v2 request/response schemas
│   │   ├── services/            # Business logic (market feeds, calculations, tax rules)
│   │   └── main.py              # FastAPI app initialization & CORS
│   └── alembic/versions/        # Database schema migrations
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── StocksPage.tsx   # Equity & MF portfolio with lightweight-charts
│   │   │   ├── Dashboard.tsx    # Executive summary, allocation & net worth
│   │   │   ├── TaxCenterPage.tsx# Indian Income Tax optimization
│   │   │   ├── GoalsPage.tsx    # Financial goals & home contributions
│   │   │   ├── CashflowPage.tsx # Income vs Expense flow
│   │   │   ├── ui/
│   │   │   │   ├── TradingViewChart.tsx # Lightweight-charts v5 canvas wrapper
│   │   │   │   └── StockChartModal.tsx  # Fullscreen stock chart dialog
│   │   │   └── Header.tsx / Sidebar.tsx # Navigation & theme controls
│   │   ├── context/             # ThemeContext (dark/light) & PrivacyContext
│   │   └── lib/api.ts           # Fetch client and TypeScript types
│
└── docs/
    ├── AI_RECOMMENDATIONS.md    # Initial architectural ideas for AI in WealthPilot
    └── TAX_CENTER_ARCHITECTURE.md # Deep dive into Indian tax logic
```

---

*This document is ready to be shared with Claude, ChatGPT, or any LLM as the complete context for planning AI integrations in WealthPilot.*

