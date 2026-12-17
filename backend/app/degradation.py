from collections import Counter
from datetime import date, timedelta
from typing import Literal

from pydantic import BaseModel

from .metrics import median_p95, totals
from .models import Record

WINDOW = 7
MIN_DAYS = 5
ERROR_LIMITS = (0.20, 50)
LATENCY_LIMITS = (50, 30)


class Change(BaseModel):
    baseline: float | None
    recent: float | None
    days: tuple[int, int]
    delta: float | None = None
    percent: float | None = None
    triggered: bool = False


class Assessment(BaseModel):
    status: Literal["critical", "warning", "stable", "insufficient"]
    error: Change
    latency: Change


def compare(values, counts, limits=None) -> Change:
    before, after = values
    result = Change(baseline=before, recent=after, days=counts)
    if min(counts) < MIN_DAYS or before is None or after is None:
        return result
    result.delta = round(after - before, 10)
    result.percent = round(100 * (after - before) / before, 8) if before else None
    if limits:
        absolute, relative = limits
        result.triggered = result.delta >= absolute and (
            result.percent is None or result.percent >= relative
        )
    return result


def windows(rows: list[Record], start: date, end: date) -> list[list[Record]]:
    """Compare only calendar windows entirely inside the selected dates."""
    if (end - start).days + 1 < 2 * WINDOW:
        return [[], []]
    split = end - timedelta(days=WINDOW - 1)
    first = split - timedelta(days=WINDOW)
    return [[r for r in rows if first <= r.date < split],
            [r for r in rows if split <= r.date <= end]]


def weekly_changes(rows: list[Record], names: list[str], start: date, end: date) -> dict[str, Change]:
    """Compare observed weekly KPIs only when every selected service has enough data."""
    periods = windows(rows, start, end)
    if not all(periods):
        return {}
    summaries = [totals(week) for week in periods]
    result = {}
    # Coverage varies by metric even though the weekly totals are shared.
    for metric, coverage in {
        "requests": [Counter(r.service for r in week) for week in periods],
        "error_rate": [Counter(r.service for r in week if r.requests) for week in periods],
        "cost_usd": [Counter(r.service for r in week if r.cost_usd is not None) for week in periods],
    }.items():
        if any(counts[name] < MIN_DAYS for counts in coverage for name in names):
            continue
        values = [getattr(summary, metric) for summary in summaries]
        result[metric] = compare(values, [counts.total() for counts in coverage])
    return result


def assess(rows: list[Record], start: date, end: date) -> Assessment:
    periods = windows(rows, start, end)

    errors = compare([totals(p).error_rate for p in periods],
                     [sum(r.requests > 0 for r in p) for p in periods], ERROR_LIMITS)
    latency = compare([median_p95(p) for p in periods],
                      [sum(r.p95_ms is not None for r in p) for p in periods], LATENCY_LIMITS)
    hits = errors.triggered + latency.triggered
    if hits:
        status = "critical" if hits == 2 else "warning"
    else:
        status = "insufficient" if None in (errors.delta, latency.delta) else "stable"
    return Assessment(status=status, error=errors, latency=latency)
