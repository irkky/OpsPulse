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
