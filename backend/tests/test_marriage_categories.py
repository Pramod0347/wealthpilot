"""Wedding budget categories: built-in ones, the user's own, and hidden ones."""

import unittest
from decimal import Decimal

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.routes.goals import _apply_marriage_link
from app.api.routes.marriage_plan import (
    create_marriage_budget_item,
    update_marriage_budget_item,
    update_marriage_plan,
)
from app.core.database import Base
from app.models.financial_goal import FinancialGoal
from app.models.marriage_plan import MarriagePlan
from app.schemas.financial_goal import GoalMarriageLink
from app.schemas.marriage_plan import MarriageBudgetItemCreate, MarriageBudgetItemUpdate, MarriagePlanUpdate

MEHENDI = {"key": "custom_a1", "label": " Mehendi ", "group": "event"}


class MarriageCategoryTests(unittest.TestCase):
    def setUp(self) -> None:
        engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(engine)
        self.db = sessionmaker(bind=engine)()
        self.addCleanup(self.db.close)
        self.db.add(MarriagePlan(name="Wedding", target_budget=Decimal("3600000"), status="planning"))
        self.db.commit()

    def _update(self, **fields):
        return update_marriage_plan(MarriagePlanUpdate(**fields), self.db)

    def _add(self, category: str):
        return create_marriage_budget_item(
            MarriageBudgetItemCreate(category=category, title="Item", allocated_amount=Decimal("100")), self.db
        )

    def test_new_built_in_categories_are_accepted(self) -> None:
        for category in ("guest_travel", "car", "furniture", "decor", "travel_stay"):
            self.assertEqual(self._add(category).category, category)

    def test_unknown_category_is_refused_everywhere(self) -> None:
        item = self._add("decor")
        goal = FinancialGoal(name="G", goal_type="marriage", target_amount=Decimal("1"), current_amount=Decimal("0"))
        self.db.add(goal)
        self.db.commit()
        for action in (
            lambda: self._add("custom_nope"),
            lambda: update_marriage_budget_item(item.id, MarriageBudgetItemUpdate(category="nope"), self.db),
            lambda: _apply_marriage_link(self.db, goal, GoalMarriageLink(mode="new_item", category="nope")),
        ):
            with self.assertRaises(HTTPException) as raised:
                action()
            self.assertEqual(raised.exception.status_code, 422)

    def test_own_category_holds_items_and_cannot_be_removed_while_used(self) -> None:
        plan = self._update(custom_categories=[MEHENDI])
        self.assertEqual(plan.custom_categories[0].label, "Mehendi")
        self._add("custom_a1")
        with self.assertRaises(HTTPException) as raised:
            self._update(custom_categories=[])
        self.assertEqual(raised.exception.status_code, 422)
        renamed = self._update(custom_categories=[{**MEHENDI, "label": "Haldi"}])
        self.assertEqual(renamed.custom_categories[0].label, "Haldi")

    def test_other_plan_edits_keep_own_and_hidden_categories(self) -> None:
        self._update(custom_categories=[MEHENDI], hidden_categories=["car"])
        plan = self._update(name="New name", custom_categories=None)
        self.assertEqual(len(plan.custom_categories), 1)
        self.assertEqual(plan.hidden_categories, ["car"])

    def test_blank_repeated_or_built_in_keys_are_refused(self) -> None:
        for bad in (
            [{**MEHENDI, "label": "  "}],
            [MEHENDI, {**MEHENDI, "key": "custom_b2", "label": "mehendi"}],
            [MEHENDI, {**MEHENDI, "label": "Haldi"}],
            [{**MEHENDI, "key": "decor"}],
        ):
            with self.assertRaises(ValidationError):
                MarriagePlanUpdate(custom_categories=bad)
