# Marriage budget by category

Status: approved 2026-12-24.

**Why:** Gold, car, furniture and honeymoon are entered, but the page only shows categories already in use, so what is still unplanned (decorations, guest stay, food) is invisible.

**Design**
- One list in two groups replaces the item cards. "Wedding event": venue, food, decorations, guest stay, guest travel, photos, outfits, music, rituals, invites and gifts. "Things to buy & after": gold, car, furniture, honeymoon, other.
- Every category shows from the start. Empty ones can be hidden and shown again. A category holding items is never hidden.
- A category holds items (Stage, Flowers), each with amount, paid and status. The category shows the total.
- The user can add, rename and remove their own categories. One that holds items cannot be removed.
- Amounts start blank. The header shows what is left to plan.
- Existing items keep amounts, payments and goal links. "Car" and "Furniture" move out of "Other".

**Page rebuild (asked for on 2026-12-24: "rebuild that page properly in a more UI friendly way")**
- Header: name, date, guests, venue. Missing ones are links that open Edit plan.
- Two cards: "Money ready" (father, you, still to arrange) and "Spending planned" (paid, not paid, left to plan). Each number appears once.
- Categories are icon tiles instead of list rows. Dashed means nothing planned yet.
- Tapping a tile opens one side panel to add, edit, move, link to a goal or remove items. It replaces the item form.

**Approaches**
- Chosen: own and hidden categories as lists on the plan; items keep a category key. Smallest change.
- A separate categories table: more code, no gain with one plan per user.
- Only relabel the dropdown: does not show what is unplanned.

**Not included:** guest stay calculator (rooms x nights), suggested amounts, vendor tracking.
