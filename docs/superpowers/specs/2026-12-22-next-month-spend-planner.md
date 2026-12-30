# Next Month Spend Planner: plan

Status: **answers in** (see "Your decisions" at the end). One point to confirm: the lumpsum slider.
Nothing is built yet.

## What it is, in one line

A page where you plan **next month's money before it starts**: how much you expect to
spend in each category, what big payments or income are coming, and whether you'll end
the month with money left over.

## Where it lives

A new **Planner** tab on the **Cashflow** page, next to the existing views, so your
actual spends and your plan are in one place. It plans the coming month: today that's
**January 2027**. You can switch to the month after if you want to plan further ahead.

## What you'll see

```
┌──────────────────────────────────────────────────────────────────────┐
│  Plan for January 2027                                  [ Reset ]    │
│                                                                      │
│   Expected income   ₹ ███████     Planned spends   ₹ ██████          │
│   Big items         ₹ ██████      Left at month end  ₹ █████  ✅      │
│   ███████████████████████████░░░░░░  82% of income planned           │
├──────────────────────────────────────────────────────────────────────┤
│  1. Regular spends (from your categories)                            │
│                                                                      │
│  [✓] House Rent     avg ₹ ████   plan [ ████ ]   same as usual       │
│  [✓] Food           avg ₹ ████   plan [ ████ ]   ▲ ₹500 more         │
│  [✓] Grocery        avg ₹ ████   plan [ ████ ]   same as usual       │
│  [ ] Whey Protein   avg ₹ ████   (off: not counted)                  │
│  ...                                                                 │
│  [ + Add a category for this month ]                                 │
├──────────────────────────────────────────────────────────────────────┤
│  2. Big one-off items this month                                     │
│                                                                      │
│  ↓ 05 Jan  Bike insurance      outflow   ₹ [ 12,000 ]                │
│            ₹0 ━━━━━━━●━━━━━━━━━━━━━━━━━━━━━━━━━━━ ₹1,00,000          │
│  ↑ 15 Jan  Freelance payment   income    ₹ [ 25,000 ]                │
│            ₹0 ━━━━━━━━━━━━●━━━━━━━━━━━━━━━━━━━━━━ ₹1,00,000          │
│                                                                      │
│  💡 3 card bills and EMIs are due in January.  [ Show them ]          │
│  [ + Add big item ]                                                  │
├──────────────────────────────────────────────────────────────────────┤
│  3. Suggestions                                                      │
│   • Social Life is ₹2,000 above your usual. Okay for January?        │
│   • You have ₹ █████ left after everything. Move ₹ ████ to savings?  │
└──────────────────────────────────────────────────────────────────────┘
```

### 1. Regular spends: your categories, filled in for you

- Every expense category you already use in Cashflow appears here (House Rent, Food,
  Grocery, Bike, Going Home, Home, Utilities, Subscription, Social Life, Personal Exp,
  Other, Whey Protein).
- **All of them are switched on by default**, and each starts with **your average**
  already filled in as the plan amount.
- You can change any amount. The line then shows how far it is from your usual
  ("▲ ₹500 more", "▼ ₹1,000 less").
- Untick a category to leave it out of this month's plan.
- You can add a category just for this month (for example "Wedding shopping").

### 2. Big one-off items: what's coming

- A short list of **large payments or income that don't happen every month**: insurance
  renewal, a trip, a gadget, a bonus, a freelance payment.
- Each item has a date, a name, an amount, and whether it's **income (↑) or outflow (↓)**.
- **Lumpsum slider:** each big item has a slider to set its amount, with a box next to
  it to type an exact figure. Both stay in step. The slider runs from ₹0 to ₹1,00,000
  in ₹500 steps; typing a bigger amount stretches the slider to fit.
  The summary at the top updates as you drag, so you can see what a bigger or smaller
  lumpsum does to "Left at month end".
- **Bills and EMIs (ask first):** the app knows your credit card bills and loan EMIs due
  next month. It doesn't add them by itself; it shows a prompt, "3 card bills and EMIs
  are due in January. Show them?". If you enable them, each one appears as a big item
  you can keep, edit or remove. Your answer is remembered for that month.

### 3. The summary at the top

| Number | Where it comes from |
|---|---|
| Expected income | your **salary only** (6-month average, since it's fixed), plus big incoming items. Freelance isn't included at the start; add it as a big item when you expect it. You can change the salary figure |
| Planned spends | the sum of all switched-on category plans |
| Big items | big outflows minus big incoming items |
| **Left at month end** | income minus planned spends minus big outflows |

- **Green** when money is left over, **amber** when less than 10% of income is left,
  **red** when the plan spends more than you earn.

### 4. Suggestions

Plain rules, no AI and nothing sent anywhere:
- categories planned well above your average
- categories that usually go over your average
- if money is left over, how much you could move to savings or a goal
- if the plan is over budget, which categories are largest

## How "average" is worked out

- From your **Cashflow entries for the last 6 complete months before today**: planning
  in December 2026, that's June to November 2026. The month still in progress is left
  out because it's partial, and the same window is used whichever month you plan.
- A month where you spent nothing in a category **counts as ₹0**. So something you paid
  only once (Whey Protein) shows a small average instead of looking like a monthly cost.
  The app's existing Analytics page averages only over the months where the category
  appears, which is why the numbers may differ slightly.

## Saving: what "not in the database" means

- **Nothing goes into your WealthPilot database.** No migration, no backend tables.
- The plan is worked out in your browser from data the app already has (your Cashflow
  history, cards and EMIs).
- Your edits are kept **in this browser, separately for each month** (local storage).
  Plan January today, come back a week later, and it's exactly as you left it.
  February gets its own fresh plan, and January's stays untouched.
- Only this laptop and browser see it. **Reset** clears that month's plan back to the
  averages.

## What it will NOT do

- It doesn't record real spends (that stays in Cashflow).
- It doesn't move money, create goals, or change anything in your accounts.
- It doesn't sync the plan to your phone or another browser.
- It doesn't track the plan against actual spends during the month. That could come
  later, once there's somewhere to keep the plan.

## How it gets built (for reference)

1. **Data:** read your Cashflow history and the upcoming card bills and EMIs from
   existing endpoints, and compute the averages in the browser.
2. **Planner tab:** summary, category list, big items, suggestions, matching the look of
   the existing Cashflow page.
3. **Remember edits** in the browser per month, with Reset.
4. **Check:** test the average and "left at month end" maths with sample data, then try
   it in Chrome with your real history.

No backend changes and no database changes.

## Your decisions

1. **Keep edits:** yes, stored in this browser, separately for each month.
2. **Average:** the last 6 complete months, counting months with no spend as ₹0.
3. **Card bills and EMIs:** suggested, but only after you choose to show them.
4. **Income:** salary only at the start. Freelance is added as a big item when expected.
5. **Lumpsum slider:** big items get an amount slider plus a box for exact amounts.
   *(To confirm: this is my reading of "slider option for lumpsum".)*
