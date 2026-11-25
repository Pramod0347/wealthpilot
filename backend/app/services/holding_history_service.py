"""Per-holding daily history, rebuilt from the transaction ledger + historical prices.

For every holding we replay its BUY/SELL ledger day by day (quantity and INR cost
basis, using each trade's own FX rate) and value the position with that day's
close (Yahoo for stocks/ETFs, MFAPI NAV for mutual funds). Weekends/holidays carry
the last close forward. Today's row is always the live price on `holdings`.

Rebuild triggers (see `ensure_history`):
  * a holding has ledger rows but no history yet (new holding, or its ledger was
    edited, which deletes its rows via `invalidate_holding_history`);
  * the newest backfilled day is older than the last completed weekday.
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models.holding import Holding
from app.models.holding_snapshot import HoldingSnapshot
from app.models.investment_transaction import InvestmentTransaction
from app.services.holdings_service import _effective_fx_rate, resolve_price_history_symbol
from app.services.price_history_service import fetch_mf_nav_history, fetch_price_history

logger = logging.getLogger(__name__)

ZERO = Decimal("0")
USD_INR_SYMBOL = "INR=X"
MIN_SANE_USD_INR = Decimal("10")  # stored rates below this are data-entry junk (e.g. 0.01)
FETCH_WORKERS = 6
RETRY_COOLDOWN = timedelta(hours=6)

# holding_id -> when we last tried to rebuild it (avoids refetching symbols with no history).
_LAST_ATTEMPT: dict[int, datetime] = {}


@dataclass(frozen=True)
class _Trade:
    day: date
    side: str
    quantity: Decimal
    price: Decimal
    fees: Decimal
    fx: Decimal | None  # INR per unit of native currency, None = unknown


def _today() -> date:
    return date.today()


def last_completed_weekday(today: date) -> date:
    day = today - timedelta(days=1)
    while day.weekday() >= 5:
        day -= timedelta(days=1)
    return day


def _range_key_for(start: date, today: date) -> str:
    days = (today - start).days + 7
    if days <= 180:
        return "6M"
    if days <= 365:
        return "1Y"
    if days <= 365 * 3:
        return "3Y"
    return "5Y"


def _series(rows: list[dict], value_key: str) -> dict[date, Decimal]:
    out: dict[date, Decimal] = {}
    for row in rows:
        try:
            out[date.fromisoformat(str(row["time"])[:10])] = Decimal(str(row[value_key]))
        except Exception:
            continue
    return out


def _fetch_prices(holding: Holding, range_key: str) -> dict[date, Decimal]:
    symbol = resolve_price_history_symbol(holding)
    try:
        if holding.asset_type == "mutual_fund":
            return _series(fetch_mf_nav_history(symbol, range_key), "value")
        return _series(fetch_price_history(symbol, range_key), "close")
    except Exception as exc:  # provider down / unknown symbol
        logger.warning("History fetch failed for %s (%s): %s", holding.symbol, symbol, exc)
        return {}


def _fetch_usd_inr(range_key: str) -> dict[date, Decimal]:
    try:
        return _series(fetch_price_history(USD_INR_SYMBOL, range_key), "close")
    except Exception as exc:
        logger.warning("USD/INR history fetch failed: %s", exc)
        return {}


def _as_of(series: dict[date, Decimal], sorted_days: list[date], day: date) -> Decimal | None:
    """Latest value on or before `day` (carry-forward)."""
    import bisect

    index = bisect.bisect_right(sorted_days, day) - 1
    return series[sorted_days[index]] if index >= 0 else None


def _trades(db: Session, holding_id: int) -> list[_Trade]:
    rows = db.scalars(
        select(InvestmentTransaction)
        .where(InvestmentTransaction.investment_id == holding_id)
        .order_by(InvestmentTransaction.transaction_date, InvestmentTransaction.id)
    ).all()
    return [
        _Trade(
            day=row.transaction_date,
            side=row.transaction_type,
            quantity=Decimal(row.quantity),
            price=Decimal(row.price_per_unit),
            fees=Decimal(row.fees or 0) + Decimal(row.taxes or 0),
            fx=Decimal(row.exchange_rate) if row.exchange_rate is not None else None,
        )
        for row in rows
    ]


def _trade_fx(holding: Holding, trade: _Trade, usd_inr: dict[date, Decimal], usd_days: list[date]) -> Decimal:
    if holding.country != "US":
        return Decimal("1")
    if trade.fx is not None and trade.fx >= MIN_SANE_USD_INR:
        return trade.fx
    return _as_of(usd_inr, usd_days, trade.day) or _effective_fx_rate(holding)


def build_rows(
    holding: Holding,
    trades: list[_Trade],
    prices: dict[date, Decimal],
    usd_inr: dict[date, Decimal],
    today: date,
) -> list[dict]:
    """Pure function: one dict per weekday the position was open, up to and including today."""
    if not trades:
        return []
    price_days = sorted(prices)
    usd_days = sorted(usd_inr)
    is_us = holding.country == "US"

    rows: list[dict] = []
    quantity = ZERO
    cost_inr = ZERO
    cost_native = ZERO  # used to value the position at cost on days the provider has no price
    trade_index = 0
    day = trades[0].day
    while day <= today:
        while trade_index < len(trades) and trades[trade_index].day <= day:
            trade = trades[trade_index]
            fx = _trade_fx(holding, trade, usd_inr, usd_days)
            if trade.side == "BUY":
                cost_inr += (trade.quantity * trade.price + trade.fees) * fx
                cost_native += trade.quantity * trade.price + trade.fees
                quantity += trade.quantity
            elif quantity > 0:
                sold = min(trade.quantity, quantity)
                cost_inr -= cost_inr * (sold / quantity)
                cost_native -= cost_native * (sold / quantity)
                quantity -= sold
                if quantity == ZERO:
                    cost_inr = ZERO
                    cost_native = ZERO
            trade_index += 1

        is_today = day == today
        if quantity > 0 and (day.weekday() < 5 or is_today):
            source = "live" if is_today else "backfill"
            if is_today:
                price = Decimal(holding.current_price or 0)
                fx_now = _effective_fx_rate(holding) if is_us else Decimal("1")
            else:
                price = _as_of(prices, price_days, day)
                if price is None and price_days:  # before the provider's first data point
                    price = (cost_native / quantity).quantize(Decimal("0.0001"))
                    source = "estimated"
                fx_now = (_as_of(usd_inr, usd_days, day) or _effective_fx_rate(holding)) if is_us else Decimal("1")
            if price is not None and price > 0:
                rows.append(
                    {
                        "holding_id": holding.id,
                        "snapshot_date": day,
                        "quantity": quantity,
                        "price": price,
                        "fx_rate_to_inr": fx_now,
                        "invested_inr": cost_inr.quantize(Decimal("0.01")),
                        "value_inr": (quantity * price * fx_now).quantize(Decimal("0.01")),
                        "source": source,
                    }
                )
        day += timedelta(days=1)
    return rows


def rebuild_history(db: Session, holding_ids: list[int] | None = None) -> int:
    """Recompute history for the given holdings (default: all with a ledger). Returns rows written."""
    query = select(Holding).where(Holding.id.in_(select(InvestmentTransaction.investment_id).distinct()))
    if holding_ids is not None:
        if not holding_ids:
            return 0
        query = query.where(Holding.id.in_(holding_ids))
    holdings = list(db.scalars(query).all())
    if not holdings:
        return 0

    today = _today()
    trades = {holding.id: _trades(db, holding.id) for holding in holdings}
    earliest = min(t[0].day for t in trades.values() if t)
    range_key = _range_key_for(earliest, today)

    with ThreadPoolExecutor(max_workers=FETCH_WORKERS) as pool:
        price_futures = {holding.id: pool.submit(_fetch_prices, holding, range_key) for holding in holdings}
        usd_future = pool.submit(_fetch_usd_inr, range_key) if any(h.country == "US" for h in holdings) else None
        prices = {holding_id: future.result() for holding_id, future in price_futures.items()}
        usd_inr = usd_future.result() if usd_future else {}

    now = datetime.now(timezone.utc)
    written = 0
    for holding in holdings:
        _LAST_ATTEMPT[holding.id] = now
        if not prices[holding.id] and holding.current_price:
            logger.info("No price history for %s; keeping today's live row only", holding.symbol)
        rows = build_rows(holding, trades[holding.id], prices[holding.id], usd_inr, today)
        if not prices[holding.id]:
            rows = [row for row in rows if row["source"] == "live"]
        db.execute(delete(HoldingSnapshot).where(HoldingSnapshot.holding_id == holding.id))
        if rows:
            db.bulk_insert_mappings(HoldingSnapshot, rows)
        written += len(rows)
    db.commit()
    logger.info("Rebuilt holding history: %s holdings, %s rows", len(holdings), written)
    return written


def invalidate_holding_history(db: Session, holding_id: int) -> None:
    """Call after a ledger edit: the holding's history is rebuilt on next read."""
    db.execute(delete(HoldingSnapshot).where(HoldingSnapshot.holding_id == holding_id))
    db.commit()


