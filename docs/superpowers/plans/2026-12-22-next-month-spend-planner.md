# Next Month Spend Planner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** A Planner tab on the Cashflow page that plans next month's spends, big one-off items and month-end balance, saved per month in the browser only.

**Architecture:** Pure planning maths in `frontend/src/lib/spendPlanner.ts` (no React, type-only imports), tested with Node's built-in test runner. A React view `frontend/src/components/cashflow/SpendPlanner.tsx` reads existing queries (cashflow entries, card bills, goals) and keeps the plan in `localStorage` under one key per month. No backend or database changes.

**Tech Stack:** React 19, TanStack Query, TypeScript, Tailwind; `node --test` (Node 26 strips types natively).

**Spec:** `docs/superpowers/specs/2026-12-22-next-month-spend-planner.md`

## Global Constraints

- No backend, API or database changes. No new npm dependencies.
- Plan month = the month after today. Averages = the 6 complete months before it, missing months count as ₹0.
- Income starts from the Salary category average only; freelance is not included.
- Card bills and EMIs appear only after the user clicks "Show them"; the choice is remembered per month.
- Lumpsum slider: ₹0 to ₹1,00,000, step ₹500; a typed bigger amount stretches the slider's max.
- Storage key: `wealthpilot.spendPlan.v1.<YYYY-MM>`. Reset clears only that month.
- Do not commit (the user asks for commits).

## Review Focus

- Corrupt or old-shape saved data in localStorage: the page must fall back to defaults, not crash. (Task 1 test)
- A category first seen after the plan was saved: appears switched on with its average. (Task 1 test)
- December → January rollover for the plan month and the 6-month window. (Task 1 test)
- A card bill already paid, or partly paid: only the unpaid remainder is suggested; fully paid ones are not. (Task 1 test)
- Typing a non-number or a negative amount: treated as ₹0, never NaN in the summary. (Task 1 test)

---

### Task 1: Planning maths

**Files:** Create `frontend/src/lib/spendPlanner.ts`, `frontend/tests/spendPlanner.test.ts`; Modify `frontend/package.json` (script `"test": "node --test tests/"`).

**Produces:** `planMonthFor(today: Date): string`; `averageWindow(planMonth: string, count = 6): string[]`; `categoryAverages(entries, window): { category: string; average: number }[]`; `salaryAverage(entries, window): number`; `suggestedBigItems(bills, goals, planMonth): BigItem[]`; `buildPlan(saved: unknown, defaults): SpendPlan`; `summarize(plan): PlanSummary`; `planSuggestions(plan, averages): string[]`; `storageKey(month)`; `toAmount(value: unknown): number`.

- [ ] Write the tests (rollover, zero-month averages, salary only, bill remainder, EMI, corrupt storage, new category, summary tone, NaN-safe amounts) → run `npm test` → FAIL.
- [ ] Implement → `npm test` PASS.

### Task 2: Planner view and Cashflow tab

**Files:** Create `frontend/src/components/cashflow/SpendPlanner.tsx`; Modify `frontend/src/components/CashflowPage.tsx` (add the `planner` tab).

- [ ] Summary bar, regular spends list (toggle, amount, difference from average, add category), big items (date, name, income/outflow, amount box + slider), bills/EMIs prompt, suggestions, Reset.
- [ ] `npx tsc -b --noEmit` passes; in Chrome against a scratch backend: defaults match the averages, editing persists after reload, Reset restores, slider and box stay in step, the summary updates.
