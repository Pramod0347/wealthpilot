# Marriage Funding Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the marriage plan's saved amount into a manual father's contribution and a live "my contribution" read from chosen accounts.

**Architecture:** A new `marriage_funding_sources` table holds the plan's chosen sources; their counted values are computed when the plan is read, using the goal service's existing account valuation. `saved_amount` stops being stored and becomes father + mine in the API response.

**Tech Stack:** FastAPI, SQLAlchemy 2, Alembic, Postgres 18 (tests on SQLite), React 19 + TanStack Query, TypeScript.

**Spec:** `docs/superpowers/specs/2026-12-17-marriage-funding-sources-design.md`

## Global Constraints

- Backend Python: `backend/.venv/bin/python3.14`; tests run with `-m unittest`, from `backend/`.
- Do not commit: the user commits. Leave changes in the working tree.
- Source types exactly: `bank_account`, `fixed_savings`, `holding`. Modes exactly: `full`, `fixed`.
- Money is `Decimal`, `Numeric(18, 2)`.
- The existing saved amount must survive: migration copies `saved_amount` into `father_contribution`.

## Review Focus

- A chosen account is later deleted: the plan must still load; that source shows `missing=true` and counts 0. (Task 1 test)
- A fixed amount larger than the live balance: counts only the live balance. (Task 1 test)
- The same source chosen twice in one save: rejected with 422, not a database error. (Task 2 test)
- A plan update that leaves out `funding_sources` (e.g. renaming the plan) keeps the sources. (Task 2 test)
- A US holding: counted in INR, the same value the Stocks page shows. (Task 1 test)

---

### Task 1: Funding data model, migration and valuation

**Files:**
- Modify: `backend/app/models/marriage_plan.py`, `backend/app/models/__init__.py`, `backend/alembic/env.py`
- Create: `backend/alembic/versions/0040_marriage_funding_sources.py`
- Modify: `backend/app/services/marriage_plan_service.py`, `backend/app/schemas/marriage_plan.py`
- Test: `backend/tests/test_marriage_funding.py`

**Interfaces:**
- Produces: model `MarriageFundingSource(id, marriage_plan_id, source_type, source_id, mode, fixed_amount)`, relationship `MarriagePlan.funding_sources` (selectin, delete-orphan); column `MarriagePlan.father_contribution`; `saved_amount` column removed.
- Produces: schema `MarriageFundingSourceRead(id, source_type, source_id, mode, fixed_amount, label, live_value, counted_amount, missing: bool, shared_with_goals: list[str])`; `MarriagePlanRead` gains `father_contribution`, `my_contribution`, `funding_sources`; keeps `saved_amount` (= father + mine).
- Produces: `serialize_marriage_plan(plan, db)` now requires `db` (for valuation).

- [ ] **Step 1: Write failing tests** in `test_marriage_funding.py` (SQLite in-memory, `Session(engine, autoflush=False)`):
  - `test_my_contribution_sums_full_and_fixed_sources`: bank ₹2,00,000 full + EPF ₹4,80,000 full + holding worth ₹2,30,000 fixed ₹1,50,000; father ₹10,00,000 → my 8,30,000; saved 18,30,000; remaining = target − saved.
  - `test_fixed_amount_is_capped_at_live_value`: bank ₹50,000, fixed 80,000 → counted 50,000.
  - `test_deleted_source_counts_zero_and_is_flagged`: delete the bank row → `missing` true, counted 0, plan still serializes.
  - `test_us_holding_counted_in_inr`: patch `get_latest_usd_to_inr_rate` → 90; holding 2 × $10 → live_value 1,800.
  - `test_source_shared_with_active_goal_is_reported`: active goal with `linked_source_types=["bank_accounts"]`, `linked_source_map={"bank_accounts":[id]}` → `shared_with_goals == [goal name]`; a cancelled goal is not reported.
