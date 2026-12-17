import pytest

from backend.app.analytics import dashboard, Filters
from backend.app.preprocessing import prepare


def report(rows, **filters):
    data = prepare(rows)
    params = dict(start_date=data.start, end_date=data.end, service=[], search="")
    return dashboard(data, Filters(**{**params, **filters}))


def test_weighted_metrics_cost_and_median(row):
    view = report([row(requests=900, errors=9), row(2, errors=41, latency=300, cost=None),
                   row(3, errors=0, latency=None, cost="0.10")])
    assert view.summary.error_rate == 100 * 50 / 1100
    assert view.summary.cost_usd == 2.60
    assert view.services[0].cost_per_1k == 2.60
    assert view.services[0].median_daily_p95_ms == 200
    assert view.latency_series["alpha"] == [100, 300, None]


def test_filter_intersection_and_calendar(row):
    view = report([row(), row(2, "beta"), row(3)], service=["alpha", "beta"],
                  search="PH", start_date=row(2).date)
    assert [d.requests for d in view.daily] == [None, 100]
    assert view.latency_series == {"alpha": [None, 100]}
    assert view.data_quality.expected == 2
    assert len(view.data_quality.findings) == 1


def test_no_division_by_zero_or_invented_cost(row):
    view = report([row(requests=0, errors=0, cost="-1")])
    assert view.summary.error_rate is None
    assert view.summary.cost_usd is None
    assert view.services[0].cost_per_1k is None
    assert view.summary.requests == 0


def test_no_matches(row):
    view = report([row()], search="missing")
    assert not view.daily and not view.services and not view.alerts
    assert view.summary.requests is None and not view.data_quality.findings
    assert not view.weekly and not view.alert_series


def test_weekly_totals_use_the_final_two_weeks_and_current_filters(row):
    rows = [row(1, requests=8000, errors=500, cost="1000")]
    for day in range(2, 16):
        recent = day >= 9
        rows += [row(day, requests=200 if recent else 100, errors=8 if recent else 1,
                     cost="3.00" if recent else "2.00", latency=200 if recent else 100),
                 row(day, "beta", requests=300, errors=1)]
    view = report(rows)
    assert view.weekly["requests"].percent == 25
    assert view.weekly["error_rate"].baseline == 100 * 2 / 400
    assert view.weekly["error_rate"].recent == 100 * 9 / 500
    assert view.weekly["error_rate"].delta == 1.3
    assert view.weekly["error_rate"].percent == 260
    assert view.alerts == ["alpha"]
    assert list(view.alert_series) == ["alpha"]
    assert view.alert_series["alpha"][-1].error_rate == 4
    assert view.alert_series["alpha"][-1].cost_usd == 3
    assert view.services[0].assessment.latency.percent == 100
    assert view.services[0].assessment.error.percent == 300
    scoped = report(rows, search="ALP")
    assert scoped.weekly["requests"].percent == 100
    assert scoped.weekly["cost_usd"].percent == 50
    assert scoped.weekly["error_rate"].percent == 300
    assert not report(rows, service=["beta"]).alert_series
    assert not report(rows, start_date=row(3).date).weekly


@pytest.mark.parametrize("missing", [2, 3])
def test_weekly_minimum_per_metric_and_service(row, missing):
    rows = [row(day, "beta") for day in range(1, 15)]
    rows += [row(day, cost=None if day <= missing else "1.20") for day in range(1, 15)]
    view = report(rows)
    assert view.weekly["requests"].days == (14, 14)
    if missing == 2:
        assert view.weekly["cost_usd"].days == (12, 14)
        assert view.weekly["cost_usd"].delta == 2.4
    else:
        assert "cost_usd" not in view.weekly


def test_gap_alignment_and_zero_baseline(row):
    rows = [row(day, errors=0 if day <= 7 else 5, cost="0" if day <= 7 else "1.00")
            for day in range(1, 15) if day != 3]
    view = report(rows)
    assert view.weekly["cost_usd"].percent is None
    assert view.weekly["error_rate"].percent is None
    assert view.weekly["error_rate"].delta == 5
    assert view.services[0].assessment.status == "warning"
    assert view.alert_series["alpha"][2].requests is None
    assert len(view.alert_series["alpha"]) == len(view.daily) == 14


def test_multiple_alerts_keep_separate_series_and_severity_order(row):
    rows = []
    for day in range(1, 15):
        rows.append(row(day, errors=5 if day >= 8 else 1))
        rows.append(row(day, "beta", requests=200, errors=12 if day >= 8 else 2,
                        latency=220 if day >= 8 else 100))
    view = report(rows)
    assert view.alerts == ["beta", "alpha"]
    assert [s.assessment.status for s in view.services] == ["critical", "warning"]
    assert view.alert_series["alpha"][-1].error_rate == 5
    assert view.alert_series["beta"][-1].error_rate == 6
    assert view.daily[-1].error_rate == 100 * 17 / 300
