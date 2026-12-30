from __future__ import annotations

from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class DayChangeItem(BaseModel):
    symbol: str
    name: str
    change_amount: Decimal
    change_pct: Decimal
    market_date: date


class DayChangeResponse(BaseModel):
    """Amounts are in INR. `missing` lists holdings with no reliable previous close."""

    change_amount: Decimal | None = None
    change_pct: Decimal | None = None
    market_date: date | None = None
    items: list[DayChangeItem]
    missing: list[str]
