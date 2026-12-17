from decimal import Decimal
from statistics import median

from pydantic import BaseModel

from .models import Record


class Totals(BaseModel):
    requests: int | None
    errors: int | None
    error_rate: float | None
    cost_usd: float | None
    observations: int
    costs: int


def error_rate(rows: list[Record]) -> float | None:
    requests = sum(r.requests for r in rows)
    return 100 * sum(r.errors for r in rows) / requests if requests else None


def median_p95(rows: list[Record]) -> float | None:
    values = [r.p95_ms for r in rows if r.p95_ms is not None]
    return median(values) if values else None


def totals(rows: list[Record]) -> Totals:
    costs = [r.cost_usd for r in rows if r.cost_usd is not None]
    return Totals(requests=sum(r.requests for r in rows) if rows else None,
                  errors=sum(r.errors for r in rows) if rows else None,
                  error_rate=error_rate(rows),
                  cost_usd=sum(costs, Decimal(0)) if costs else None,
                  observations=len(rows), costs=len(costs))
