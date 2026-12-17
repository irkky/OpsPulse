# OpsPulse

**Review eight services in ten minutes.** Check traffic, reliability and spend, then open a flagged service to see what changed over the past week.

[Quick start](#quick-start) · [Data decisions](#data-decisions) · [Alert rules](#alert-rules) · [API](#api) · [Tests](#tests)

![Synthetic dashboard with weekly changes, a critical search alert, highlighted service trends and the service table](docs/demo.png)

*This screenshot uses only the included synthetic data. The demo label identifies that mode.*

## Quick start

Install **Python 3.11+** with pip and venv, and **Node.js 22.12+** with npm. From the repository root run

```sh
python run.py
```

Open [OpsPulse](http://127.0.0.1:8000) or [interactive API documentation](http://127.0.0.1:8000/docs). Stop with Ctrl+C. On systems where Python is called `python3`, use that executable.

The launcher creates a local virtual environment, installs Python requirements, runs `npm ci`, type-checks and builds the UI, then starts Uvicorn on loopback. The first run needs internet access. Dependency installs are skipped when their manifest checksums match. Subsequent launches reuse the last successful build if both the frontend inputs and generated files still match their checksums.

**Windows startup** — Run only `python run.py`. The launcher uses the virtual environment automatically. Let the build finish and leave the server terminal open. If the terminal shows `Terminate batch job (Y/N)?` after an interruption, answer `Y`, wait for the PowerShell prompt and rerun the command. If OpsPulse is already serving the dashboard, the launcher prints its address and exits. Stop the original server before restarting with changed code or data, or set `OPSPULSE_PORT` to choose another port.

### Choose a dataset

- **Demo** — A clean checkout includes 21 days of synthetic observations in `data/service-usage.demo.json`. Look for the **Demo data** label. The demo includes a worsening search service and deliberate quality issues.
- **Assessment** — Place the original `service-usage.json` alongside `run.py` and restart. Git ignores that file. Never force-add it. An invalid original stops startup with a diagnostic. Only an absent original selects the demo.

The reporting date is the last observation in the file. The dashboard does not poll live infrastructure.

### Morning review

1. Check **Data quality** for gaps before interpreting a drop in traffic or spend.
2. Review the three KPIs. Select a weekly change to inspect both date ranges, values and coverage. Under **Needs attention**, check the triggered signals and suggested investigation. Select **View service** to isolate that service across the dashboard.
3. Hover over a chart for daily values or expand it for detail. Dashed lines show flagged services against the selected totals or weighted rate. The latency chart emphasizes their individual P95 lines. Toggle overlays in the legend without changing the selection.
4. Reset the filters and sort **Service performance** by error rate, total spend or cost per 1,000 requests. The latter helps distinguish expensive requests from high volume.

## Architecture

| Layer | Responsibility |
| --- | --- |
| Ingestion and validation | A FastAPI lifespan hook loads the JSON once. Pydantic validates the daily records. Invalid identifiers, malformed dates, negative counts and errors exceeding requests fail validation. |
| Preprocessing | Immutable records, duplicate resolution, measurement exclusions and an ordered list of findings. The source file stays untouched. |
| Analytics | Pure Python functions compute filtered totals, aligned daily series, service summaries and two-week comparisons. Decimal arithmetic keeps money exact until response serialization. |
| API | FastAPI injects the in-memory dataset. One dashboard response supplies all filtered views. Tests can substitute fixtures without accessing the local assessment file. |
| Interface | React, TypeScript, Tailwind CSS and Recharts. A typed API client and a shared hook handle search debouncing, cancellation, loading, retry and empty results. Vite builds static files served from the same origin as the API. |

A small snapshot fits in memory and requires neither a database nor background workers. For frontend development, keep the backend running on port 8000 and run `npm --prefix frontend run dev` in another terminal. Vite proxies `/api` locally.

## Data decisions

The input is an array of daily observations with `date`, `service`, `region`, `requests`, `errors`, `p95_ms` and `cost_usd`. This dataset has one region per service. We assume one record per service and calendar date. The observed service names and first and last dates define the expected grid.

| Assessment observation | Treatment |
| --- | --- |
| Identical payments-api rows on October 12 | Count one copy. Deduplication runs before canonical-name matching. |
| Missing P95 for media-resize on October 5 and auth-api on October 15 | Preserve nulls, break the latency lines and retain the other measurements. |
| Negative search charge on October 9 | Its purpose is unknown. Exclude the amount from recorded spend and unit cost. Keep traffic, errors and latency. |
| Payments-API and payments-api on October 19 | The lowercase canonical record exists. Quarantine the conflicting mixed-case observation. Its traffic resembles gateway activity, but its identity cannot be verified. |
| Missing web-gateway on October 19 | Leave a gap. No reassignment, interpolation or zero filling. |

An unambiguous name is trimmed and case-folded. A conflict keeps the single canonical spelling if one exists. Otherwise every conflicting row is quarantined. Data quality reports exclusions and missing service days for the selection. In the assessment period, 241 source rows yield 239 usable service days out of 240, with 237 latency and 238 cost measurements.

### Metric definitions

- **Requests** sum the observed request counts. **Error rate** is `100 × sum(errors) / sum(requests)`. A zero denominator yields null.
- **Recorded cost** sums valid USD charges. **Cost / 1K** divides recorded spend by requests on those same billed days and multiplies by 1,000. No available charge yields null. A genuine zero remains zero.
- **Latency** shows each service’s observed daily P95. The table reports the median of those daily observations. A combined request-level P95 requires raw samples or mergeable histograms.
- Daily totals may be partial. Tooltips show incomplete coverage. Missing values appear as gaps or an em dash.

### Weekly comparisons

The main figures cover the entire selection. The comparison below each figure uses its last seven calendar days and the seven before them. Each selected service must have at least five valid days for that metric in each week. Error rates require positive traffic. Missing costs count against cost coverage alone.

The weekly change is `100 × (recent − previous) / previous`. For a zero baseline only the absolute change is shown. A **Partial** label means at least one service day was missing for that metric. Compare the coverage counts before interpreting a change in recorded volume or spend. The dashboard never extrapolates missing days.

## Alert rules

For each service, compare the latest seven calendar days in the selection with the preceding seven. The windows have matching weekday composition. A comparison requires a 14-day selection and at least five usable days per window for each evaluated metric.

| Signal | Relative increase | Minimum absolute increase |
| --- | ---: | ---: |
| Weighted error rate | 50% | 0.20 percentage points |
| Median daily P95 | 30% | 50 ms |

Both limits must be met for a signal. A zero baseline uses the absolute limit alone. Two signals mean **Critical**, one means **Warning**. **No degradation detected** requires both metrics to be evaluable without triggers. Otherwise the service shows **Limited data**. Short ranges never borrow history outside the filter.

Alerts show relative changes alongside the original values. Error rate differences also appear in percentage points (pp), and latency differences in milliseconds. The suggested checks depend on the signals. For example, simultaneous increases warrant checking whether failed requests timed out on slow dependencies.

In the assessment snapshot, **search** triggers both rules for October 24–30 versus October 17–23. Check deployments and dependencies around the rise. These heuristics prioritize investigation and cannot establish a root cause.

## API

| GET endpoint | Result |
| --- | --- |
| `/api/health` | Readiness and demo flag |
| `/api/services` | All service names, regions, date bounds and demo flag |
| `/api/dashboard` | Applied filters, metadata, totals, weekly changes, daily metrics, aligned latency series, service assessments, ranked alert names, flagged service trends and quality findings |

`weekly` contains only eligible KPI comparisons. Its `days` pair counts valid service days in the previous and recent weeks. `alert_series` maps flagged names to daily measurements aligned with `daily`. Existing consumers can still use the `stable` status code for **No degradation detected**.

```sh
curl "http://127.0.0.1:8000/api/dashboard?service=auth-api&service=payments-api&search=api"
curl "http://127.0.0.1:8000/api/dashboard?start_date=2026-09-08&end_date=2026-09-21&service=search"
```

The second request uses demo dates. Repeat `service` to select multiple exact names. The case-insensitive substring `search` narrows that set. Both date bounds are inclusive ISO dates. Omitted filters default to all available data. The daily calendar is clipped to dataset coverage. Each latency array follows the order of `daily`. Error rates use percentage units.

Valid empty queries return HTTP 200 with zero observations. Malformed dates, reversed intervals, unknown services and overly long search terms return 422. Unexpected server errors return a generic 500 response and a server-side log entry.

## Tests

After the first launch, use the project environment to install test dependencies and run the suite. On Windows PowerShell use

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
```

On macOS or Linux use

```sh
.venv/bin/python -m pip install -r backend/requirements-dev.txt
.venv/bin/python -m pytest -q
```

Run frontend checks from the repository root with

```sh
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

Pytest covers validation, conflicts, missing observations, weighted rates, matched cost denominators, date and service filtering, degradation boundaries, empty results and API responses. Tests run with synthetic inputs.

For a browser smoke test, open the demo, check the eight rows and critical search alert, select the last seven days and confirm limited history, combine search with service selection, sort the table, expand a chart and close it with Escape. Try an unmatched query, reset, and check that only the table scrolls horizontally on narrow screens.

## Limitations and next improvement

This is a local single-user snapshot reader. Restart it to load changed data. Its service-day key would need a region dimension for concurrent multi-region observations. Weekly comparisons can miss a sudden one-day spike.

**Next improvement** — With a longer history, compare each weekday against several prior matching weekdays. Backtest the thresholds against known incidents before adopting them for operational paging.
