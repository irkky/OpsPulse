from collections import defaultdict
from datetime import date, timedelta

from .models import Dataset, Finding, Record


def calendar(start: date, end: date):
    for offset in range((end - start).days + 1):
        yield start + timedelta(days=offset)


def prepare(records: list[Record], demo: bool = False) -> Dataset:
    """Resolve exact duplicates first, then collisions at the service-day grain."""
    if not records:
        raise ValueError("Expected at least one observation")
    groups = defaultdict(list)
    findings = []
    clean = []
    seen = set()
    for row in records:
        name = row.service.strip().casefold()
        if row in seen:
            findings.append(Finding(date=row.date, service=name, issue="duplicate",
                                    action="Exact duplicate excluded"))
            continue
        seen.add(row)
        groups[name, row.date].append(row)

    for (name, day), candidates in groups.items():
        def flag(issue: str, action: str):
            findings.append(Finding(date=day, service=name, issue=issue, action=action))

        if len(candidates) == 1:
            row = candidates[0]
        else:
            canonical = [r for r in candidates if r.service == name]
            row = canonical[0] if len(canonical) == 1 else None
            for other in candidates:
                if other is not row:
                    flag("conflict", f"Conflicting {other.service} record quarantined")
            if row is None:
                continue
        if row.service != name:
            flag("name", f"Normalized {row.service} to {name}")
        if row.p95_ms is None:
            flag("latency", "Missing P95 left blank")
        cost = row.cost_usd
        if cost is None:
            flag("cost", "Missing cost left blank")
        elif cost < 0:
            flag("cost", "Unverified negative cost excluded")
            cost = None
        clean.append(row.model_copy(update={"service": name, "cost_usd": cost}))

    if not clean:
        raise ValueError("No unambiguous observations")
    names = sorted({name for name, _ in groups})
    days = [r.date for r in records]
    start, end = min(days), max(days)
    observed = {(r.service, r.date) for r in clean}
    for day in calendar(start, end):
        for name in names:
            if (name, day) not in observed:
                findings.append(Finding(date=day, service=name, issue="gap",
                                        action="No usable observation for this day"))
    return Dataset(tuple(sorted(clean, key=lambda r: r.date)),
                   tuple(sorted(findings, key=lambda f: f.date)), tuple(names), start, end, demo)
