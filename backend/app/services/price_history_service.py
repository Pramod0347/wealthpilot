"""
Price history service: fetches OHLCV history from yfinance or MFAPI for charting.
"""
from __future__ import annotations

import logging
import math
from datetime import date, datetime, timedelta, timezone

from .market_price_service import _load_yfinance, normalize_mf_scheme_code

logger = logging.getLogger(__name__)

class PriceHistoryError(Exception):
    pass


def _finite_float(value: object, fallback: float | None = None) -> float | None:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return fallback
    return parsed if math.isfinite(parsed) else fallback


PERIOD_MAP: dict[str, str] = {
    "1W": "7d",
    "1M": "1mo",
    "3M": "3mo",
    "6M": "6mo",
    "1Y": "1y",
    "3Y": "3y",
    "5Y": "5y",
    "ALL": "max",
}

INTERVAL_MAP: dict[str, str] = {
    "1W": "1h",
    "1M": "1d",
    "3M": "1d",
    "6M": "1d",
    "1Y": "1d",
    "3Y": "1wk",
    "5Y": "1wk",
    "ALL": "1mo",
}

# Production In-Memory Cache: key -> (timestamp, rows)
_PRICE_HISTORY_CACHE: dict[str, tuple[datetime, list[dict]]] = {}
PRICE_HISTORY_CACHE_TTL_SECONDS = 900  # 15 minutes


def fetch_price_history(
    exchange_symbol: str,
    range_key: str = "1Y",
) -> list[dict]:
    """
    Returns a list of OHLCV dicts:
        {"time": "YYYY-MM-DD", "open": f, "high": f, "low": f, "close": f, "volume": f}
    Uses an in-memory cache with 15-minute TTL to prevent external Yahoo Finance rate-limiting.
    """
    clean_sym = exchange_symbol.strip().upper()
    clean_range = range_key.strip().upper()
    cache_key = f"{clean_sym}:{clean_range}"
    now = datetime.now(timezone.utc)

    # 1. Return fresh cached history if available
    if cache_key in _PRICE_HISTORY_CACHE:
        cached_time, cached_rows = _PRICE_HISTORY_CACHE[cache_key]
        if (now - cached_time).total_seconds() < PRICE_HISTORY_CACHE_TTL_SECONDS:
            return cached_rows

    period = PERIOD_MAP.get(clean_range, "1y")
    interval = INTERVAL_MAP.get(clean_range, "1d")

    yf = _load_yfinance()
    ticker = yf.Ticker(clean_sym)

    try:
        hist = ticker.history(period=period, interval=interval, auto_adjust=True)
    except Exception as exc:
        # Fall back to stale cache if external provider fails
        if cache_key in _PRICE_HISTORY_CACHE:
            logger.warning(f"Yahoo Finance failed for {clean_sym}, serving stale cache: {exc}")
            return _PRICE_HISTORY_CACHE[cache_key][1]
        raise PriceHistoryError(f"Failed to fetch history for {clean_sym}: {exc}") from exc

    if hist is None or hist.empty:
        if cache_key in _PRICE_HISTORY_CACHE:
            return _PRICE_HISTORY_CACHE[cache_key][1]
        raise PriceHistoryError(f"No price history data available for {clean_sym}")

    rows: list[dict] = []
    for ts, row in hist.iterrows():
        try:
            # Handle both Timestamp (for intraday) and date-like index
            if hasattr(ts, "date"):
                day_str = ts.date().isoformat()
            else:
                day_str = str(ts)[:10]

            close_val = _finite_float(row.get("Close", row.get("close")))
            if close_val is None or close_val <= 0:
                continue

            open_val = _finite_float(row.get("Open", row.get("open")), close_val)
            high_val = _finite_float(row.get("High", row.get("high")), close_val)
            low_val = _finite_float(row.get("Low", row.get("low")), close_val)
            vol_val = _finite_float(row.get("Volume", row.get("volume")), 0)

            if open_val is None or high_val is None or low_val is None or vol_val is None:
                continue

            rows.append({
                "time": day_str,
                "open": round(open_val, 4),
                "high": round(high_val, 4),
                "low": round(low_val, 4),
                "close": round(close_val, 4),
                "volume": round(vol_val, 0),
            })
        except Exception:
            continue

    if not rows:
        if cache_key in _PRICE_HISTORY_CACHE:
            return _PRICE_HISTORY_CACHE[cache_key][1]
        raise PriceHistoryError(f"Price history data was empty after processing for {clean_sym}")

    # Deduplicate by date (keep last) and sort ascending
    seen: dict[str, dict] = {}
    for r in rows:
        seen[r["time"]] = r
    rows = sorted(seen.values(), key=lambda r: r["time"])

    # Cache processed rows
    _PRICE_HISTORY_CACHE[cache_key] = (now, rows)
    return rows


def fetch_mf_nav_history(scheme_code: str, range_key: str = "1Y") -> list[dict]:
    """
    Fetches NAV history for Indian mutual funds from MFAPI (free, no auth).
    Returns a list of {"time": "YYYY-MM-DD", "value": float} for area charts.
    """
    import json
    import urllib.request

    clean_code = normalize_mf_scheme_code(scheme_code)
    url = f"https://api.mfapi.in/mf/{clean_code}"

    try:
        req = urllib.request.Request(url, headers={"User-Agent": "WealthPilot/1.0"})
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        raise PriceHistoryError(f"Failed to fetch NAV history for scheme {scheme_code}: {exc}") from exc

    if payload.get("status") != "SUCCESS" or not payload.get("data"):
        raise PriceHistoryError(f"NAV history unavailable for scheme {scheme_code}")

    # mfapi returns newest-first: [{date, nav}, ...] where date is "DD-MM-YYYY"
    period_days_map = {
        "1W": 7, "1M": 30, "3M": 90, "6M": 180,
        "1Y": 365, "3Y": 365 * 3, "5Y": 365 * 5, "ALL": 99999,
    }
    cutoff_days = period_days_map.get(range_key.upper(), 365)
    cutoff_date = date.today() - timedelta(days=cutoff_days)

    rows: list[dict] = []
    for entry in payload["data"]:
        try:
            # Parse "DD-MM-YYYY" from mfapi
            d, m, y = entry["date"].split("-")
            parsed_date = date(int(y), int(m), int(d))
            if parsed_date < cutoff_date:
                continue
            nav = _finite_float(entry["nav"])
            if nav is None or nav <= 0:
                continue
            rows.append({"time": parsed_date.isoformat(), "value": round(nav, 4)})
        except Exception:
            continue

    rows.sort(key=lambda r: r["time"])
    return rows
