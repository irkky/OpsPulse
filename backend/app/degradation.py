from datetime import date, timedelta
from typing import Literal

from pydantic import BaseModel

from .metrics import error_rate, median_p95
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


def compare(values, counts, limits) -> Change:
    before, after = values
    result = Change(baseline=before, recent=after, days=counts)
    if min(counts) < MIN_DAYS or before is None or after is None:
        return result
    absolute, relative = limits
    result.delta = round(after - before, 10)
    result.percent = round(100 * result.delta / before, 8) if before else None
    result.triggered = result.delta >= absolute and (
        result.percent is None or result.percent >= relative
    )
    return result


def assess(rows: list[Record], start: date, end: date) -> Assessment:
    """Compare only calendar windows entirely inside the selected dates."""
    periods = [[], []]
    if (end - start).days + 1 >= 2 * WINDOW:
        split = end - timedelta(days=WINDOW - 1)
        for row in rows:
            if split - timedelta(days=WINDOW) <= row.date <= end:
                periods[int(row.date >= split)].append(row)

    errors = compare([error_rate(p) for p in periods],
                     [sum(r.requests > 0 for r in p) for p in periods], ERROR_LIMITS)
    latency = compare([median_p95(p) for p in periods],
                      [sum(r.p95_ms is not None for r in p) for p in periods], LATENCY_LIMITS)
    hits = errors.triggered + latency.triggered
    if hits:
        status = "critical" if hits == 2 else "warning"
    else:
        status = "insufficient" if None in (errors.delta, latency.delta) else "stable"
    return Assessment(status=status, error=errors, latency=latency)
