"""How much the user's stocks and ETFs moved since the previous market close.

Snapshots can't answer this: they are only saved on days the app is opened, and they also
move when shares are bought. Here each holding's latest price is compared with the session
before it. Mutual funds are left out because their NAV arrives a day late.
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from threading import Lock

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.holding import Holding
from app.schemas.day_change import DayChangeItem, DayChangeResponse
from app.services.holdings_service import _effective_fx_rate, resolve_refresh_symbol
from app.services.market_price_service import _load_yfinance
from app.services.price_refresh_service import is_market_open
from app.services.quote_change import LastChange, closes_by_day, has_gap, last_change

logger = logging.getLogger(__name__)

OPEN_TTL = timedelta(minutes=1)
CLOSED_TTL = timedelta(minutes=15)
MAX_PARALLEL_FETCHES = 8
PAISE = Decimal("0.01")
ZERO = Decimal("0")

_cache: dict[str, tuple[datetime, LastChange | None]] = {}
_fetch_lock = Lock()


def _fetch_change(symbol: str) -> LastChange | None:
    ticker = _load_yfinance().Ticker(symbol)
    daily = closes_by_day(ticker.history(period="5d", interval="1d", auto_adjust=False))
    intraday = None
    if has_gap(daily):
        try:
            intraday = closes_by_day(ticker.history(period="5d", interval="15m", auto_adjust=False))
        except Exception:
            logger.warning("Intraday fill failed for %s", symbol)
    return last_change(daily, intraday)


def _safe_fetch(symbol: str) -> LastChange | None:
    try:
        return _fetch_change(symbol)
    except Exception as exc:
        logger.warning("Day change unavailable for %s: %s", symbol, exc)
        return None


def _load_changes(markets: dict[str, str], now: datetime) -> dict[str, LastChange | None]:
    """`markets` maps symbol to country. Only symbols past their cache time are fetched."""

    def is_stale(symbol: str) -> bool:
        cached = _cache.get(symbol)
        ttl = OPEN_TTL if is_market_open(markets[symbol], now) else CLOSED_TTL
        return cached is None or now - cached[0] >= ttl

    # One request fetches at a time; the others then find a warm cache.
    with _fetch_lock:
        stale = [symbol for symbol in markets if is_stale(symbol)]
        if stale:
            with ThreadPoolExecutor(max_workers=min(MAX_PARALLEL_FETCHES, len(stale))) as pool:
                for symbol, result in zip(stale, pool.map(_safe_fetch, stale)):
                    previous = _cache.get(symbol)
                    # A failed fetch keeps the last known answer.
                    _cache[symbol] = (now, result or (previous[1] if previous else None))
    return {symbol: _cache[symbol][1] for symbol in markets}


def get_day_change(db: Session, now: datetime | None = None) -> DayChangeResponse:
    now = now or datetime.now(timezone.utc)
    holdings = db.scalars(
        select(Holding).where(
            Holding.quantity > 0, Holding.price_source != "manual", Holding.asset_type != "mutual_fund"
        )
    ).all()
    positions = [
        (h.symbol, h.company_name, h.country, Decimal(h.quantity) * _effective_fx_rate(h), resolve_refresh_symbol(h))
        for h in holdings
    ]
    positions = [position for position in positions if not position[4].isdigit()]
    # Don't hold a database connection during the network calls.
    db.rollback()

    changes = _load_changes({symbol: country for _, _, country, _, symbol in positions}, now)
    items: list[DayChangeItem] = []
    missing: list[str] = []
    before = ZERO
    for name, company, _, units, symbol in positions:
        latest = changes[symbol]
        if latest is None or not latest.previous:
            missing.append(name)
            continue
        change = units * (Decimal(str(latest.price)) - Decimal(str(latest.previous)))
        before += units * Decimal(str(latest.previous))
        items.append(
            DayChangeItem(
                symbol=name,
                name=company,
                change_amount=change.quantize(PAISE),
                change_pct=Decimal(str(latest.change_pct)).quantize(PAISE),
                market_date=latest.market_date,
            )
        )
    items.sort(key=lambda item: abs(item.change_amount), reverse=True)
    total = sum((item.change_amount for item in items), ZERO)
    return DayChangeResponse(
        change_amount=total if items else None,
        change_pct=(total / before * 100).quantize(PAISE) if before > 0 else None,
        market_date=max((item.market_date for item in items), default=None),
        items=items,
        missing=missing,
    )
