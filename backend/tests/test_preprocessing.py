import pytest
from pydantic import ValidationError

from backend.app.ingestion import load_dataset
from backend.app.preprocessing import prepare


def test_duplicate_and_canonical_collision(row):
    records = [row(name="Alpha", requests=900), row(), row()]
    data = prepare(records)
    assert data.rows == (row(),)
    assert {f.issue for f in data.findings} == {"duplicate", "conflict"}


def test_ambiguous_canonical_records(row):
    data = prepare([row(), row(errors=3), row(2, name=" Alpha ")])
    assert data.rows == (row(2),)
    assert [f.issue for f in data.findings].count("conflict") == 2
    assert {f.issue for f in data.findings} == {"conflict", "gap", "name"}


def test_preserve_missing_measurements_and_gaps(row):
    raw = row(latency=None, cost="-10")
    data = prepare([raw, row(3)])
    assert data.rows[0] == row(latency=None, cost=None)
    assert raw.cost_usd == -10
    assert [f.issue for f in data.findings] == ["latency", "cost", "gap"]


@pytest.mark.parametrize("change", [
    {"date": "2026-02-30"}, {"requests": -1}, {"errors": 101},
    {"errors": -1}, {"requests": True}, {"service": " "}, {"p95_ms": -2},
    {"region": None}, {"cost_usd": "NaN"},
])
def test_invalid_measurements(row, change):
    with pytest.raises(ValidationError):
        type(row()).model_validate({**row().model_dump(), **change})


@pytest.mark.parametrize("contents", ["[]", "[{}]", "{", "null"])
def test_invalid_original_never_falls_back(tmp_path, contents):
    (tmp_path / "service-usage.json").write_text(contents)
    with pytest.raises(RuntimeError, match="service-usage.json"):
        load_dataset(tmp_path)
