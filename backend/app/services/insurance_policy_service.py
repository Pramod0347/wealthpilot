from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.insurance_policy import (
    InsurancePolicy,
    InsurancePremiumPayment,
    InsuranceSurvivalBenefit,
)
from app.schemas.insurance_policy import (
    InsurancePolicyDetailRead,
    InsurancePolicyRead,
    InsurancePolicySummary,
    PremiumPaymentRead,
    SurvivalBenefitRead,
)

FREQUENCY_MULTIPLIERS = {
    "monthly": Decimal("12"),
    "quarterly": Decimal("4"),
    "half_yearly": Decimal("2"),
    "yearly": Decimal("1"),
    "single": Decimal("1"),
}


# Share of the basic sum assured paid at maturity. Money-back plans have already
# returned the rest as survival benefits; term, health and general cover pay
# nothing, and ULIP/other values cannot be derived from the sum assured.
MATURITY_SHARES = {
    "money_back": Decimal("0.40"),
    "endowment": Decimal("1"),
    "whole_life": Decimal("1"),
}
IN_FORCE_STATUSES = {"active", "paid_up"}


def annual_premium(policy: InsurancePolicy) -> Decimal | None:
    if policy.premium_amount is None or policy.premium_frequency is None:
        return None
    return policy.premium_amount * FREQUENCY_MULTIPLIERS.get(policy.premium_frequency, Decimal("1"))


def maturity_values(policy: InsurancePolicy) -> tuple[Decimal, Decimal]:
    basic = (policy.sum_assured or Decimal("0")) * MATURITY_SHARES.get(policy.policy_type, Decimal("0"))
    estimated = basic + (policy.vested_bonus or Decimal("0")) + (policy.interim_bonus or Decimal("0"))
    return basic, estimated


def serialize_insurance_policy(policy: InsurancePolicy) -> InsurancePolicyRead:
    basic_maturity, estimated_maturity = maturity_values(policy)
    return InsurancePolicyRead(
        id=policy.id,
        provider_name=policy.provider_name,
        policy_name=policy.policy_name,
        policy_type=policy.policy_type,
        policy_number=policy.policy_number,
        policy_number_last4=policy.policy_number_last4,
        policy_term_years=policy.policy_term_years,
        premium_paying_term_years=policy.premium_paying_term_years,
        commencement_date=policy.commencement_date,
        premium_amount=policy.premium_amount,
        premium_frequency=policy.premium_frequency,
        next_premium_date=policy.next_premium_date,
        sum_assured=policy.sum_assured,
        maturity_date=policy.maturity_date,
        vested_bonus=policy.vested_bonus,
        interim_bonus=policy.interim_bonus,
        status=policy.status,
        nominee_name=policy.nominee_name,
        notes=policy.notes,
        annual_premium=annual_premium(policy),
        basic_maturity_benefit=basic_maturity,
        estimated_maturity_amount=estimated_maturity,
        created_at=policy.created_at,
        updated_at=policy.updated_at,
    )


def serialize_premium_payment(payment: InsurancePremiumPayment) -> PremiumPaymentRead:
    return PremiumPaymentRead.model_validate(payment)


def serialize_survival_benefit(benefit: InsuranceSurvivalBenefit) -> SurvivalBenefitRead:
    status = benefit.status
    if benefit.actual_received_date is not None or benefit.actual_received_amount is not None:
        status = "received"
    elif status == "upcoming" and benefit.expected_date < date.today():
        status = "overdue"
    return SurvivalBenefitRead(
        id=benefit.id,
        policy_id=benefit.policy_id,
        expected_date=benefit.expected_date,
        expected_amount=benefit.expected_amount,
        actual_received_date=benefit.actual_received_date,
        actual_received_amount=benefit.actual_received_amount,
        status=status,
        notes=benefit.notes,
        created_at=benefit.created_at,
        updated_at=benefit.updated_at,
    )


def serialize_insurance_policy_detail(
    db: Session,
    policy: InsurancePolicy,
) -> InsurancePolicyDetailRead:
    payments = db.scalars(
        select(InsurancePremiumPayment)
        .where(InsurancePremiumPayment.policy_id == policy.id)
        .order_by(InsurancePremiumPayment.payment_date.desc())
    ).all()
    benefits = db.scalars(
        select(InsuranceSurvivalBenefit)
        .where(InsuranceSurvivalBenefit.policy_id == policy.id)
        .order_by(InsuranceSurvivalBenefit.expected_date.asc())
    ).all()
    serialized_benefits = [serialize_survival_benefit(benefit) for benefit in benefits]
    upcoming = next(
        (benefit for benefit in serialized_benefits if benefit.status == "upcoming"),
        None,
    )
    base = serialize_insurance_policy(policy)
    return InsurancePolicyDetailRead(
        **base.model_dump(),
        premium_payments=[serialize_premium_payment(payment) for payment in payments],
        survival_benefits=serialized_benefits,
        total_premiums_paid=sum((payment.amount for payment in payments), Decimal("0")),
        total_benefits_received=sum(
            (benefit.actual_received_amount or Decimal("0") for benefit in benefits),
            Decimal("0"),
        ),
        upcoming_payout=upcoming,
    )


def build_insurance_policy_summary(db: Session) -> InsurancePolicySummary:
    policies = db.scalars(select(InsurancePolicy)).all()
    today = date.today()
    horizon = today + timedelta(days=60)
    # Only active policies still owe premiums; a single premium does not recur.
    paying = [policy for policy in policies if policy.status == "active" and policy.premium_frequency != "single"]
    return InsurancePolicySummary(
        policies_count=len(policies),
        active_policies_count=sum(policy.status == "active" for policy in policies),
        total_sum_assured=sum(
            (policy.sum_assured for policy in policies if policy.status in IN_FORCE_STATUSES),
            Decimal("0"),
        ),
        total_annual_premium=sum(
            (value for policy in paying if (value := annual_premium(policy)) is not None),
            Decimal("0"),
        ),
        unknown_premium_policies_count=sum(
            1 for policy in paying if annual_premium(policy) is None
        ),
        upcoming_premiums_count=sum(
            1
            for policy in policies
            if policy.status == "active"
            and policy.next_premium_date is not None
            and today <= policy.next_premium_date <= horizon
        ),
    )
