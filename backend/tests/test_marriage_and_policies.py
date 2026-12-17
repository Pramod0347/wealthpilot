from __future__ import annotations

import unittest
from datetime import date
from decimal import Decimal

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from fastapi import HTTPException

from app.api.routes.insurance_policies import create_insurance_policy, update_insurance_policy
from app.api.routes.marriage_plan import (
    create_goal_for_marriage_budget_item,
    create_marriage_budget_item,
    delete_marriage_budget_item,
    update_marriage_budget_item,
)
from app.core.database import Base
from app.models.financial_goal import FinancialGoal
from app.models.insurance_policy import (
    InsurancePolicy,
    InsurancePremiumPayment,
    InsuranceSurvivalBenefit,
)
from app.models.marriage_plan import MarriageBudgetItem, MarriagePlan
from app.services.financial_goals_service import list_financial_goals, serialize_financial_goal
from app.services.insurance_policy_service import (
    build_insurance_policy_summary,
    maturity_values,
    serialize_insurance_policy_detail,
    serialize_insurance_policy,
)
from app.services.marriage_plan_service import serialize_marriage_plan
from app.schemas.insurance_policy import InsurancePolicyCreate, InsurancePolicyUpdate
from app.schemas.marriage_plan import MarriageBudgetItemCreate, MarriageBudgetItemUpdate


class MarriageAndPolicyTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine)

    def tearDown(self) -> None:
        Base.metadata.drop_all(self.engine)

    def test_marriage_plan_progress_and_remaining_budget(self) -> None:
        with self.Session() as db:
            plan = MarriagePlan(
                name="Our Wedding",
                wedding_date=date(2027, 2, 14),
                target_budget=Decimal("1200000"),
                father_contribution=Decimal("300000"),
                guest_count=250,
                status="planning",
            )
            db.add(plan)
            db.commit()
            db.refresh(plan)

            read = serialize_marriage_plan(plan, db=db)
            self.assertEqual(read.remaining_budget, Decimal("900000"))
            self.assertEqual(read.progress_pct, Decimal("25"))

    def test_policy_summary_annualizes_premium_and_counts_due_policies(self) -> None:
        with self.Session() as db:
            db.add_all([
                InsurancePolicy(
                    provider_name="LIC",
                    policy_name="Jeevan Anand",
                    policy_type="endowment",
                    premium_amount=Decimal("10000"),
                    premium_frequency="quarterly",
                    next_premium_date=date.today(),
                    sum_assured=Decimal("500000"),
                    status="active",
                ),
                InsurancePolicy(
                    provider_name="HDFC Life",
                    policy_name="Term Plan",
                    policy_type="term",
                    premium_amount=Decimal("20000"),
                    premium_frequency="yearly",
                    next_premium_date=None,
                    sum_assured=Decimal("10000000"),
                    status="active",
                ),
            ])
            db.commit()

            summary = build_insurance_policy_summary(db)
            self.assertEqual(summary.policies_count, 2)
            self.assertEqual(summary.active_policies_count, 2)
            self.assertEqual(summary.total_sum_assured, Decimal("10500000"))
            self.assertEqual(summary.total_annual_premium, Decimal("60000"))
            self.assertEqual(summary.upcoming_premiums_count, 1)

            policy = db.scalar(InsurancePolicy.__table__.select().limit(1))
            self.assertIsNotNone(policy)

    def test_policy_serializer_exposes_annual_premium(self) -> None:
        with self.Session() as db:
            policy = InsurancePolicy(
                provider_name="LIC",
                policy_name="Monthly Plan",
                policy_type="term",
                premium_amount=Decimal("1500"),
                premium_frequency="monthly",
                sum_assured=Decimal("2500000"),
                status="active",
            )
            db.add(policy)
            db.commit()
            db.refresh(policy)

            read = serialize_insurance_policy(policy)
            self.assertEqual(read.annual_premium, Decimal("18000"))

    def test_policy_detail_calculates_maturity_and_actual_records(self) -> None:
        with self.Session() as db:
            policy = InsurancePolicy(
                provider_name="LIC",
                policy_name="New Money Back Plan – 25 Years",
                policy_type="money_back",
                policy_number="100000001",
                policy_term_years=25,
                premium_paying_term_years=20,
                commencement_date=date(2015, 1, 1),
                premium_amount=None,
                premium_frequency=None,
                sum_assured=Decimal("100000"),
                maturity_date=date(2040, 1, 1),
                vested_bonus=Decimal("20000"),
                interim_bonus=Decimal("1000"),
                status="active",
            )
            db.add(policy)
            db.commit()
            db.refresh(policy)
            db.add_all([
                InsurancePremiumPayment(
                    policy_id=policy.id,
                    payment_date=date(2026, 1, 1),
                    amount=Decimal("10000"),
                ),
                InsuranceSurvivalBenefit(
                    policy_id=policy.id,
                    expected_date=date(2020, 1, 1),
                    expected_amount=Decimal("15000"),
                    status="upcoming",
                ),
                InsuranceSurvivalBenefit(
                    policy_id=policy.id,
                    expected_date=date(2025, 1, 1),
                    expected_amount=Decimal("15000"),
                    actual_received_date=date(2025, 1, 5),
                    actual_received_amount=Decimal("15000"),
                    status="received",
                ),
                InsuranceSurvivalBenefit(
                    policy_id=policy.id,
                    expected_date=date(2099, 1, 1),
                    expected_amount=Decimal("15000"),
                    status="upcoming",
                ),
            ])
            db.commit()

            detail = serialize_insurance_policy_detail(db, policy)
            self.assertEqual(detail.basic_maturity_benefit, Decimal("40000"))
            self.assertEqual(detail.estimated_maturity_amount, Decimal("61000"))
            self.assertEqual(detail.total_premiums_paid, Decimal("10000"))
            self.assertEqual(detail.total_benefits_received, Decimal("15000"))
            self.assertIsNone(detail.annual_premium)
            self.assertEqual(detail.upcoming_payout.expected_date, date(2099, 1, 1))

    def test_unknown_premium_is_not_treated_as_zero_annual_premium(self) -> None:
        with self.Session() as db:
            db.add(
                InsurancePolicy(
                    provider_name="LIC",
                    policy_name="Unknown Premium",
                    policy_type="money_back",
                    premium_amount=None,
                    premium_frequency=None,
                    sum_assured=Decimal("100000"),
                    status="active",
                )
            )
            db.commit()

            summary = build_insurance_policy_summary(db)
            self.assertEqual(summary.total_annual_premium, Decimal("0"))
            self.assertEqual(summary.unknown_premium_policies_count, 1)

    def test_api_create_rejects_duplicate_policy_number(self) -> None:
        payload = InsurancePolicyCreate(
            provider_name="LIC",
            policy_name="New Money Back Plan – 25 Years",
            policy_type="money_back",
            policy_number="100000001",
            premium_amount=None,
            premium_frequency=None,
            sum_assured=Decimal("100000"),
        )
        with self.Session() as db:
            create_insurance_policy(payload, db)
            with self.assertRaises(HTTPException) as raised:
                create_insurance_policy(payload, db)
            self.assertEqual(raised.exception.status_code, 409)

    def test_same_plan_with_different_policy_numbers_is_allowed(self) -> None:
        def payload(number: str | None) -> InsurancePolicyCreate:
            return InsurancePolicyCreate(
                provider_name="LIC", policy_name="Jeevan Anand", policy_type="endowment", policy_number=number
            )

        with self.Session() as db:
            create_insurance_policy(payload("100000001"), db)
            second = create_insurance_policy(payload("100000002"), db)
            # Without a number the plan name is the only way to spot a duplicate.
            with self.assertRaises(HTTPException) as raised:
                create_insurance_policy(payload(None), db)
            self.assertEqual(raised.exception.status_code, 409)

            with self.assertRaises(HTTPException) as raised:
                update_insurance_policy(second.id, InsurancePolicyUpdate(policy_number="100000001"), db)
            self.assertEqual(raised.exception.status_code, 409)

    def test_maturity_benefit_depends_on_policy_type(self) -> None:
        expected = {
            "money_back": "40000", "endowment": "100000", "whole_life": "100000",
            "term": "0", "health": "0", "general": "0", "ulip": "0", "other": "0",
        }
        for policy_type, amount in expected.items():
            with self.subTest(policy_type=policy_type):
                policy = InsurancePolicy(policy_type=policy_type, sum_assured=Decimal("100000"))
                self.assertEqual(maturity_values(policy)[0], Decimal(amount))

    def test_summary_totals_exclude_policies_no_longer_in_force(self) -> None:
        def policy(name: str, status: str, frequency: str = "yearly") -> InsurancePolicy:
            return InsurancePolicy(
                provider_name="LIC", policy_name=name, policy_type="term", status=status,
                premium_amount=Decimal("100"), premium_frequency=frequency, sum_assured=Decimal("1000"),
            )

        with self.Session() as db:
            db.add_all([
                policy("A", "active"),
                policy("B", "active", "single"),
                policy("C", "paid_up"),
                policy("D", "lapsed"),
                policy("E", "closed"),
            ])
            db.commit()

            summary = build_insurance_policy_summary(db)
            # Paid-up cover continues, but it has no further premiums.
            self.assertEqual(summary.total_sum_assured, Decimal("3000"))
            self.assertEqual(summary.total_annual_premium, Decimal("100"))

    def test_marriage_budget_segregation_and_goal_link(self) -> None:
        with self.Session() as db:
            plan = MarriagePlan(
                name="Our Marriage",
                target_budget=Decimal("3000000"),
                father_contribution=Decimal("1500000"),
                guest_count=1000,
                status="planning",
            )
            goal = FinancialGoal(
                name="Wedding Gold Corpus",
                goal_type="custom",
                target_amount=Decimal("600000"),
                current_amount=Decimal("250000"),
                linked_source_type="manual",
                linked_source_types=["manual"],
            )
            db.add_all([plan, goal])
            db.commit()
            db.refresh(plan)
            db.refresh(goal)

            venue_item = create_marriage_budget_item(
                MarriageBudgetItemCreate(
                    category="venue",
                    title="Convention Hall",
                    allocated_amount=Decimal("900000"),
                    spent_amount=Decimal("200000"),
                    status="booked",
                ),
                db,
            )
            gold_item = create_marriage_budget_item(
                MarriageBudgetItemCreate(
                    category="gold_jewelry",
                    title="Bridal Gold",
                    allocated_amount=Decimal("600000"),
                    spent_amount=Decimal("0"),
                    status="planned",
                    linked_goal_id=goal.id,
                ),
                db,
            )
            self.assertEqual(venue_item.budget_share_pct, Decimal("30.00"))
            self.assertEqual(venue_item.remaining_amount, Decimal("700000"))
            self.assertEqual(gold_item.linked_goal_name, "Wedding Gold Corpus")
            self.assertEqual(gold_item.linked_goal_current_amount, Decimal("250000"))

            updated = update_marriage_budget_item(
                gold_item.id,
                MarriageBudgetItemUpdate(spent_amount=Decimal("150000"), status="partial"),
                db,
            )
            self.assertEqual(updated.remaining_amount, Decimal("450000"))

            db.expire_all()
            plan_read = serialize_marriage_plan(db.get(MarriagePlan, plan.id), db=db)
            self.assertEqual(plan_read.allocated_total, Decimal("1500000"))
            self.assertEqual(plan_read.unallocated_budget, Decimal("1500000"))
            self.assertEqual(plan_read.allocation_pct, Decimal("50.00"))
            self.assertEqual(plan_read.spent_total, Decimal("350000"))
            self.assertEqual(len(plan_read.budget_items), 2)

            delete_marriage_budget_item(venue_item.id, db)
            db.expire_all()
            plan_after_delete = serialize_marriage_plan(db.get(MarriagePlan, plan.id), db=db)
            self.assertEqual(len(plan_after_delete.budget_items), 1)
            self.assertEqual(plan_after_delete.allocated_total, Decimal("600000"))

    def test_marriage_budget_item_creates_and_resolves_financial_goal(self) -> None:
        with self.Session() as db:
            plan = MarriagePlan(
                name="Our Marriage",
                wedding_date=date(2027, 12, 10),
                target_budget=Decimal("3000000"),
                father_contribution=Decimal("1500000"),
                status="planning",
            )
            db.add(plan)
            db.commit()
            db.refresh(plan)

            auto_goal_item = create_marriage_budget_item(
                MarriageBudgetItemCreate(
                    category="honeymoon",
                    title="Europe Honeymoon",
                    allocated_amount=Decimal("400000"),
                    spent_amount=Decimal("50000"),
                    status="planned",
                    create_financial_goal=True,
                    goal_priority="high",
                ),
                db,
            )
            self.assertIsNotNone(auto_goal_item.linked_goal_id)
            self.assertEqual(auto_goal_item.linked_goal_name, "Europe Honeymoon")

            standalone_item = create_marriage_budget_item(
                MarriageBudgetItemCreate(
                    category="catering",
                    title="Catering & Dining",
                    allocated_amount=Decimal("750000"),
                    spent_amount=Decimal("0"),
                    status="planned",
                ),
                db,
            )
            self.assertIsNone(standalone_item.linked_goal_id)

            mapped_item = create_goal_for_marriage_budget_item(standalone_item.id, db)
            self.assertIsNotNone(mapped_item.linked_goal_id)
            self.assertEqual(mapped_item.linked_goal_name, "Catering & Dining")

            goals_read = list_financial_goals(db)
            self.assertEqual(len(goals_read), 2)
            honeymoon_goal = next(g for g in goals_read if g.name == "Europe Honeymoon")
            self.assertEqual(honeymoon_goal.goal_type, "marriage")
            self.assertEqual(honeymoon_goal.marriage_budget_item_id, auto_goal_item.id)
            self.assertEqual(honeymoon_goal.marriage_budget_item_title, "Europe Honeymoon")
            self.assertEqual(honeymoon_goal.marriage_plan_name, "Our Marriage")


if __name__ == "__main__":
    unittest.main()
