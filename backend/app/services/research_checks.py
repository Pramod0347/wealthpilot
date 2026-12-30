"""Checks on AI-written research: are its numbers in the data, and what changed since last time?"""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Any

_MONTHS = {m: i for i, m in enumerate(("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), 1)}
_MONTH = r"(?P<month>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?"
_DATES = (
    re.compile(rf"\b(?P<day>\d{{1,2}})(?:st|nd|rd|th)?\s+{_MONTH}(?:,?\s+(?P<year>\d{{4}}))?\b", re.IGNORECASE),
    re.compile(rf"\b{_MONTH}\s+(?P<year>\d{{4}})\b", re.IGNORECASE),
    re.compile(rf"\b{_MONTH}\s+(?P<day>\d{{1,2}})(?:,?\s+(?P<year>\d{{4}}))?\b", re.IGNORECASE),
    re.compile(r"\b(?P<year>\d{4})-(?P<monthno>\d{2})-(?P<day>\d{2})\b"),
)
# Names of measures and indices, not claims: "200-day average", "NIFTY 50", "5G".
_NAMES = re.compile(
    r"\b(?:20|50|100|200)[- ]?(?:day|dma|sma|d)\b|\b52[- ]?(?:week|w)\b|\b(?:1|one)[- ]year\b|\b12[- ]month\b|"
    r"\brsi[- (]*14\)?|\b(?:nifty|nasdaq|sensex|bse|next)\s+\d+\b|\b[45]G\b",
    re.IGNORECASE,
)
_PERIOD = re.compile(r"\b(?:(Q[1-4]|H[12]|9M)\s*)?FY\s?'?(\d{4}|\d{2})\b|\b(Q[1-4]|H[12]|9M)\b", re.IGNORECASE)
_RANGE = re.compile(r"(\d[\d,.]*)\s*(-|–|to)\s*(?=\d[\d,.]*\s*(?:%|per\s?cent|pct))", re.IGNORECASE)
_NUMBER = re.compile(
    r"(?<![A-Za-z\d.])(?P<digits>\d[\d,]*(?:\.\d+)?)\s*"
    r"(?P<unit>(?:lakh\s+crore|lakh\s+cr|crores?|cr|lakhs?|trillion|tn|billion|bn|million|mn|k)\b)?\s*"
    r"(?P<pct>%|per\s?cent\b|percent\b|pct\b|pc\b)?",
    re.IGNORECASE,
)
_UNITS = {"crore": 1e7, "crores": 1e7, "cr": 1e7, "lakh": 1e5, "lakhs": 1e5, "trillion": 1e12, "tn": 1e12,
          "billion": 1e9, "bn": 1e9, "million": 1e6, "mn": 1e6, "k": 1e3}
_SKIPPED_KEYS = {"id", "url", "symbol"}


def _unit_scale(unit: str | None) -> float:
    if not unit:
        return 1.0
    words = unit.lower().split()
    return 1e12 if len(words) == 2 else _UNITS[words[0]]


def _fiscal_labels(year: int, month: int) -> set[str]:
    """Names for an Indian quarter end: Sep 2026 is Q2 / H1 of FY27."""
    fiscal_year = year + 1 if month > 3 else year
    quarter = {6: "Q1", 9: "Q2", 12: "Q3", 3: "Q4"}.get(month)
    return {f"FY{fiscal_year % 100:02d}"} | ({quarter} if quarter else set())


class NumberChecker:
    """Accepts text only when every figure in it can be found in the supplied data."""

    def __init__(self, evidence: Any) -> None:
        self._percentages: set[float] = set()
        self._values: set[float] = set()
        self._dates: set[tuple[int, int, int]] = set()
        self._periods: set[str] = set()
        self._collect(evidence, key="", in_crore=False)

    # ── Reading the evidence ──
    def _collect(self, node: Any, *, key: str, in_crore: bool) -> None:
        if isinstance(node, dict):
            for child_key, value in node.items():
                if child_key not in _SKIPPED_KEYS:
                    self._collect(value, key=child_key, in_crore=in_crore)
        elif isinstance(node, list):
            for value in node:
                self._collect(value, key=key, in_crore=in_crore or key.endswith("rs_crore"))
        elif isinstance(node, str):
            self._read_text(node)
        elif isinstance(node, (int, float)) and not isinstance(node, bool):
            if key.endswith("_pct"):
                self._percentages.add(abs(float(node)))
            else:
                self._values.add(abs(float(node)) * (1e7 if in_crore else 1))

    def _read_text(self, text: str) -> None:
        rest, dates = _take_dates(text)
        for year, month, day in dates:
            self._dates.add((year, month, day))
            if year and not day:
                self._periods |= _fiscal_labels(year, month)
        rest, periods = _take_periods(_NAMES.sub(" ", rest))
        self._periods |= periods
        for value, _, is_pct in _numbers(rest):
            (self._percentages if is_pct else self._values).add(value)

    # ── Checking a sentence ──
    def ok(self, text: str) -> bool:
        rest, dates = _take_dates(text)
        if not all(self._date_known(*found) for found in dates):
            return False
        rest, periods = _take_periods(_NAMES.sub(" ", rest))
        if not periods <= self._periods:
            return False
        years = {year for year, _, _ in self._dates if year}
        for value, tolerance, is_pct in _numbers(rest):
            if not is_pct and value in years:
                continue
            known = self._percentages if is_pct else self._values
            if not any(abs(value - other) <= tolerance for other in known):
                return False
        return True

    def _date_known(self, year: int, month: int, day: int) -> bool:
        """Parts the text leaves out aren't compared."""
        return any(
            month == m and (not year or not y or year == y) and (not day or day == d) for y, m, d in self._dates
        )


def _take_dates(text: str) -> tuple[str, list[tuple[int, int, int]]]:
    found: list[tuple[int, int, int]] = []

    def take(match: re.Match[str]) -> str:
        parts = match.groupdict()
        month = int(parts["monthno"]) if parts.get("monthno") else _MONTHS[parts["month"][:3].lower()]
        found.append((int(parts.get("year") or 0), month, int(parts.get("day") or 0)))
        return " "

    for pattern in _DATES:
        text = pattern.sub(take, text)
    return text, found


def _take_periods(text: str) -> tuple[str, set[str]]:
    found: set[str] = set()

    def take(match: re.Match[str]) -> str:
        for part in (match.group(1), match.group(3)):
            if part:
                found.add(part.upper())
        if match.group(2):
            found.add(f"FY{match.group(2)[-2:]}")
        return " "

    return _PERIOD.sub(take, text), found


def _numbers(text: str) -> list[tuple[float, float, bool]]:
    """(value, rounding tolerance, is a percentage) for each figure in the text."""
    text = _RANGE.sub(r"\1% \2 ", text)
    results = []
    for match in _NUMBER.finditer(text):
        digits = match["digits"].replace(",", "")
        scale = _unit_scale(match["unit"])
        value = float(digits) * scale
        decimals = len(digits.split(".")[1]) if "." in digits else 0
        tolerance = 0.5 * 10**-decimals * scale
        if not decimals:
            # "about 1,00,000" may stand for 99,800, but never for something over 1% away.
            zeros = len(digits) - len(digits.rstrip("0"))
            tolerance = max(tolerance, min(0.5 * 10**zeros * scale, 0.01 * value))
        results.append((value, tolerance * (1 + 1e-9) + 1e-9, bool(match["pct"])))
    return results


# ── What changed since the last report ───────────────────────────────────────


def _title_key(title: str) -> str:
    return re.sub(r"\W+", " ", title.lower()).strip()


def _period_date(label: str | None) -> date | None:
    try:
        return datetime.strptime(label or "", "%b %Y").date()
    except ValueError:
        return None


def changes_since(previous: dict[str, Any], current: dict[str, Any]) -> list[str]:
    """Plain comparison of two reports' facts: stance, target_mean, results_to, risk_rating,
    headline_titles. Anything an older report didn't record is skipped."""
    changes: list[str] = []

    def both(key: str) -> tuple[Any, Any] | None:
        old, new = previous.get(key), current.get(key)
        return (old, new) if old is not None and new is not None else None

    if (pair := both("stance")) and pair[0] != pair[1]:
        changes.append(f"View changed: {pair[0].title()} → {pair[1].title()}")
    if (pair := both("target_mean")) and round(pair[0]) != round(pair[1]):
        changes.append(f"Average analyst target: ₹{pair[0]:,.0f} → ₹{pair[1]:,.0f}")
    old_period, new_period = _period_date(previous.get("results_to")), _period_date(current.get("results_to"))
    if old_period and new_period and new_period > old_period:
        changes.append(f"New results: {current['results_to']} quarter")
    if (pair := both("risk_rating")) and pair[0] != pair[1]:
        changes.append(f"Risk rating: {pair[0]} → {pair[1]}")
    if (pair := both("headline_titles")) is not None:
        seen = {_title_key(title) for title in pair[0]}
        fresh = [title for title in pair[1] if _title_key(title) not in seen]
        if fresh:
            changes.append(f"{len(fresh)} new headline{'s' if len(fresh) > 1 else ''}")
    return changes
