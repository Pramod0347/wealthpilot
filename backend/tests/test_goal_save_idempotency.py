from __future__ import annotations

import unittest
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.routes.goals import create_goal, update_goal
from app.core.database import Base
from app.models.financial_goal import FinancialGoal
from app.models.marriage_plan import MarriageBudgetItem, MarriagePlan
from app.schemas.financial_goal import FinancialGoalCreate, FinancialGoalUpdate


def _create(link: dict | None = None, **overrides: object) -> FinancialGoalCreate:
    return FinancialGoalCreate(**{
        "name": "Gold",
        "goal_type": "marriage",
        "target_amount": "5000",
        "current_amount": "1000",
        "linked_source_types": ["manual"],
        "client_request_id": "request-1",
        "marriage_link": link,
        **overrides,
    })


NEW_ITEM = {"mode": "new_item", "category": "gold_jewelry"}


class GoalSaveIdempotencyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        # Same settings as the application's SessionLocal.
        self.db = Session(self.engine, autoflush=False)
        self.plan = MarriagePlan(name="Wedding", target_budget=Decimal("10000"))
        self.db.add(self.plan)
        self.db.commit()

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def _item(self, title: str, goal_id: int | None = None) -> MarriageBudgetItem:
        item = MarriageBudgetItem(marriage_plan_id=self.plan.id, title=title, linked_goal_id=goal_id)
        self.db.add(item)
        self.db.commit()
        return item

    def _counts(self) -> tuple[int, int]:
        return self.db.query(FinancialGoal).count(), self.db.query(MarriageBudgetItem).count()

    def test_failed_link_saves_nothing_so_a_retry_creates_one_goal(self) -> None:
        with self.assertRaises(HTTPException):
            create_goal(_create({"mode": "existing_item", "item_id": 999}), self.db)
        self.assertEqual(self._counts(), (0, 0))

        item = self._item("Jewellery")
        saved = create_goal(_create({"mode": "existing_item", "item_id": item.id}), self.db)

        self.assertEqual(self._counts(), (1, 1))
        self.assertEqual(saved.marriage_budget_item_id, item.id)

    def test_repeated_create_updates_the_same_goal_and_item(self) -> None:
        first = create_goal(_create(NEW_ITEM), self.db)
        second = create_goal(_create(NEW_ITEM, name="Bridal gold"), self.db)

        self.assertEqual(first.id, second.id)
        self.assertEqual(second.name, "Bridal gold")
        self.assertEqual(self._counts(), (1, 1))

    def test_new_item_copies_the_goal_amounts(self) -> None:
        saved = create_goal(_create(NEW_ITEM), self.db)

        item = self.db.query(MarriageBudgetItem).one()
        self.assertEqual(item.linked_goal_id, saved.id)
        self.assertEqual(item.category, "gold_jewelry")
        self.assertEqual((item.allocated_amount, item.spent_amount), (Decimal("5000"), Decimal("1000")))

    def test_distinct_requests_create_distinct_goals(self) -> None:
        create_goal(_create(), self.db)
        create_goal(_create(client_request_id="request-2"), self.db)
        create_goal(_create(client_request_id=None), self.db)
        create_goal(_create(client_request_id=None), self.db)
        self.assertEqual(self._counts(), (4, 0))

    def test_failed_link_rolls_back_a_goal_edit(self) -> None:
        goal = create_goal(_create(), self.db)
        with self.assertRaises(HTTPException):
            update_goal(
                goal.id,
                FinancialGoalUpdate(name="Changed", marriage_link={"mode": "existing_item", "item_id": 999}),
                self.db,
            )
        self.db.expire_all()
        self.assertEqual(self.db.get(FinancialGoal, goal.id).name, "Gold")

    def test_repeated_edit_replaces_the_item_once(self) -> None:
        goal = create_goal(_create(), self.db)
        old = self._item("Old", goal.id)
        change = FinancialGoalUpdate(marriage_link={**NEW_ITEM, "replaces_item_id": old.id})

        update_goal(goal.id, change, self.db)
        update_goal(goal.id, change, self.db)

        self.db.expire_all()
        self.assertIsNone(self.db.get(MarriageBudgetItem, old.id).linked_goal_id)
        self.assertEqual(self._counts(), (1, 2))

    def test_switching_and_removing_a_link(self) -> None:
        goal = create_goal(_create(), self.db)
        old, new = self._item("Old", goal.id), self._item("New")

        moved = update_goal(goal.id, FinancialGoalUpdate(
            marriage_link={"mode": "existing_item", "item_id": new.id, "replaces_item_id": old.id}
        ), self.db)
        self.assertEqual(moved.marriage_budget_item_id, new.id)

        removed = update_goal(goal.id, FinancialGoalUpdate(
            marriage_link={"mode": "none", "replaces_item_id": new.id}
        ), self.db)
        self.assertIsNone(removed.marriage_budget_item_id)

    def test_edit_without_link_info_keeps_the_link(self) -> None:
        goal = create_goal(_create(NEW_ITEM), self.db)
        edited = update_goal(goal.id, FinancialGoalUpdate(name="Renamed"), self.db)
        self.assertEqual(edited.marriage_budget_item_id, goal.marriage_budget_item_id)


if __name__ == "__main__":
    unittest.main()
