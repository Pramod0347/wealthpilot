"""Indian Standard Time helpers. The app stores UTC; anything labelled IST must go through here."""

from __future__ import annotations

from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")


def to_ist(value: datetime) -> datetime:
    """Naive datetimes are UTC (SQLite returns them that way)."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(IST)


def format_ist(value: datetime) -> str:
    return to_ist(value).strftime("%d %b %Y, %I:%M %p IST")


def ist_day(value: datetime) -> date:
    return to_ist(value).date()
