from dataclasses import dataclass
from datetime import date as Date
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


Count = Annotated[int, Field(strict=True, ge=0)]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, allow_inf_nan=False)
    date: Date
    service: str
    region: str
    requests: Count
    errors: Count
    p95_ms: Count | None = None
    cost_usd: Decimal | None = None

    @field_validator("service", "region")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Blank identifier")
        return value

    @field_validator("date", mode="before")
    @classmethod
    def calendar_day(cls, value):
        if isinstance(value, str) and len(value) == 10:
            return Date.fromisoformat(value)
        if type(value) is Date:
            return value
        raise ValueError("Expected YYYY-MM-DD")

    @model_validator(mode="after")
    def check_counts(self):
        if self.errors > self.requests:
            raise ValueError("Errors exceed requests")
        return self


class Finding(BaseModel, frozen=True):
    date: Date
    service: str
    issue: str
    action: str


@dataclass(frozen=True)
class Dataset:
    rows: tuple[Record, ...]
    findings: tuple[Finding, ...]
    names: tuple[str, ...]
    start: Date
    end: Date
    demo: bool
