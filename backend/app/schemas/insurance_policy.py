from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict

InsurancePolicyType = Literal["term", "endowment", "ulip", "whole_life", "money_back", "health", "general", "other"]
PremiumFrequency = Literal["monthly", "quarterly", "half_yearly", "yearly", "single"]
InsurancePolicyStatus = Literal["active", "lapsed", "paid_up", "matured", "closed"]


class InsurancePolicyBase(BaseModel):
    provider_name: str
    policy_name: str
    policy_type: InsurancePolicyType
    policy_number: str | None = None
    policy_number_last4: str | None = None
    policy_term_years: int | None = None
    premium_paying_term_years: int | None = None
    commencement_date: date | None = None
    premium_amount: Decimal | None = None
    premium_frequency: PremiumFrequency | None = None
    next_premium_date: date | None = None
    sum_assured: Decimal = Decimal("0")
    maturity_date: date | None = None
    vested_bonus: Decimal = Decimal("0")
    interim_bonus: Decimal = Decimal("0")
    status: InsurancePolicyStatus = "active"
    nominee_name: str | None = None
    notes: str | None = None


class InsurancePolicyCreate(InsurancePolicyBase):
    pass


class InsurancePolicyUpdate(BaseModel):
    provider_name: str | None = None
    policy_name: str | None = None
    policy_type: InsurancePolicyType | None = None
    policy_number: str | None = None
    policy_number_last4: str | None = None
    policy_term_years: int | None = None
    premium_paying_term_years: int | None = None
    commencement_date: date | None = None
    premium_amount: Decimal | None = None
    premium_frequency: PremiumFrequency | None = None
    next_premium_date: date | None = None
    sum_assured: Decimal | None = None
    maturity_date: date | None = None
    vested_bonus: Decimal | None = None
    interim_bonus: Decimal | None = None
    status: InsurancePolicyStatus | None = None
    nominee_name: str | None = None
    notes: str | None = None


class InsurancePolicyRead(InsurancePolicyBase):
    id: int
    annual_premium: Decimal | None = None
    basic_maturity_benefit: Decimal = Decimal("0")
    estimated_maturity_amount: Decimal = Decimal("0")
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class PremiumPaymentBase(BaseModel):
    payment_date: date
    amount: Decimal
    notes: str | None = None


class PremiumPaymentCreate(PremiumPaymentBase):
    pass


class PremiumPaymentUpdate(BaseModel):
    payment_date: date | None = None
    amount: Decimal | None = None
    notes: str | None = None


class PremiumPaymentRead(PremiumPaymentBase):
    id: int
    policy_id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


SurvivalBenefitStatus = Literal["upcoming", "received", "overdue"]


class SurvivalBenefitBase(BaseModel):
    expected_date: date
    expected_amount: Decimal
    actual_received_date: date | None = None
    actual_received_amount: Decimal | None = None
    status: SurvivalBenefitStatus = "upcoming"
    notes: str | None = None


class SurvivalBenefitCreate(SurvivalBenefitBase):
    pass


class SurvivalBenefitUpdate(BaseModel):
    expected_date: date | None = None
    expected_amount: Decimal | None = None
    actual_received_date: date | None = None
    actual_received_amount: Decimal | None = None
    status: SurvivalBenefitStatus | None = None
    notes: str | None = None


class SurvivalBenefitRead(SurvivalBenefitBase):
    id: int
    policy_id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class InsurancePolicyDetailRead(InsurancePolicyRead):
    premium_payments: list[PremiumPaymentRead] = []
    survival_benefits: list[SurvivalBenefitRead] = []
    total_premiums_paid: Decimal = Decimal("0")
    total_benefits_received: Decimal = Decimal("0")
    upcoming_payout: SurvivalBenefitRead | None = None


class InsurancePolicySummary(BaseModel):
    policies_count: int = 0
    active_policies_count: int = 0
    total_sum_assured: Decimal = Decimal("0")
    total_annual_premium: Decimal = Decimal("0")
    unknown_premium_policies_count: int = 0
    upcoming_premiums_count: int = 0
