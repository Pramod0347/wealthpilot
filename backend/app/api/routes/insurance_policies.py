from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.insurance_policy import (
    InsurancePolicy,
    InsurancePremiumPayment,
    InsuranceSurvivalBenefit,
)
from app.schemas.insurance_policy import (
    InsurancePolicyCreate,
    InsurancePolicyDetailRead,
    InsurancePolicyRead,
    InsurancePolicySummary,
    InsurancePolicyUpdate,
    PremiumPaymentCreate,
    PremiumPaymentRead,
    PremiumPaymentUpdate,
    SurvivalBenefitCreate,
    SurvivalBenefitRead,
    SurvivalBenefitUpdate,
)
from app.services.insurance_policy_service import (
    build_insurance_policy_summary,
    serialize_insurance_policy_detail,
    serialize_insurance_policy,
    serialize_premium_payment,
    serialize_survival_benefit,
)

router = APIRouter(prefix="/insurance-policies", tags=["insurance-policies"])


@router.get("", response_model=list[InsurancePolicyRead])
def list_insurance_policies(db: Session = Depends(get_db)) -> list[InsurancePolicyRead]:
    policies = db.scalars(
        select(InsurancePolicy).order_by(
            InsurancePolicy.status.asc(),
            InsurancePolicy.next_premium_date.asc().nulls_last(),
            InsurancePolicy.created_at.desc(),
        )
    ).all()
    return [serialize_insurance_policy(policy) for policy in policies]


@router.get("/summary", response_model=InsurancePolicySummary)
def get_insurance_policy_summary(db: Session = Depends(get_db)) -> InsurancePolicySummary:
    return build_insurance_policy_summary(db)


@router.post("", response_model=InsurancePolicyRead, status_code=status.HTTP_201_CREATED)
def create_insurance_policy(payload: InsurancePolicyCreate, db: Session = Depends(get_db)) -> InsurancePolicyRead:
    values = payload.model_dump(exclude_none=True)
    # The same plan can be held twice, so its name only identifies a duplicate
    # when there is no policy number to compare.
    if payload.policy_number:
        is_duplicate = InsurancePolicy.policy_number == payload.policy_number
    else:
        is_duplicate = and_(
            InsurancePolicy.provider_name == payload.provider_name,
            InsurancePolicy.policy_name == payload.policy_name,
        )
    duplicate = db.scalar(select(InsurancePolicy.id).where(is_duplicate).limit(1))
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This policy already exists.",
        )
    if values.get("policy_number"):
        values["policy_number_last4"] = values["policy_number"][-4:]
    policy = InsurancePolicy(**values)
    db.add(policy)
    db.commit()
    db.refresh(policy)
    return serialize_insurance_policy(policy)


@router.patch("/{policy_id}", response_model=InsurancePolicyRead)
def update_insurance_policy(
    policy_id: int,
    payload: InsurancePolicyUpdate,
    db: Session = Depends(get_db),
) -> InsurancePolicyRead:
    policy = db.get(InsurancePolicy, policy_id)
    if policy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Insurance policy not found")
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("policy_number") and db.scalar(
        select(InsurancePolicy.id).where(
            InsurancePolicy.policy_number == updates["policy_number"],
            InsurancePolicy.id != policy_id,
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another policy already uses this policy number.",
        )
    for field, value in updates.items():
        setattr(policy, field, value)
    if "policy_number" in updates:
        policy.policy_number_last4 = policy.policy_number[-4:] if policy.policy_number else None
    db.commit()
    db.refresh(policy)
    return serialize_insurance_policy(policy)


@router.get("/{policy_id}", response_model=InsurancePolicyDetailRead)
def get_insurance_policy_detail(
    policy_id: int,
    db: Session = Depends(get_db),
) -> InsurancePolicyDetailRead:
    policy = db.get(InsurancePolicy, policy_id)
    if policy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Insurance policy not found")
    return serialize_insurance_policy_detail(db, policy)


@router.post("/{policy_id}/premium-payments", response_model=PremiumPaymentRead, status_code=status.HTTP_201_CREATED)
def create_premium_payment(
    policy_id: int,
    payload: PremiumPaymentCreate,
    db: Session = Depends(get_db),
) -> PremiumPaymentRead:
    if db.get(InsurancePolicy, policy_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Insurance policy not found")
    payment = InsurancePremiumPayment(policy_id=policy_id, **payload.model_dump(exclude_none=True))
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return serialize_premium_payment(payment)


@router.patch("/{policy_id}/premium-payments/{payment_id}", response_model=PremiumPaymentRead)
def update_premium_payment(
    policy_id: int,
    payment_id: int,
    payload: PremiumPaymentUpdate,
    db: Session = Depends(get_db),
) -> PremiumPaymentRead:
    payment = db.get(InsurancePremiumPayment, payment_id)
    if payment is None or payment.policy_id != policy_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Premium payment not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(payment, field, value)
    db.commit()
    db.refresh(payment)
    return serialize_premium_payment(payment)


@router.delete("/{policy_id}/premium-payments/{payment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_premium_payment(policy_id: int, payment_id: int, db: Session = Depends(get_db)) -> None:
    payment = db.get(InsurancePremiumPayment, payment_id)
    if payment is None or payment.policy_id != policy_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Premium payment not found")
    db.delete(payment)
    db.commit()


@router.post("/{policy_id}/survival-benefits", response_model=SurvivalBenefitRead, status_code=status.HTTP_201_CREATED)
def create_survival_benefit(
    policy_id: int,
    payload: SurvivalBenefitCreate,
    db: Session = Depends(get_db),
) -> SurvivalBenefitRead:
    if db.get(InsurancePolicy, policy_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Insurance policy not found")
    benefit = InsuranceSurvivalBenefit(policy_id=policy_id, **payload.model_dump(exclude_none=True))
    db.add(benefit)
    db.commit()
    db.refresh(benefit)
    return serialize_survival_benefit(benefit)


@router.patch("/{policy_id}/survival-benefits/{benefit_id}", response_model=SurvivalBenefitRead)
def update_survival_benefit(
    policy_id: int,
    benefit_id: int,
    payload: SurvivalBenefitUpdate,
    db: Session = Depends(get_db),
) -> SurvivalBenefitRead:
    benefit = db.get(InsuranceSurvivalBenefit, benefit_id)
    if benefit is None or benefit.policy_id != policy_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Survival benefit not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(benefit, field, value)
    db.commit()
    db.refresh(benefit)
    return serialize_survival_benefit(benefit)


@router.delete("/{policy_id}/survival-benefits/{benefit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_survival_benefit(policy_id: int, benefit_id: int, db: Session = Depends(get_db)) -> None:
    benefit = db.get(InsuranceSurvivalBenefit, benefit_id)
    if benefit is None or benefit.policy_id != policy_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Survival benefit not found")
    db.delete(benefit)
    db.commit()


@router.delete("/{policy_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_insurance_policy(policy_id: int, db: Session = Depends(get_db)) -> None:
    policy = db.get(InsurancePolicy, policy_id)
    if policy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Insurance policy not found")
    db.delete(policy)
    db.commit()
