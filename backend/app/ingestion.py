import json
import logging
from decimal import Decimal
from pathlib import Path

from pydantic import TypeAdapter, ValidationError

from .models import Dataset, Record
from .preprocessing import prepare

ROOT = Path(__file__).resolve().parents[2]
logger = logging.getLogger("uvicorn.error")


def load_dataset(root: Path = ROOT) -> Dataset:
    path = root / "service-usage.json"
    demo = not path.exists()
    if demo:
        path = root / "data" / "service-usage.demo.json"
    try:
        raw = json.loads(path.read_text(encoding="utf-8-sig"), parse_float=Decimal)
        records = TypeAdapter(list[Record]).validate_python(raw)
        dataset = prepare(records, demo)
    except ValidationError as exc:
        first = exc.errors(include_input=False)[0]
        raise RuntimeError(f"Invalid {path.name} at {first['loc']}: {first['msg']}") from None
    except (OSError, ValueError) as exc:
        raise RuntimeError(f"Cannot load {path.name}: {exc}") from exc
    logger.info("Loaded %s: %d rows, %d usable, %d quality findings",
                path.name, len(records), len(dataset.rows), len(dataset.findings))
    return dataset
