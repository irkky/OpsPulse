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


def median_p95(rows: list[Record]) -> float | None:
    values = [r.p95_ms for r in rows if r.p95_ms is not None]
    return median(values) if values else None


def totals(rows: list[Record]) -> Totals:
    requests = sum(r.requests for r in rows)
    errors = sum(r.errors for r in rows)
    costs = [r.cost_usd for r in rows if r.cost_usd is not None]
    return Totals(
        requests=requests if rows else None,
        errors=errors if rows else None,
        error_rate=100 * errors / requests if requests else None,
        cost_usd=sum(costs, Decimal(0)) if costs else None,
        observations=len(rows),
        costs=len(costs),
    )
