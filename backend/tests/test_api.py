from shutil import copy

import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.api import get_dataset
from backend.app.ingestion import ROOT, load_dataset
from backend.app.main import app

pytestmark = pytest.mark.anyio


@pytest.fixture
async def client(tmp_path):
    (tmp_path / "data").mkdir()
    copy(ROOT / "data" / "service-usage.demo.json", tmp_path / "data")
    data = load_dataset(tmp_path)
    app.dependency_overrides[get_dataset] = lambda: data
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as api:
            yield api
    finally:
        app.dependency_overrides.clear()


async def test_demo_dashboard(client):
    assert (await client.get("/api/health")).json() == {"status": "ok", "demo": True}
    meta = (await client.get("/api/services")).json()
    assert len(meta["services"]) == 8
    view = (await client.get("/api/dashboard")).json()
    assert view["metadata"] == meta
    assert view["summary"]["observations"] == 167
    assert view["alerts"] == ["search"]
    assert view["services"][0]["assessment"]["status"] == "critical"
    assert set(view["weekly"]) == {"requests", "cost_usd", "error_rate"}
    assert list(view["alert_series"]) == view["alerts"]
    assert len(view["alert_series"]["search"]) == len(view["daily"])
    assert len(view["data_quality"]["findings"]) == 5


@pytest.mark.parametrize("query", [
    "start_date=foo", "end_date=2026-02-29", "service=wrong",
    "start_date=2026-09-11&end_date=2026-09-09", "start_date=1234567890",
    "search=" + "a" * 101,
])
async def test_reject_invalid_filters(client, query):
    assert (await client.get("/api/dashboard?" + query)).status_code == 422


async def test_combined_filters(client):
    response = await client.get("/api/dashboard?service=auth-api&service=payments-api"
                          "&search=AUTH&start_date=2026-09-02&end_date=2026-09-03")
    assert response.status_code == 200
    view = response.json()
    assert view["summary"]["observations"] == 2
    assert list(view["latency_series"]) == ["auth-api"]
    assert view["services"][0]["assessment"]["status"] == "insufficient"
    assert view["weekly"] == view["alert_series"] == {}


@pytest.mark.parametrize("query", ["search=zzzz", "start_date=2027-01-01",
                                    "end_date=2024-01-01"])
async def test_valid_empty(client, query):
    response = await client.get("/api/dashboard?" + query)
    assert response.status_code == 200
    assert response.json()["summary"]["observations"] == 0
    assert response.json()["services"] == []
