"""Refresh stored holding prices from the market data providers."""
from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, time, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.holding import Holding
from app.schemas.holding import BulkPriceRefreshFailure, BulkPriceRefreshResponse
from app.services.holdings_service import (
    apply_known_ticker,
    mark_holding_refreshed,
    resolve_refresh_symbol,
)
from app.services.market_price_service import fetch_latest_market_price
from app.services.portfolio_snapshot_service import upsert_today_snapshot

logger = logging.getLogger(__name__)

MAX_PARALLEL_FETCHES = 8
# Outside trading hours (and for mutual funds, whose NAV is published once a
# day) a live poll only refetches prices older than this.
IDLE_REFRESH_INTERVAL = timedelta(hours=1)

# Regular session plus a short tail so the official closing price is captured.
# Exchange holidays are not modelled: polling then just returns the last close.
_MARKET_SESSIONS: dict[str, tuple[ZoneInfo, time, time]] = {
    "IN": (ZoneInfo("Asia/Kolkata"), time(9, 0), time(15, 45)),
    "US": (ZoneInfo("America/New_York"), time(9, 30), time(16, 15)),
}


def is_market_open(country: str | None, now: datetime) -> bool:
    zone, opens, closes = _MARKET_SESSIONS["US" if country == "US" else "IN"]
    local = now.astimezone(zone)
    return local.weekday() < 5 and opens <= local.time() < closes


def _trades_live(holding: Holding, now: datetime) -> bool:
    return holding.asset_type != "mutual_fund" and is_market_open(holding.country, now)


def _is_due(holding: Holding, now: datetime) -> bool:
    if _trades_live(holding, now) or holding.last_price_refreshed_at is None:
        return True
    refreshed_at = holding.last_price_refreshed_at
    if refreshed_at.tzinfo is None:
        refreshed_at = refreshed_at.replace(tzinfo=timezone.utc)
    return now - refreshed_at >= IDLE_REFRESH_INTERVAL


def _fetch(symbol: str) -> Decimal | Exception:
    try:
        return fetch_latest_market_price(symbol)
    except Exception as exc:
        return exc


def refresh_holding_prices(
    db: Session,
    *,
    live_only: bool = False,
    now: datetime | None = None,
) -> BulkPriceRefreshResponse:
    """Refresh every open, automatically priced holding.

    Manually priced holdings are never touched. With ``live_only`` the call is
    cheap enough to poll: it skips holdings whose price cannot have changed.
    """
    now = now or datetime.now(timezone.utc)
    # Exited positions are valued from their ledger, not live prices, so skip them.
    holdings = db.scalars(
        select(Holding).where(Holding.quantity > 0, Holding.price_source != "manual")
    ).all()
    for holding in holdings:
        apply_known_ticker(holding)

    market_open = any(_trades_live(holding, now) for holding in holdings)
    targets = {
        holding.id: resolve_refresh_symbol(holding)
        for holding in holdings
        if not live_only or _is_due(holding, now)
    }
    # End the transaction so no connection is held during the network calls.
    db.commit()

    symbols = sorted(set(targets.values()))
    results: dict[str, Decimal | Exception] = {}
    if symbols:
        with ThreadPoolExecutor(max_workers=min(MAX_PARALLEL_FETCHES, len(symbols))) as pool:
            results = dict(zip(symbols, pool.map(_fetch, symbols)))

    updated_count = 0
    failures: list[BulkPriceRefreshFailure] = []
    if targets:
        # Re-read under lock: the user may have edited a holding during the fetch.
        current = db.scalars(
            select(Holding)
            .where(Holding.id.in_(targets))
            .order_by(Holding.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        ).all()
        for holding in current:
            symbol = targets[holding.id]
            if holding.price_source == "manual" or resolve_refresh_symbol(holding) != symbol:
                continue
            result = results[symbol]
            if isinstance(result, Exception):
                failures.append(
                    BulkPriceRefreshFailure(
                        holding_id=holding.id,
                        symbol=holding.symbol,
                        reason=str(getattr(result, "detail", result)),
                    )
                )
                continue
            holding.current_price = result
            mark_holding_refreshed(holding)
            updated_count += 1
        db.commit()

    if updated_count:
        try:
            upsert_today_snapshot(db)
        except Exception:
            db.rollback()
            logger.exception("Could not update today's portfolio snapshot after a price refresh")

    return BulkPriceRefreshResponse(
        updated_count=updated_count,
        failed_count=len(failures),
        failures=failures,
        market_open=market_open,
    )