def upsert_today_holding_snapshots(db: Session) -> None:
    """Write today's live row for every open position (cheap, no network)."""
    today = _today()
    holdings = db.scalars(select(Holding).where(Holding.quantity > 0)).all()
    existing = {
        row.holding_id: row
        for row in db.scalars(select(HoldingSnapshot).where(HoldingSnapshot.snapshot_date == today)).all()
    }
    for holding in holdings:
        fx = _effective_fx_rate(holding) if holding.country == "US" else Decimal("1")
        price = Decimal(holding.current_price or 0)
        quantity = Decimal(holding.quantity)
        previous = db.scalar(
            select(HoldingSnapshot)
            .where(HoldingSnapshot.holding_id == holding.id, HoldingSnapshot.snapshot_date < today)
            .order_by(HoldingSnapshot.snapshot_date.desc())
            .limit(1)
        )
        # Cost basis: carry the ledger-derived figure forward when quantity is unchanged.
        if previous is not None and Decimal(previous.quantity) == quantity:
            invested = Decimal(previous.invested_inr)
        else:
            invested = quantity * Decimal(holding.avg_buy_price or 0) * fx
        values = {
            "quantity": quantity,
            "price": price,
            "fx_rate_to_inr": fx,
            "invested_inr": invested.quantize(Decimal("0.01")),
            "value_inr": (quantity * price * fx).quantize(Decimal("0.01")),
            "source": "live",
        }
        row = existing.get(holding.id)
        if row is None:
            db.add(HoldingSnapshot(holding_id=holding.id, snapshot_date=today, **values))
        else:
            for key, value in values.items():
                setattr(row, key, value)
    db.commit()


