# Marriage plan: funding split (father + my linked sources)

## Intent
The marriage plan's "Saved so far" is one hand-typed number. The user wants it split by who
pays: father's contribution (typed by hand) and the user's own contribution, which is read
live from accounts they choose (bank accounts, PF/EPF and fixed savings, stocks/ETFs/mutual
funds). The plan should always show how much of the wedding is really covered, without
manual updates.

## Goals
- Father's contribution: one manual amount.
- My contribution: sum of chosen sources, live.
- Each source counts its full live balance by default, or a fixed amount, capped at its live value.
- Saved so far = father + mine; progress, remaining, etc. follow from it.
- Warn when a source is also linked to an active financial goal (possible double counting).

## Non-goals
- Contribution history or dated entries for the father.
- Reserving money so other goals can't count it (only a warning).
- Other contributors besides father and the user.

## Anti-goals
- Losing the existing saved amount during the change.
- Showing a source as contributing more than it actually holds.

## Approaches
1. **Separate funding-source list on the plan (chosen).** A new table of the plan's sources
   (type, account id, full/fixed, amount); values computed on read with the goal service's
   existing account valuation. Supports per-source fixed amounts, which goals can't do.
2. Link the plan to a hidden financial goal and reuse the goal's linked sources. Less new
   code, but goals only count whole balances (no partial amounts) and a hidden goal would
   appear in goal lists and totals.
3. Store the user's contribution as a manual number refreshed by a background job. Not live,
   and gives no per-source breakdown.

## Design
- `marriage_plans.father_contribution` (new, default 0). The migration copies the existing
  `saved_amount` into it, then drops `saved_amount`; downgrade reverses (saved_amount = father + 0).
- `marriage_funding_sources`: plan id (cascade), `source_type` (bank_account | fixed_savings |
  holding), `source_id`, `mode` (full | fixed), `fixed_amount`, unique per plan + source.
  No foreign key to the source (it points at three tables): a deleted account shows as
  "no longer exists" and counts 0.
- Valuation: bank balance; fixed-savings current value; holding current value in INR (the
  same as goals use; holdings refresh live). Fixed mode = min(fixed amount, live value).
- API: the plan read adds `father_contribution`, `my_contribution`, `funding_sources` (label,
  type, mode, live value, counted amount, missing flag, linked goal names), and keeps
  `saved_amount` = father + mine so existing screens keep working. Sources are replaced as a
  list on plan create/update (`funding_sources` in the payload); omitted means unchanged.
- UI (Marriage Plan page): the plan form gets "Father's contribution" and a "My funding
  sources" picker (accounts grouped by bank / PF & savings / stocks & funds, each with
  full balance or fixed amount). The summary shows Father, Me and each source with its
  counted amount and a warning where a goal also uses it.

## Left to the builder
Exact layout and styling, matching the page's existing cards and drawers.
