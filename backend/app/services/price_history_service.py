"""
Price history service: fetches OHLCV history from yfinance or MFAPI for charting.
"""
from __future__ import annotations

from datetime import date, timedelta

from .market_price_service import _load_yfinance


class PriceHistoryError(Exception):
    pass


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


def fetch_price_history(
    exchange_symbol: str,
    range_key: str = "1Y",
) -> list[dict]:
    """
    Returns a list of OHLCV dicts:
        {"time": "YYYY-MM-DD", "open": f, "high": f, "low": f, "close": f, "volume": f}
    Raises PriceHistoryError if data is unavailable.
    """
    period = PERIOD_MAP.get(range_key.upper(), "1y")
    interval = INTERVAL_MAP.get(range_key.upper(), "1d")

    yf = _load_yfinance()
    ticker = yf.Ticker(exchange_symbol)

    try:
        hist = ticker.history(period=period, interval=interval, auto_adjust=True)
    except Exception as exc:
        raise PriceHistoryError(f"Failed to fetch history for {exchange_symbol}: {exc}") from exc

    if hist is None or hist.empty:
        raise PriceHistoryError(f"No price history data available for {exchange_symbol}")

    rows: list[dict] = []
    for ts, row in hist.iterrows():
        try:
            # Handle both Timestamp (for intraday) and date-like index
            if hasattr(ts, "date"):
                day_str = ts.date().isoformat()
            else:
                day_str = str(ts)[:10]

            close_val = float(row.get("Close", row.get("close", 0)) or 0)
            open_val = float(row.get("Open", row.get("open", close_val)) or close_val)
            high_val = float(row.get("High", row.get("high", close_val)) or close_val)
            low_val = float(row.get("Low", row.get("low", close_val)) or close_val)
            vol_val = float(row.get("Volume", row.get("volume", 0)) or 0)

            if close_val <= 0:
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
        raise PriceHistoryError(f"Price history data was empty after processing for {exchange_symbol}")

    # Deduplicate by date (keep last) and sort ascending
    seen: dict[str, dict] = {}
    for r in rows:
        seen[r["time"]] = r
    rows = sorted(seen.values(), key=lambda r: r["time"])

    return rows


def fetch_mf_nav_history(scheme_code: str, range_key: str = "1Y") -> list[dict]:
    """
    Fetches NAV history for Indian mutual funds from MFAPI (free, no auth).
    Returns a list of {"time": "YYYY-MM-DD", "value": float} for area charts.
    """
    import json
    import urllib.request

    clean_code = scheme_code.strip()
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
            nav = float(entry["nav"])
            if nav <= 0:
                continue
            rows.append({"time": parsed_date.isoformat(), "value": round(nav, 4)})
        except Exception:
            continue

    rows.sort(key=lambda r: r["time"])
    return rows

