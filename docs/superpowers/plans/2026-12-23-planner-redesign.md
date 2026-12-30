# Spend planner redesign: implementation plan

**Goal:** quiet per-month predicted spends, plus one month-independent list of upcoming big spends.

**Spec:** `docs/superpowers/specs/2026-12-23-planner-redesign-design.md`

**Files**
- `frontend/src/lib/spendPlanner.ts`: maths, storage shapes, one-time move of old big items.
- `frontend/src/components/cashflow/SpendPlanner.tsx`: page and predicted spends.
- `frontend/src/components/cashflow/UpcomingSpends.tsx`: upcoming list (new).
- `frontend/tests/spendPlanner.test.ts`

**Interfaces**
- `SpendPlan { version: 1; month; salary; categories; extraCategories }`
- `UpcomingSpend { id; name; amount; month: string /* '' = no date */; done: boolean }`
- `Upcoming { version: 1; items; billsDecision }`, stored at `wealthpilot.upcomingSpends.v1`
- `predictedSpends(plan): { name, amount }[]`: ticked and above zero, largest first
- `summarize(plan): { total, left }`
- `buildUpcoming(saved, legacyPlans): Upcoming`
- `sortUpcoming(items): UpcomingSpend[]`, `upcomingTotal(items): number` (not done only)
- `suggestedUpcoming(bills, goals, fromMonth, cardNames): UpcomingSpend[]`

**Review focus**
- Old January big items must move once, and not come back after being removed.
- Corrupt or missing storage must not break the page.
- Undated items sort last.
- Done items leave the total.
- A month with a saved plan stays visible after it starts.

**Tasks** (no commits unless asked)
- [ ] Rewrite the tests for the interfaces above, see them fail.
- [ ] Implement the library, tests pass.
- [ ] Rebuild the two components, run `npm run build`.
- [ ] Check in a browser.
