from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BeforeValidator

from .analytics import Dashboard, Filters, Metadata, dashboard, metadata
from .models import Dataset

router = APIRouter(prefix="/api")


def get_dataset(request: Request) -> Dataset:
    return request.app.state.dataset


def parse_day(value: str) -> date:
    if len(value) != 10 or value[4] != "-" or value[7] != "-":
        raise ValueError("Expected YYYY-MM-DD")
    return date.fromisoformat(value)


Data = Annotated[Dataset, Depends(get_dataset)]
Day = Annotated[date, BeforeValidator(parse_day)]


@router.get("/health")
def health(data: Data) -> dict:
    return {"status": "ok", "demo": data.demo}


@router.get("/services")
def services(data: Data) -> Metadata:
    return metadata(data)


@router.get("/dashboard")
def overview(data: Data, service: Annotated[list[str] | None, Query()] = None,
             start_date: Day | None = None, end_date: Day | None = None,
             search: Annotated[str, Query(max_length=100)] = "") -> Dashboard:
    names = sorted(set(service or []))
    if set(names).difference(data.names):
        raise HTTPException(422, "Unknown service. See /api/services.")
    if start_date and end_date and start_date > end_date:
        raise HTTPException(422, "Start date must be on or before end date.")
    # A single bound outside the dataset is a valid, empty query.
    start = start_date or min(data.start, end_date or data.end)
    end = end_date or max(data.end, start)
    return dashboard(data, Filters(start_date=start, end_date=end,
                                   service=names, search=search.strip()))