def ensure_history(db: Session) -> bool:
    """Fill gaps lazily. Returns True if a rebuild ran."""
    today = _today()
    ledger_ids = set(db.scalars(select(InvestmentTransaction.investment_id).distinct()).all())
    if not ledger_ids:
        return False
    first_trade = dict(
        db.execute(
            select(InvestmentTransaction.investment_id, func.min(InvestmentTransaction.transaction_date))
            .group_by(InvestmentTransaction.investment_id)
        ).all()
    )
    backfilled = dict(
        db.execute(
            select(HoldingSnapshot.holding_id, func.max(HoldingSnapshot.snapshot_date))
            .where(HoldingSnapshot.source.in_(("backfill", "estimated")))
            .group_by(HoldingSnapshot.holding_id)
        ).all()
    )
    cutoff = last_completed_weekday(today)
    now = datetime.now(timezone.utc)
    missing = [
        hid
        for hid in ledger_ids
        if hid not in backfilled
        and first_trade.get(hid, today) <= cutoff
        and now - _LAST_ATTEMPT.get(hid, datetime.min.replace(tzinfo=timezone.utc)) > RETRY_COOLDOWN
    ]
    latest_backfill = max(backfilled.values(), default=None)
    open_ids = set(db.scalars(select(Holding.id).where(Holding.quantity > 0)).all())
    stale = latest_backfill is not None and latest_backfill < cutoff and bool(open_ids & set(backfilled))

    if stale:
        rebuild_history(db)
        return True
    if missing:
        rebuild_history(db, missing)
        upsert_today_holding_snapshots(db)
        return True
    upsert_today_holding_snapshots(db)
    return False
