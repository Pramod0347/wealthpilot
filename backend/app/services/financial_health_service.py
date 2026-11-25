"""Deterministic financial-health metrics and 0-100 score (no AI).

Everything here is computed from the database in Python. `financial_ai_service` turns the
percentage-only part of this into AI commentary; ₹ values stay in this response for the UI.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.models.bank_account import BankAccount
from app.models.cashflow_entry import CashflowEntry
from app.models.credit_card import CreditCard
from app.models.deposit import Deposit
from app.models.fixed_savings_account import FixedSavingsAccount
from app.models.holding import Holding
from app.schemas.financial_health import (
    CardStat,
    CategoryStat,
    FinancialHealthMetrics,
    GoalStat,
    MixSlice,
    MonthPoint,
    Pillar,
)
from app.services.financial_goals_service import list_financial_goals
from app.services.holdings_service import serialize_holding

logger = logging.getLogger(__name__)

MONTHS_WINDOW = 6
PILLAR_WEIGHTS = {"savings": 0.25, "emergency": 0.20, "credit": 0.20, "investing": 0.20, "goals": 0.15}
PILLAR_LABELS = {
    "savings": "Savings rate",
    "emergency": "Emergency fund",
    "credit": "Credit & debt",
    "investing": "Investing",
    "goals": "Goals",
}


def _f(value: object) -> float:
    return float(Decimal(str(value or 0)))


def _pct(part: float, whole: float) -> float | None:
    return round(part / whole * 100, 1) if whole else None


def _interp(x: float, points: list[tuple[float, float]]) -> float:
    """Piecewise-linear score from (x, score) breakpoints sorted by x."""
    if x <= points[0][0]:
        return points[0][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return points[-1][1]


def _current_month() -> str:
    return date.today().strftime("%Y-%m")


# ── Cashflow ────────────────────────────────────────────────────────────────


def _cashflow(db: Session) -> tuple[list[MonthPoint], list[CategoryStat], list[MixSlice], list[str]]:
    rows = db.execute(
        select(CashflowEntry.month, CashflowEntry.entry_type, CashflowEntry.category, func.sum(CashflowEntry.amount))
        .group_by(CashflowEntry.month, CashflowEntry.entry_type, CashflowEntry.category)
    ).all()
    income: dict[str, float] = defaultdict(float)
    expense: dict[str, float] = defaultdict(float)
    exp_cat: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    inc_cat: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for month, entry_type, category, amount in rows:
        if entry_type == "income":
            income[month] += _f(amount)
            inc_cat[month][category] += _f(amount)
        elif entry_type == "expense":
            expense[month] += _f(amount)
            exp_cat[month][category] += _f(amount)

    gaps: list[str] = []
    current = _current_month()
    all_months = sorted(set(income) | set(expense))
    # A month counts only once it is over and has both sides recorded (a half-entered month fakes a 100% savings rate).
    complete = [m for m in all_months if m < current and income.get(m, 0) > 0 and expense.get(m, 0) > 0]
    if current in all_months:
        gaps.append(f"{current} is still in progress, so it is left out of averages.")
    skipped = [m for m in all_months if m < current and m not in complete]
    if skipped:
        gaps.append(f"Skipped months missing income or expenses: {', '.join(skipped)}.")
    window = complete[-MONTHS_WINDOW:]

    months = [
        MonthPoint(
            month=m,
            income=round(income[m], 2),
            expense=round(expense[m], 2),
            savings=round(income[m] - expense[m], 2),
            savings_rate=_pct(income[m] - expense[m], income[m]),
        )
        for m in window
    ]

    n = len(window) or 1
    avg_income = sum(income[m] for m in window) / n
    avg_spend = sum(expense[m] for m in window) / n
    totals: dict[str, float] = defaultdict(float)
    for m in window:
        for category, amount in exp_cat[m].items():
            totals[category] += amount
    last = window[-1] if window else None
    categories = []
    for category, total in sorted(totals.items(), key=lambda kv: -kv[1]):
        avg = total / n
        last_amount = exp_cat[last][category] if last else 0.0
        prior = [exp_cat[m][category] for m in window[:-1]]
        prior_avg = sum(prior) / len(prior) if prior else None
        categories.append(
            CategoryStat(
                category=category,
                avg_monthly=round(avg, 2),
                share_of_spend_pct=_pct(avg, avg_spend) or 0.0,
                share_of_income_pct=_pct(avg, avg_income),
                last_month=round(last_amount, 2),
                change_vs_avg_pct=_pct(last_amount - prior_avg, prior_avg) if prior_avg else None,
            )
        )

    inc_totals: dict[str, float] = defaultdict(float)
    for m in window:
        for category, amount in inc_cat[m].items():
            inc_totals[category] += amount
    inc_sum = sum(inc_totals.values())
    sources = [
        MixSlice(key=c, label=c, value=round(v / n, 2), pct=_pct(v, inc_sum) or 0.0)
        for c, v in sorted(inc_totals.items(), key=lambda kv: -kv[1])
    ]
    return months, categories, sources, gaps


# ── Main ────────────────────────────────────────────────────────────────────


def build_financial_health(db: Session) -> FinancialHealthMetrics:
    months, categories, income_sources, gaps = _cashflow(db)
    avg_income = sum(m.income for m in months) / len(months) if months else 0.0
    avg_expense = sum(m.expense for m in months) / len(months) if months else 0.0
    avg_surplus = avg_income - avg_expense
    avg_rate = _pct(avg_surplus, avg_income)

    # Balance sheet
    cash = _f(db.scalar(select(func.coalesce(func.sum(BankAccount.balance), 0))))
    holdings = db.scalars(select(Holding).where(Holding.quantity > 0)).all()
    market = sum(_f(serialize_holding(h).current_value) for h in holdings)
    retirement = _f(db.scalar(select(func.coalesce(func.sum(FixedSavingsAccount.current_value), 0))))
    deposits = _f(db.scalar(select(func.coalesce(func.sum(case((Deposit.status == "active", Deposit.amount), else_=0)), 0))))
    total_assets = cash + market + retirement + deposits

    cards_rows = db.scalars(select(CreditCard).order_by(CreditCard.id)).all()
    card_dues = sum(_f(c.current_bill_amount) for c in cards_rows)
    total_liabilities = card_dues
    asset_mix = [
        MixSlice(key=key, label=label, value=round(value, 2), pct=_pct(value, total_assets) or 0.0)
        for key, label, value in (
            ("market", "Stocks, funds & gold", market),
            ("retirement", "EPF / PF / PPF", retirement),
            ("cash", "Bank cash", cash),
            ("deposits", "Deposits", deposits),
        )
        if value > 0
    ]

    # Market-investment exposure from AI security classifications (no network: ensure=False).
    exposure: list[MixSlice] = []
    concentration_level = None
    try:
        from app.services.stock_analytics_service import build_ai_view

        view = build_ai_view(db, ensure=False)
        exposure = [MixSlice(key=e.key, label=e.label, value=e.value, pct=e.weight_pct) for e in view.exposures]
        concentration_level = view.concentration.level
    except Exception:
        logger.exception("Investment exposure unavailable for financial health")

    # Credit
    cards = []
    for index, c in enumerate(cards_rows):
        limit = _f(c.total_limit)
        used = _f(c.used_amount)
        cards.append(
            CardStat(
                ref=f"Card {chr(65 + index)}",
                name=f"{c.bank_name} {c.card_name}".strip(),
                limit=limit,
                used=used,
                utilization_pct=_pct(used, limit) or 0.0,
                due=_f(c.current_bill_amount),
                due_date=c.due_date,
                status=c.status,
            )
        )
    total_limit = sum(c.limit for c in cards)
    utilization = _pct(sum(c.used for c in cards), total_limit)
    overdue = sum(1 for c in cards if c.status == "overdue")

    # Goals
    goals = []
    for g in list_financial_goals(db, active_only=True):
        if g.is_achieved or g.progress_status in {"completed", "achieved"} or _f(g.progress_pct) >= 100:
            continue  # fully funded goals need no more monthly saving
        required = _f(g.required_monthly_saving) if g.required_monthly_saving is not None else None
        goals.append(
            GoalStat(
                ref=f"Goal {len(goals) + 1}",
                name=g.name,
                target=_f(g.target_amount),
                current=_f(g.resolved_current_amount),
                progress_pct=round(_f(g.progress_pct), 1),
                status=g.progress_status,
                months_remaining=g.months_remaining,
                required_monthly=required,
                required_pct_of_surplus=_pct(required, avg_surplus) if required is not None and avg_surplus > 0 else None,
            )
        )

    emergency_months = round(cash / avg_expense, 1) if avg_expense else None

    # ── Scores ─────────────────────────────────────────────────────────────
    pillars: list[Pillar] = []
    if avg_rate is None:
        gaps.append("No complete months of cashflow yet, so the savings score is a placeholder.")
    savings_score = _interp(avg_rate or 0, [(0, 0), (10, 40), (20, 65), (30, 85), (40, 100)])
    pillars.append(Pillar(
        key="savings", label=PILLAR_LABELS["savings"], score=round(savings_score),
        metric=f"{avg_rate:.0f}% saved" if avg_rate is not None else "No data",
        detail=f"Average over the last {len(months)} complete months",
    ))

    emergency_score = _interp(emergency_months or 0, [(0, 0), (1, 25), (3, 60), (6, 100)])
    pillars.append(Pillar(
        key="emergency", label=PILLAR_LABELS["emergency"], score=round(emergency_score),
        metric=f"{emergency_months:g} months" if emergency_months is not None else "No data",
        detail="Bank cash ÷ average monthly spend (target 6 months)",
    ))

    credit_score = _interp(utilization or 0, [(0, 100), (10, 100), (30, 75), (50, 45), (90, 0)])
    credit_score = max(0.0, credit_score - 30 * overdue)
    pillars.append(Pillar(
        key="credit", label=PILLAR_LABELS["credit"], score=round(credit_score),
        metric=f"{utilization:.0f}% used" if utilization is not None else "No cards",
        detail=(f"{overdue} overdue · " if overdue else "") + "Card limit used across all cards (keep under 30%)",
    ))

    invested_share = _pct(market + retirement, total_assets) or 0.0
    investing_score = _interp(invested_share, [(0, 0), (30, 50), (60, 85), (75, 100)])
    if concentration_level == "concentrated":
        investing_score -= 15
    elif concentration_level == "moderately_concentrated":
        investing_score -= 5
    pillars.append(Pillar(
        key="investing", label=PILLAR_LABELS["investing"], score=round(max(0.0, investing_score)),
        metric=f"{invested_share:.0f}% invested",
        detail="Share of assets in market investments + retirement accounts",
    ))

    if goals:
        needed = sum(g.required_monthly or 0 for g in goals)
        need_pct = _pct(needed, avg_surplus) if avg_surplus > 0 else None
        goals_score = _interp(need_pct if need_pct is not None else 300, [(0, 100), (50, 100), (100, 60), (200, 20), (300, 0)])
        behind = sum(1 for g in goals if g.status == "behind")
        goals_score = max(0.0, goals_score - 5 * behind)
        goals_metric = f"needs {need_pct:.0f}% of surplus" if need_pct is not None else "No surplus"
        goals_detail = f"{len(goals)} active goal(s) · monthly need vs your average surplus"
    else:
        goals_score, goals_metric, goals_detail = 60.0, "No goals set", "Set goals to get this pillar scored"
    pillars.append(Pillar(key="goals", label=PILLAR_LABELS["goals"], score=round(goals_score), metric=goals_metric, detail=goals_detail))

    score = round(sum(p.score * PILLAR_WEIGHTS[p.key] for p in pillars))
    grade = "Excellent" if score >= 80 else "Good" if score >= 65 else "Fair" if score >= 50 else "Needs work"

    return FinancialHealthMetrics(
        as_of=datetime.now(timezone.utc),
        score=score,
        grade=grade,
        pillars=pillars,
        net_worth=round(total_assets - total_liabilities, 2),
        total_assets=round(total_assets, 2),
        total_liabilities=round(total_liabilities, 2),
        asset_mix=asset_mix,
        investment_exposure=exposure,
        months=months,
        months_used=len(months),
        avg_income=round(avg_income, 2),
        avg_expense=round(avg_expense, 2),
        avg_surplus=round(avg_surplus, 2),
        avg_savings_rate=avg_rate,
        emergency_months=emergency_months,
        liquid_cash=round(cash, 2),
        categories=categories,
        income_sources=income_sources,
        cards=cards,
        card_utilization_pct=utilization,
        goals=goals,
        data_gaps=gaps,
    )
