import unittest
from datetime import date
from decimal import Decimal

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.database import Base
from app.models.financial_goal import FinancialGoal
from app.models.home_contribution import HomeContribution
from app.schemas.home_contribution import HomeContributionRead
from app.services.financial_goals_service import (
    serialize_financial_goal,
    _sum_home_contributions_for_goal,
    sync_home_contribution_for_house_goal,
    migrate_past_house_goals_to_home_contributions,
)


class GoalsHomeContributionsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)

    def tearDown(self) -> None:
        Base.metadata.drop_all(self.engine)

    def test_home_contribution_schema_and_serialization(self) -> None:
        with self.Session() as db:
            house_goal = FinancialGoal(
                name="Dream House Construction",
                goal_type="house",
                target_amount=Decimal("5000000"),
                current_amount=Decimal("0"),
                status="active",
                is_active=True,
            )
            db.add(house_goal)
            db.commit()
            db.refresh(house_goal)

            contribution = HomeContribution(
                goal_id=house_goal.id,
                amount=Decimal("45000.00"),
                contribution_date=date(2026, 10, 1),
                reason="Monthly Home Support",
                purpose="Construction Cement & Labor",
            )
            db.add(contribution)
            db.commit()
            db.refresh(contribution)

            # Test _sum_home_contributions_for_goal
            total_amt, count = _sum_home_contributions_for_goal(db, house_goal)
            self.assertEqual(total_amt, Decimal("45000.00"))
            self.assertEqual(count, 1)

            # Test serialize_financial_goal includes home contribution metrics
            serialized = serialize_financial_goal(db, house_goal)
            self.assertEqual(serialized.home_contributions_total, Decimal("45000.00"))
            self.assertEqual(serialized.linked_contributions_count, 1)

            # Test HomeContributionRead includes goal_id and relationship
            read_contrib = HomeContributionRead(
                id=contribution.id,
                amount=contribution.amount,
                contribution_date=contribution.contribution_date,
                reason=contribution.reason,
                purpose=contribution.purpose,
                goal_id=contribution.goal_id,
                goal_name=house_goal.name,
                goal_type=house_goal.goal_type,
                created_at=contribution.created_at,
                updated_at=contribution.updated_at,
            )
            self.assertEqual(read_contrib.goal_id, house_goal.id)
            self.assertEqual(read_contrib.goal_name, "Dream House Construction")
            self.assertEqual(read_contrib.goal_type, "house")

    def test_sync_home_contribution_on_create_update_and_change_type(self) -> None:
        with self.Session() as db:
            # 1. Create a house goal
            goal = FinancialGoal(
                name="TV Home",
                goal_type="house",
                target_amount=Decimal("63000.00"),
                current_amount=Decimal("63000.00"),
                achieved_amount=Decimal("63000.00"),
                achieved_date=date(2024, 12, 12),
                status="achieved",
                is_active=False,
            )
            db.add(goal)
            db.commit()
            db.refresh(goal)

            # Sync to home contributions
            contrib = sync_home_contribution_for_house_goal(db, goal)
            self.assertIsNotNone(contrib)
            self.assertEqual(contrib.amount, Decimal("63000.00"))
            self.assertEqual(contrib.contribution_date, date(2024, 12, 12))
            self.assertEqual(contrib.reason, "TV Home")
            self.assertEqual(contrib.goal_id, goal.id)

            # 2. Update house goal amount
            goal.achieved_amount = Decimal("65000.00")
            db.commit()
            updated_contrib = sync_home_contribution_for_house_goal(db, goal)
            self.assertIsNotNone(updated_contrib)
            self.assertEqual(updated_contrib.amount, Decimal("65000.00"))

            # 3. Change category away from house
            goal.goal_type = "custom"
            db.commit()
            result = sync_home_contribution_for_house_goal(db, goal)
            self.assertIsNone(result)

            # Verify contribution was removed
            remaining = db.scalars(
                select(HomeContribution).where(HomeContribution.goal_id == goal.id)
            ).all()
            self.assertEqual(len(remaining), 0)

    def test_migrate_past_house_goals(self) -> None:
        with self.Session() as db:
            # Setup 2 past house goals and 1 vehicle goal
            goal1 = FinancialGoal(
                name="Necklace for Mom",
                goal_type="house",
                target_amount=Decimal("155000.00"),
                achieved_amount=Decimal("155000.00"),
                achieved_date=date(2026, 6, 11),
                status="achieved",
            )
            goal2 = FinancialGoal(
                name="Fridge",
                goal_type="house",
                target_amount=Decimal("23500.00"),
                achieved_amount=Decimal("23500.00"),
                achieved_date=date(2026, 10, 17),
                status="achieved",
            )
            goal3 = FinancialGoal(
                name="Car",
                goal_type="vehicle",
                target_amount=Decimal("2000000.00"),
                current_amount=Decimal("500000.00"),
                status="active",
            )
            db.add_all([goal1, goal2, goal3])
            db.commit()

            # Run migration
            migrated_count = migrate_past_house_goals_to_home_contributions(db)
            self.assertEqual(migrated_count, 2)

            # Verify rows created
            rows = db.scalars(select(HomeContribution)).all()
            self.assertEqual(len(rows), 2)
            self.assertTrue(any(r.reason == "Necklace for Mom" and r.amount == Decimal("155000.00") for r in rows))
            self.assertTrue(any(r.reason == "Fridge" and r.amount == Decimal("23500.00") for r in rows))

            # Running again should be idempotent (0 newly migrated)
            second_run = migrate_past_house_goals_to_home_contributions(db)
            self.assertEqual(second_run, 0)
            self.assertEqual(len(db.scalars(select(HomeContribution)).all()), 2)


if __name__ == "__main__":
    unittest.main()
