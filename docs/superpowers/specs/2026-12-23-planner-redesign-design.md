# Spend planner redesign

Approved 2026-12-23. Replaces the layout and totals in `2026-12-22-next-month-spend-planner.md`.

## Intent

The month view shows what next month is predicted to cost, quietly, for reference. Big spends
are tracked separately as "next upcoming" and never counted into any month.

## Design

**Predicted spends (per month)**
- Lists only ticked categories with an amount above zero, at the amounts saved for that month.
- Small grey reference list: no sliders, no above/below-average markers, no suggestions.
- Edit mode: tick/untick, change amounts, add a month-only category.
- Total, salary (editable), and Left = salary − total. Big spends are not part of any of these.

**Next upcoming big money (one list, independent of month)**
- Two sides: big income coming in and big spends going out. No dates.
- Each item: name, amount (slider and box). Totals: coming in, going out, left to spend.
- Received / Paid takes an item off the list (kept, can be undone). Remove deletes it.
- Card bills and EMIs are added as spends only after the user says yes.

**Existing data:** saved month category amounts stay. Big items saved inside a month plan,
income included, move to the upcoming list once.

**Storage:** browser only, as before. No backend changes.

## Approaches considered

1. One upcoming list under its own storage key (picked): matches "not part of any month".
2. Keep big items inside each month and merge them for display: still ties them to a month.

## Non-goals

Database storage, syncing across devices, comparing with actual spends.
