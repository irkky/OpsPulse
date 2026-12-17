import pytest

from backend.app.degradation import assess


@pytest.mark.parametrize("errors,latency,status", [
    (10, 100, "stable"), (12, 140, "stable"), (15, 100, "warning"),
    (10, 150, "warning"), (15, 150, "critical"),
])
def test_thresholds(row, errors, latency, status):
    rows = [row(day, requests=1000, errors=10 if day <= 7 else errors,
                latency=100 if day <= 7 else latency) for day in range(1, 15)]
    assert assess(rows, rows[0].date, rows[-1].date).status == status


def test_zero_baseline(row):
    rows = [row(day, errors=0 if day <= 7 else 2) for day in range(1, 15)]
    result = assess(rows, rows[0].date, rows[-1].date)
    assert result.error.triggered and result.error.percent is None


def test_missing_and_short_history(row):
    rows = [row(d, latency=None if d <= 3 else 100) for d in range(1, 15)]
    result = assess(rows, rows[0].date, rows[-1].date)
    assert result.status == "insufficient" and result.latency.days == (4, 7)
    assert assess(rows, rows[1].date, rows[-1].date).error.delta is None


def test_one_spike_does_not_skew_median(row):
    rows = [row(d, latency=9999 if d == 14 else 100) for d in range(1, 15)]
    assert assess(rows, rows[0].date, rows[-1].date).status == "stable"
