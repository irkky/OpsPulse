from collections import defaultdict
from datetime import date as Date
from decimal import Decimal

from pydantic import BaseModel

from .degradation import Assessment, assess
from .metrics import Totals, median_p95, totals
from .models import Dataset, Finding
from .preprocessing import calendar


class Metadata(BaseModel):
    start: Date
    end: Date
    demo: bool
    services: tuple[str, ...]
    regions: list[str]


class Filters(BaseModel):
    start_date: Date
    end_date: Date
    service: list[str]
    search: str


class Day(Totals):
    date: Date


class Service(Totals):
    service: str
    region: str | None
    median_daily_p95_ms: float | None
    cost_per_1k: float | None
    assessment: Assessment


class Quality(BaseModel):
    expected: int
    findings: list[Finding]


class Dashboard(BaseModel):
    metadata: Metadata
    filters: Filters
    summary: Totals
    daily: list[Day]
    latency_series: dict[str, list[int | None]]
    services: list[Service]
    alerts: list[str]
    data_quality: Quality


def metadata(data: Dataset) -> Metadata:
    return Metadata(start=data.start, end=data.end, demo=data.demo,
                    services=data.names, regions=sorted({r.region for r in data.rows}))


def dashboard(data: Dataset, filters: Filters) -> Dashboard:
    start, end = filters.start_date, filters.end_date
    names = [name for name in data.names if name in (filters.service or data.names)
             and filters.search.casefold() in name]
    days = list(calendar(max(start, data.start), min(end, data.end))) if names else []
    rows = [r for r in data.rows if start <= r.date <= end and r.service in names]
    per_day = defaultdict(list)
    per_service = defaultdict(list)
    for row in rows:
        per_day[row.date].append(row)
        per_service[row.service].append(row)

    services = []
    latency = {}
    for name in names if days else []:
        group = per_service[name]
        series = {r.date: r.p95_ms for r in group}
        latency[name] = [series.get(day) for day in days]
        billed = [r for r in group if r.cost_usd is not None]
        volume = sum(r.requests for r in billed)
        spend = sum((r.cost_usd for r in billed), Decimal(0))
        services.append(Service(
            service=name, region=", ".join(sorted({r.region for r in group})) or None,
            **totals(group).model_dump(), median_daily_p95_ms=median_p95(group),
            cost_per_1k=spend * 1000 / volume if volume else None,
            assessment=assess(group, start, end),
        ))
    order = ["critical", "warning", "insufficient", "stable"]
    services.sort(key=lambda s: order.index(s.assessment.status))
    findings = [f for f in data.findings if start <= f.date <= end and f.service in names]
    return Dashboard(
        metadata=metadata(data), filters=filters, summary=totals(rows), services=services,
        daily=[Day(date=d, **totals(per_day[d]).model_dump()) for d in days],
        latency_series=latency,
        alerts=[s.service for s in services if s.assessment.status in ("critical", "warning")],
        data_quality=Quality(expected=len(days) * len(names), findings=findings),
    )