- [ ] **Step 2: Run** `.venv/bin/python3.14 -m unittest tests.test_marriage_funding` → fails (import errors).
- [ ] **Step 3: Implement** model, schema and valuation in `marriage_plan_service.py`. Reuse `_sum_selected_bank_accounts`, `_sum_selected_fixed_savings`, `_sum_selected_holdings` from `financial_goals_service` for single ids; labels: bank `"{bank_name} · {account_name or account_type}"`, fixed savings `account_name`, holding `"{symbol} · {company_name}"`. Missing = source row not found. Goal linkage map: `bank_account→bank_accounts`, `fixed_savings→fixed_savings`, `holding→holdings`; goals with status `active`/`paused`.
- [ ] **Step 4: Migration 0040** (down_revision `0039_goal_client_request_id`): add `father_contribution Numeric(18,2) NOT NULL server_default 0`; `UPDATE marriage_plans SET father_contribution = saved_amount`; drop `saved_amount`; create `marriage_funding_sources` (FK plan cascade, check constraints on type/mode, `fixed_amount Numeric(18,2)` nullable, unique `(marriage_plan_id, source_type, source_id)`). Downgrade: re-add `saved_amount` = father_contribution, drop the table and column.
- [ ] **Step 5: Run** the new tests plus `tests.test_marriage_and_policies` (update its plans from `saved_amount=` to `father_contribution=`) → PASS.

### Task 2: Save sources through the plan API

**Files:**
- Modify: `backend/app/api/routes/marriage_plan.py`, `backend/app/schemas/marriage_plan.py`
- Test: `backend/tests/test_marriage_funding.py`

**Interfaces:**
- Consumes: Task 1 model and serializer.
- Produces: `MarriageFundingSourceInput(source_type, source_id, mode="full", fixed_amount: Decimal | None = Field(None, ge=0))`; validator: `fixed` requires `fixed_amount`. `MarriagePlanCreate/Update` gain `father_contribution` and `funding_sources: list[MarriageFundingSourceInput] | None` (None = unchanged; `[]` = clear). `saved_amount` removed from inputs.

- [ ] **Step 1: Write failing tests:** `test_update_replaces_sources`, `test_update_without_sources_keeps_them`, `test_duplicate_source_rejected_with_422`, `test_unknown_source_rejected_with_404` (source id not in its table).
- [ ] **Step 2: Run** → fail.
- [ ] **Step 3: Implement** `_replace_funding_sources(db, plan, inputs)` in the route module: validate each source exists, reject duplicates (422), delete-orphan replace; one commit with the plan fields.
- [ ] **Step 4: Run** full suite `.venv/bin/python3.14 -m unittest discover -s tests` → all PASS. Run `alembic upgrade head` then `downgrade -1` then `upgrade head` against a throwaway Postgres container → succeeds; on the throwaway DB, a plan with a saved_amount ends with the same father_contribution.

### Task 3: Marriage Plan page

**Files:**
- Modify: `frontend/src/lib/api.ts`, `frontend/src/components/MarriagePlanPage.tsx`
- Create: `frontend/src/components/marriage/FundingSourcesPicker.tsx`

**Interfaces:**
- Consumes: Task 1/2 API shapes (mirror them as TS types `MarriageFundingSource`, `MarriageFundingSourceInput`; `MarriagePlanPayload` replaces `saved_amount` with `father_contribution` and `funding_sources`).
- Produces: `FundingSourcesPicker({ value, onChange })` listing bank accounts, PF & savings, stocks & funds (open holdings) via existing `useBankAccountsQuery`, `useFixedSavingsAccountsQuery`, `useHoldingsQuery`; each row: checkbox, live value, Full balance / Fixed amount toggle with amount input.

- [ ] **Step 1:** Plan form: replace "Saved So Far" with "Father's contribution" plus the picker (both create and edit forms).
- [ ] **Step 2:** Summary: Saved shows father + mine; add a Funding card listing Father, Me and each source with counted amount, "part: ₹x of ₹y" for capped/fixed, "no longer exists" for missing, and an amber note "Also counted in goal: …" when shared.
- [ ] **Step 3:** Mount `useLiveHoldingPrices()` on the page so stock-backed sources stay live.
- [ ] **Step 4: Verify** `npx tsc -b --noEmit` passes; in headless Chrome against a scratch backend: create plan with father 10L + one bank source, reload, values match API; switch a source to fixed amount above balance → shows capped value.
