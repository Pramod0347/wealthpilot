"""Analytics for Stocks → AI View, built on AI security classifications.

Categories (asset class, sector, industry, cap, style) come from `security_classifications`
(AI-assigned from public evidence, or a user override) — not from the free-text `holdings.sector`.
All maths is plain Python; the AI commentary layer only sees percentages derived from this.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.holding import Holding
from app.models.holding_snapshot import HoldingSnapshot
from app.models.investment_transaction import InvestmentTransaction
from app.schemas.stock_analytics import (
    AllocationSlice,
    ClassificationStatus,
    ConcentrationMetrics,
    HistoryPoint,
    HoldingSlice,
    StocksAIViewResponse,
)
from app.services.classification_service import ClassificationFailure, classification_map, classify_holdings, market_symbol
from app.services.holding_history_service import ensure_history
from app.services.holdings_service import serialize_holding

EXPOSURE_LABELS = {
    "indian_equity": "Indian Equity",
    "international_equity": "International Equity",
    "hybrid": "Hybrid",
    "debt": "Debt",
    "gold": "Gold",
    "other": "Other",
}
EQUITY_CLASSES = {"indian_equity", "international_equity", "hybrid"}
CAP_LABELS = {"large": "Large cap", "mid": "Mid cap", "small": "Small cap", "multi": "Multi cap", "none": "Not applicable"}
STYLE_LABELS = {"defensive": "Defensive", "cyclical": "Cyclical", "growth": "Growth", "mixed": "Mixed / broad", "none": "Not applicable"}
INSTRUMENT_LABELS = {"stock": "Stocks", "etf": "ETFs", "mutual_fund": "Mutual Funds"}
PENDING = "Unclassified"


@dataclass
class _Cat:
    asset_class: str
    sector: str
    industry: str
    market_cap: str
    style: str
    theme: str | None
    rationale: str | None
    classified_by: str
    name: str | None


def _instrument(holding: Holding, public_name: str | None = None) -> str:
    if holding.asset_type in INSTRUMENT_LABELS:
        return INSTRUMENT_LABELS[holding.asset_type]
    # "other" holdings linked to an exchange-traded fund (e.g. GOLDBEES) are really ETFs.
    name = (public_name or "").upper()
    if holding.exchange_symbol and ("ETF" in name or "BEES" in name):
        return "ETFs"
    return "Other"


def _categories(db: Session, holdings: list[Holding]) -> dict[int, _Cat]:
    rows = classification_map(db, holdings)
    out: dict[int, _Cat] = {}
    for holding in holdings:
        row = rows.get(holding.id)
        if row is None:
            out[holding.id] = _Cat("other", PENDING, PENDING, "none", "none", None, None, "pending", None)
        else:
            public_name = row.name if row.evidence else None  # local "other" rows have no public name
            out[holding.id] = _Cat(
                row.asset_class, row.sector, row.industry, row.market_cap, row.style, row.theme, row.rationale,
                row.source, public_name,
            )
    return out


def _pct(part: float, whole: float) -> float:
    return round(part / whole * 100, 2) if whole else 0.0


def _ret(pnl: float, invested: float) -> float | None:
    return round(pnl / invested * 100, 2) if invested > 0 else None


def _group(rows: list[tuple[str, str, float, float]], total: float, group_total: float) -> list[AllocationSlice]:
    """rows: (key, symbol, value, invested)."""
    buckets: dict[str, dict] = {}
    for key, symbol, value, invested in rows:
        b = buckets.setdefault(key, {"value": 0.0, "invested": 0.0, "symbols": []})
        b["value"] += value
        b["invested"] += invested
        b["symbols"].append(symbol)
    out = [
        AllocationSlice(
            key=key,
            label=key,
            value=round(b["value"], 2),
            invested=round(b["invested"], 2),
            pnl=round(b["value"] - b["invested"], 2),
            return_pct=_ret(b["value"] - b["invested"], b["invested"]),
            weight_pct=_pct(b["value"], total),
            share_pct=_pct(b["value"], group_total),
            holdings_count=len(b["symbols"]),
            symbols=b["symbols"],
        )
        for key, b in buckets.items()
    ]
    return sorted(out, key=lambda s: s.value, reverse=True)


def _concentration(holdings: list[HoldingSlice], sectors: list[AllocationSlice]) -> ConcentrationMetrics:
    stocks = sorted((h for h in holdings if h.instrument == "Stocks"), key=lambda h: -h.weight_pct)
    weights = [h.weight_pct for h in stocks]
    direct = round(sum(weights), 1)
    hhi = sum((w / direct) ** 2 for w in weights) if direct else 0.0
    effective = round(1 / hhi, 1) if hhi else 0.0
    named = [s for s in sectors if s.label not in {"Diversified Equity", PENDING}]
    largest = max(named, key=lambda s: s.weight_pct, default=None)
    top1, top3, top5 = (round(sum(weights[:n]), 1) for n in (1, 3, 5))
    largest_weight = largest.weight_pct if largest else 0.0

    level = "well_diversified"
    if top1 > 20 or largest_weight > 30:
        level = "concentrated"
    elif top1 > 10 or largest_weight > 20 or (len(stocks) >= 3 and effective < 4):
        level = "moderately_concentrated"

    reasons: list[str] = []
    if stocks and top1 > 10:
        reasons.append(f"{stocks[0].symbol} alone is {top1:.0f}% of the portfolio")
    if largest and largest_weight > 20:
        reasons.append(f"{largest.label} is {largest_weight:.0f}% of the portfolio")
    if len(stocks) >= 3 and effective < 4:
        reasons.append(f"Your {len(stocks)} stocks behave like ~{effective:g} equal-sized positions")
    if not reasons:
        reasons.append(
            "No single stock or sector dominates; funds carry most of the weight" if direct < 50 else "No single stock or sector dominates"
        )

    return ConcentrationMetrics(
        level=level,  # type: ignore[arg-type]
        reasons=reasons,
        direct_equity_pct=direct,
        largest_stock=stocks[0].symbol if stocks else None,
        top1_weight_pct=top1,
        top3_weight_pct=top3,
        top5_weight_pct=top5,
        effective_holdings=effective,
        largest_sector=largest.label if largest else None,
        largest_sector_weight_pct=largest_weight,
        equity_sector_count=len(named),
        holdings_count=len(holdings),
    )


def _history(db: Session, cats: dict[int, _Cat]) -> list[HistoryPoint]:
    rows = db.execute(
        select(HoldingSnapshot.snapshot_date, HoldingSnapshot.holding_id, HoldingSnapshot.value_inr, HoldingSnapshot.invested_inr)
        .order_by(HoldingSnapshot.snapshot_date)
    ).all()
    by_day: dict[date, dict] = {}
    for day, holding_id, value, invested in rows:
        cat = cats.get(holding_id)
        point = by_day.setdefault(day, {"value": 0.0, "invested": 0.0, "exposures": defaultdict(float), "sectors": defaultdict(float)})
        point["value"] += float(value)
        point["invested"] += float(invested)
        exposure = EXPOSURE_LABELS[cat.asset_class] if cat else "Other"
        point["exposures"][exposure] += float(value)
        if cat and cat.asset_class in EQUITY_CLASSES:
            point["sectors"][cat.sector] += float(value)
    return [
        HistoryPoint(
            date=day,
            value=round(p["value"], 2),
            invested=round(p["invested"], 2),
            exposures={k: round(v, 2) for k, v in p["exposures"].items()},
            sectors={k: round(v, 2) for k, v in p["sectors"].items()},
        )
        for day, p in sorted(by_day.items())
    ]


def _apply_drift(slices: list[AllocationSlice], history: list[HistoryPoint], field: str) -> None:
    if not history:
        return
    latest = history[-1]

    def weight_at(point: HistoryPoint, key: str) -> float:
        return _pct(getattr(point, field).get(key, 0.0), point.value)

    for item in slices:
        now = weight_at(latest, item.key)
        for days, attr in ((30, "weight_change_1m_pp"), (91, "weight_change_3m_pp")):
            target = latest.date - timedelta(days=days)
            if history[0].date > target:
                continue
            past = [p for p in history if p.date <= target][-1]
            setattr(item, attr, round(now - weight_at(past, item.key), 1))


def _history_notes(db: Session) -> list[str]:
    rows = db.execute(
        select(Holding.symbol, func.max(HoldingSnapshot.snapshot_date))
        .join(Holding, Holding.id == HoldingSnapshot.holding_id)
        .where(HoldingSnapshot.source == "estimated")
        .group_by(Holding.symbol)
    ).all()
    return [f"{symbol}: no market price data up to {last:%d %b}, valued at cost for those days" for symbol, last in rows]


def build_ai_view(db: Session, *, ensure: bool = True, reclassify: bool = False) -> StocksAIViewResponse:
    rebuilt = ensure_history(db) if ensure else False

    all_holdings = list(db.scalars(select(Holding)).all())
    ledger_ids = set(db.scalars(select(InvestmentTransaction.investment_id).distinct()).all())
    relevant = [h for h in all_holdings if Decimal(h.quantity or 0) > 0 or h.id in ledger_ids]

    classification_error: str | None = None
    if ensure or reclassify:
        try:
            classify_holdings(db, relevant, force=reclassify)
        except ClassificationFailure as exc:
            classification_error = str(exc)

    cats = _categories(db, relevant)
    open_holdings = [h for h in relevant if Decimal(h.quantity or 0) > 0]

    today_rows = {
        row.holding_id: row
        for row in db.scalars(select(HoldingSnapshot).where(HoldingSnapshot.snapshot_date == date.today())).all()
    }
    items: list[tuple[Holding, float, float]] = []
    for holding in open_holdings:
        serialized = serialize_holding(holding)
        snap = today_rows.get(holding.id)
        # Ledger-based INR cost (each trade's own FX) when available.
        invested = float(snap.invested_inr) if snap is not None else float(serialized.invested_amount)
        items.append((holding, float(serialized.current_value), invested))

    total_value = sum(v for _, v, _ in items)
    total_invested = sum(i for _, _, i in items)
    total_pnl = total_value - total_invested

    holdings_out = sorted(
        (
            HoldingSlice(
                id=h.id,
                symbol=h.symbol,
                market_symbol=market_symbol(h),
                name=cats[h.id].name or h.company_name,
                instrument=_instrument(h, cats[h.id].name),
                asset_class=EXPOSURE_LABELS[cats[h.id].asset_class],
                sector=cats[h.id].sector,
                industry=cats[h.id].industry,
                market_cap=CAP_LABELS[cats[h.id].market_cap],
                style=STYLE_LABELS[cats[h.id].style],
                theme=cats[h.id].theme,
                rationale=cats[h.id].rationale,
                classified_by=cats[h.id].classified_by,  # type: ignore[arg-type]
                value=round(v, 2),
                invested=round(i, 2),
                pnl=round(v - i, 2),
                return_pct=_ret(v - i, i),
                weight_pct=_pct(v, total_value),
                pnl_contribution_pct=_pct(v - i, abs(total_pnl)) if total_pnl else None,
            )
            for h, v, i in items
        ),
        key=lambda x: x.value,
        reverse=True,
    )

    equity = [(h, v, i) for h, v, i in items if cats[h.id].asset_class in EQUITY_CLASSES]
    equity_total = sum(v for _, v, _ in equity)

    exposures = _group([(EXPOSURE_LABELS[cats[h.id].asset_class], h.symbol, v, i) for h, v, i in items], total_value, total_value)
    instruments = _group([(_instrument(h, cats[h.id].name), h.symbol, v, i) for h, v, i in items], total_value, total_value)
    sectors = _group([(cats[h.id].sector, h.symbol, v, i) for h, v, i in equity], total_value, equity_total)
    market_caps = _group([(CAP_LABELS[cats[h.id].market_cap], h.symbol, v, i) for h, v, i in equity], total_value, equity_total)
    styles = _group([(STYLE_LABELS[cats[h.id].style], h.symbol, v, i) for h, v, i in equity], total_value, equity_total)

    history = _history(db, cats)
    _apply_drift(exposures, history, "exposures")
    _apply_drift(sectors, history, "sectors")

    return StocksAIViewResponse(
        as_of=datetime.now(timezone.utc),
        total_value=round(total_value, 2),
        total_invested=round(total_invested, 2),
        total_pnl=round(total_pnl, 2),
        total_return_pct=_ret(total_pnl, total_invested),
        exposures=exposures,
        instruments=instruments,
        sectors=sectors,
        market_caps=market_caps,
        styles=styles,
        holdings=holdings_out,
        classification=ClassificationStatus(
            classified=sum(1 for h in open_holdings if cats[h.id].classified_by != "pending"),
            total=len(open_holdings),
            error=classification_error,
        ),
        concentration=_concentration(holdings_out, sectors),
        history=history,
        history_since=history[0].date if history else None,
        history_rebuilt=rebuilt,
        history_notes=_history_notes(db),
    )
