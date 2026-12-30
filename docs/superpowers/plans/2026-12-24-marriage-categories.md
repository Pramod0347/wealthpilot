# Marriage Budget by Category Implementation Plan

**Goal:** Show every wedding category, planned or not, with items inside and the user's own categories.

**Spec:** docs/superpowers/specs/2026-12-24-marriage-categories-design.md

## Constraints
- Old category keys stay valid; `travel_stay` is labelled "Guest stay". New keys: `guest_travel`, `car`, `furniture`. Own keys: `custom_<id>`.
- Existing amounts, payments and goal links are unchanged by the migration.

## Tasks
- [x] 1. Backend: `custom_categories` and `hidden_categories` JSON on `marriage_plans`; migration 0041 drops the category check and moves Car/Furniture; item and goal routes reject unknown categories; removing an own category in use is refused. Tests: `tests/test_marriage_categories.py`.
- [x] 2. Frontend logic: `src/lib/marriageBudget.ts` (`BUILT_IN_CATEGORIES`, `allCategories`, `groupBudget`). Tests: `tests/marriageBudget.test.ts`.
- [x] 3. Page: rebuilt from `src/components/marriage/` (`PlanSummary`, `CategoryBoard`, `CategoryPanel`, `PlanForm`, `marriageUi`); Goals page uses the same category list.
- [x] 4. Verify: migration up and down in a rolled-back transaction, all tests, build, screenshots light/dark and wide/narrow.

## Review focus
- Own category with a blank or repeated name: refused with a clear message.
- A hidden category that later gets an item: shows again.
- Saving Edit Plan: does not wipe own or hidden categories.
- An item whose category is unknown: still visible, under Other.
