"""Day change from daily closes, without being fooled by days the provider is missing.

Yahoo sometimes has no daily close for a session (seen for NIFTY on 22 Dec 2026). Skipping
it compares today with an older day and can even flip the direction, so gaps are filled from
intraday data. If that isn't possible the change is left unknown rather than guessed.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any


@dataclass(frozen=True)
class LastChange:
    price: float
    previous: float | None
    market_date: date

    @property
    def change(self) -> float | None:
        return None if self.previous is None else self.price - self.previous

    @property
    def change_pct(self) -> float | None:
        return None if not self.previous else (self.price - self.previous) / self.previous * 100


def closes_by_day(frame: Any) -> dict[date, float]:
    """Last close of each day. Works for daily and intraday frames; days without a close are absent."""
    if frame is None or getattr(frame, "empty", True) or "Close" not in frame.columns:
        return {}
    return {ts.date(): float(close) for ts, close in frame["Close"].dropna().sort_index().items()}


def _weekday_between(start: date, end: date) -> bool:
    day = start + timedelta(days=1)
    while day < end:
        if day.weekday() < 5:
            return True
        day += timedelta(days=1)
    return False


def has_gap(daily: dict[date, float], latest_session: date | None = None) -> bool:
    """True when a weekday is missing just before the last close, or the latest session itself is."""
    if not daily:
        return False
    days = sorted(daily)
    if latest_session and days[-1] < latest_session:
        return True
    return len(days) > 1 and _weekday_between(days[-2], days[-1])


def last_change(
    daily: dict[date, float], intraday: dict[date, float] | None, latest_session: date | None = None
) -> LastChange | None:
    """Latest price against the session before it. `intraday` is only needed when has_gap() is true."""
    if not daily:
        return None
    closes = daily
    gap = has_gap(daily, latest_session)
    if gap and intraday:
        first = min(daily)
        closes = {**{day: close for day, close in intraday.items() if day > first}, **daily}
    days = sorted(closes)
    # With a gap and no intraday data, a holiday can't be told from a missing day.
    known = len(days) > 1 and not (gap and not intraday)
    return LastChange(
        price=closes[days[-1]], previous=closes[days[-2]] if known else None, market_date=days[-1]
    )
