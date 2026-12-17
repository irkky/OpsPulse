from decimal import Decimal
from datetime import date
import pytest

from backend.app.models import Record


@pytest.fixture
def row():
    def make(day=1, name="alpha", requests=100, errors=1, latency=100, cost="2.50"):
        return Record(date=date(2026, 1, day), service=name, region="test",
                      requests=requests, errors=errors, p95_ms=latency,
                      cost_usd=Decimal(cost) if cost is not None else None)
    return make
