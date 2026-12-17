<a name="top"></a>
<div align="center">
  <img src="frontend/public/pulse.svg" alt="" width="58" height="58">
  <h1>OpsPulse</h1>
  <p><strong>Eight services. Ten minutes. What needs attention first?</strong></p>
  <p>See what changed this week, which service is slowing down and where the money went.</p>
  <p>
    <a href="#quick-start"><strong>Quick start</strong></a> &nbsp;·&nbsp;
    <a href="#morning-review">Guided demo</a> &nbsp;·&nbsp;
    <a href="#alert-rules">Alert rules</a> &nbsp;·&nbsp;
    <a href="#data-decisions">Data quality</a> &nbsp;·&nbsp;
    <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
    <a href="#api">API</a> &nbsp;·&nbsp;
    <a href="#tests">Tests</a>
  </p>
</div>

[![OpsPulse demo with weekly comparisons and a critical search alert above traffic and error charts](docs/overview.png)](docs/demo.png)

<p align="center">
  <a href="docs/demo.png"><strong>View all four charts and the service table ↗</strong></a><br>
  <sub>Built-in synthetic demo · September 1–21, 2026 · No private records</sub>
</p>

## Quick start

Install **Python 3.11+** with pip and venv, and **Node.js 22.12+** with npm. In the repository root, run one command.

```sh
python run.py
```

**[Open dashboard ↗](http://127.0.0.1:8000/)** &nbsp;·&nbsp; [Interactive API docs](http://127.0.0.1:8000/docs) &nbsp;·&nbsp; [Health check](http://127.0.0.1:8000/api/health)

These links open your **local server**. The first run needs internet access to install dependencies. Leave the terminal open while you explore. Press <kbd>Ctrl</kbd> + <kbd>C</kbd> in that terminal to stop the server.

> [!TIP]
> A fresh checkout opens the **Demo data** dashboard automatically. To try the original 30-day assessment, place `service-usage.json` beside [run.py](run.py) and restart. Git ignores that file. Keep it out of public commits.

<details>
<summary><strong>Start from a fresh clone</strong></summary>

```sh
git clone https://github.com/irkky/OpsPulse.git
cd OpsPulse
python run.py
```

Use `python3` if that is the Python command on your system. The launcher creates `.venv`, installs the Python requirements, runs `npm ci`, checks TypeScript, builds the UI and starts Uvicorn. You do not need to activate the virtual environment. Subsequent launches reuse matching dependencies and verified build files.

</details>

<details>
<summary><strong>Already running, port busy or build interrupted?</strong></summary>

| What you see | What to do |
| --- | --- |
| `OpsPulse is already running` | Open the printed address. The new command has exited. To stop the server, use the terminal that started it. |
| Another app uses port 8000 | Set `OPSPULSE_PORT` to a free port. Use the new port in all local links. |
| `Terminate batch job (Y/N)?` on Windows | Press <kbd>Y</kbd>, wait for the PowerShell prompt, then rerun `python run.py`. |
| An invalid dataset error | Check the reported record and field. An unreadable or invalid original stops startup. Only an absent original selects the demo. |

**PowerShell**

```powershell
$env:OPSPULSE_PORT = "8001"
python run.py
```

**macOS or Linux**

```sh
OPSPULSE_PORT=8001 python3 run.py
```

</details>

## Morning review

Follow the **September demo** with all eight services selected. Open each question to check what you found.

| Time | In the dashboard | Decision |
| --- | --- | --- |
| **0–2 min** | Open **Data quality**, then select the weekly change under **Recorded cost**. | Can you compare both weeks fairly? |
| **2–5 min** | Under **Needs attention**, choose **View service**. Compare error rate and daily P95. | Which service should you investigate first? |
| **5–8 min** | Reset filters. Sort **Service performance** by **Recorded cost**, then **Cost / 1K**. | Is high spend driven by volume or unit cost? |
| **8–10 min** | Expand a chart, inspect daily values and compare the timing of the changes. | What evidence would you check next? |

<details>
<summary><strong>Why does the cost card say Partial?</strong></summary>

The demo has **166 recorded charges out of 168 expected service days**. The `web-gateway` observation for September 8 is missing, and the `payments-api` charge for September 10 is negative. Both affect the earlier comparison week. Open the weekly detail to see **54 of 56** charges versus **56 of 56**.

The recorded increase alone cannot tell you how much actual spending changed.

</details>

<details>
<summary><strong>Which service needs attention, and why?</strong></summary>

**Search** triggers both alert rules. This is the comparison you will see in the demo.

| Signal | Sep 8–14 | Sep 15–21 | Change |
| --- | ---: | ---: | ---: |
| Weighted error rate | 0.59% | 1.81% | +1.22 percentage points |
| Median daily P95 | 161 ms | 523 ms | +362 ms |

**First check** — Look for upstream timeouts in failed requests. Compare slow traces with deployment times to see whether both symptoms began together. The daily observations cannot establish the cause.

**Try it** — Select **Last 7d**. The status becomes **Limited data** because the previous week falls outside the selection. Reset filters to restore the comparison.

</details>

<details>
<summary><strong>Does the most expensive service also cost the most per request?</strong></summary>

**Search** leads total recorded spend at **$2,485.25**, or **$0.70 per 1,000 requests**. **Reports** costs **$3.70 per 1,000 requests**, with a smaller total of **$1,198.00**. Investigate Search first for reliability. Review Reports separately if the goal is to reduce unit cost.

</details>

> [!NOTE]
> The headline figures cover the **entire selection**. Weekly changes compare only the **last seven days** with the **previous seven**. Dashed lines isolate flagged services on the aggregate charts. Toggle a legend entry to hide a line without changing the filters.

## Alert rules

OpsPulse evaluates each service independently. Both thresholds in a row must be met for that signal to trigger.

| Signal | Minimum relative rise | Minimum absolute rise |
| --- | ---: | ---: |
| Weighted error rate | 50% | 0.20 percentage points |
| Median daily P95 | 30% | 50 ms |

| Status | What it means |
| --- | --- |
| 🔴 **Critical** | Both signals triggered. |
| 🟠 **Warning** | One signal triggered. |
| 🟢 **No degradation detected** | Both signals could be evaluated and neither crossed its thresholds. |
| ⚪ **Limited data** | No signal triggered and at least one comparison lacked sufficient observations. |

<details>
<summary><strong>How the calculations handle gaps, zeroes and percentiles</strong></summary>

- **Coverage** — Comparisons need at least 14 selected calendar days and five valid days per metric in each week. A dashboard-wide KPI comparison requires this coverage for every selected service. **Partial** indicates that some observations are missing.
- **Requests and errors** — Sum the recorded counts. Weighted error rate is `100 × total errors / total requests`. A zero denominator gives an unavailable rate. Days with zero traffic do not count toward error-rate coverage.
- **Spend** — Sum valid USD charges using decimal arithmetic. Cost per 1,000 requests is `1,000 × recorded cost / requests on the same billed days`. A recorded zero is valid. An absent charge stays missing.
- **Latency** — Each line shows one service’s daily P95. The table and alert windows use the median of those daily readings. A combined request-level P95 would require individual samples or mergeable histograms.
- **Relative change** — Calculate `100 × (recent − previous) / previous` before display rounding. If the baseline is zero, show the absolute difference and apply only the absolute threshold.

[Metric calculations](backend/app/metrics.py) · [Comparison rules](backend/app/degradation.py) · [Threshold tests](backend/tests/test_degradation.py)

</details>

## Data decisions

The original **October 1–30 assessment** contains 241 rows for 240 expected service days. After excluding one duplicate and setting aside one ambiguous row, **239 service days** remain, with **237 latency readings** and **238 valid charges**.

| October observation | How OpsPulse handles it |
| --- | --- |
| Oct 5 and 15 · missing P95 for `media-resize` and `auth-api` | Leave gaps in the latency lines. Keep traffic, errors and cost. |
| Oct 9 · negative `search` cost | Exclude the unverified charge and its traffic from the unit-cost calculation. Retain the traffic in request and error totals. |
| Oct 12 · identical `payments-api` rows | Count one copy before normalizing names. |
| Oct 19 · `Payments-API` conflicts with `payments-api` | Keep the unique canonical row and quarantine the ambiguous one. |
| Oct 19 · missing `web-gateway` | Leave a gap. Similar traffic patterns cannot prove the ambiguous row belongs to the gateway. |

<details>
<summary><strong>Input format and validation policy</strong></summary>

The [synthetic dataset](data/service-usage.demo.json) is a JSON array. Its first observation looks like this.

```json
{
  "date": "2026-09-01",
  "service": "auth-api",
  "region": "ap-south-1",
  "requests": 116323,
  "errors": 233,
  "p95_ms": 74,
  "cost_usd": 40.71
}
```

Each service has one region in these snapshots. The expected grid spans every observed service and every calendar day from the first to the last date. Pydantic rejects malformed dates, blank identifiers, negative counts and errors exceeding requests.

Names are trimmed and case-folded. When different observations collide on a service and date, only a single unambiguous canonical spelling can resolve the conflict. Otherwise all conflicting observations are quarantined. Cleaning happens in memory and leaves the source unchanged.

[Validation](backend/app/models.py) · [Preprocessing](backend/app/preprocessing.py) · [Data quality tests](backend/tests/test_preprocessing.py)

</details>

**October finding** — Search also triggers both signals in the assessment data. Comparing October 24–30 with October 17–23, its weighted error rate rose from **0.84% to 2.70%** and median daily P95 rose from **264 ms to 1,102 ms**.

## Architecture

```mermaid
flowchart LR
    A[JSON snapshot] --> B[Validate and clean]
    B --> C[In-memory data]
    C --> D[Filter and compare]
    D --> E[FastAPI]
    E --> F[React dashboard]
    classDef source fill:#EAF1FF,stroke:#3268ED,color:#162C59
    classDef logic fill:#E1F7F0,stroke:#068B70,color:#104D40
    class A,B,C source
    class D,E,F logic
```

| Follow a request | Design choice |
| --- | --- |
| [Startup](backend/app/main.py) → [Ingestion](backend/app/ingestion.py) | FastAPI loads one validated snapshot at startup. The data fits in memory, so the app needs no database or background workers. |
| [Routes](backend/app/api.py) → [Analytics](backend/app/analytics.py) | Inject the dataset and return one filtered response for all cards, charts, alerts and service rows. Tests can substitute fixtures. |
| [Typed client](frontend/src/api.ts) → [Dashboard hook](frontend/src/useDashboard.ts) | Debounce search and cancel outdated requests so a slow response cannot overwrite a newer filter. |
| [React page](frontend/src/main.tsx) → [Charts](frontend/src/components/Charts.tsx) | TypeScript, Tailwind CSS and Recharts render the dashboard. FastAPI serves the Vite build and API from the same origin. |

## API

With the server running, open a response below or use **[Try it out in Swagger UI](http://127.0.0.1:8000/docs)**.

| GET request | Inspect |
| --- | --- |
| [`/api/health`](http://127.0.0.1:8000/api/health) | Readiness and the active demo flag |
| [`/api/services`](http://127.0.0.1:8000/api/services) | Available services, regions and date bounds |
| [`/api/dashboard`](http://127.0.0.1:8000/api/dashboard) | Metrics, daily series, service assessments, alerts and quality findings |
| [Search over the final two demo weeks](http://127.0.0.1:8000/api/dashboard?service=search&start_date=2026-09-08&end_date=2026-09-21) | The comparison behind the September critical alert |

<details>
<summary><strong>Filter examples, response fields and HTTP errors</strong></summary>

```sh
curl "http://127.0.0.1:8000/api/dashboard?service=auth-api&service=payments-api&search=api"
curl "http://127.0.0.1:8000/api/dashboard?service=search&start_date=2026-09-08&end_date=2026-09-21"
```

Repeat `service` for exact service names. The case-insensitive `search` substring narrows that set and accepts up to 100 characters. Both dates are inclusive and use `YYYY-MM-DD`. Omitted filters select all available data.

- `daily` supplies the dates for `latency_series` and `alert_series`. Missing measurements remain `null`.
- `weekly` contains eligible KPI comparisons. Each `days` pair counts covered service days in the previous and recent weeks.
- `services[].assessment` explains each signal. The API status `stable` displays as **No degradation detected**.
- `200` includes valid empty selections. `422` covers bad dates, reversed bounds, unknown services and oversized search terms. Unexpected failures return a generic `500` and produce a server log entry.

</details>

## Tests

After the first launch, run the checks from the repository root. The [test suite](backend/tests/) uses synthetic inputs and covers data handling, calculations, filter combinations, alert boundaries, API responses and launcher recovery.

<details>
<summary><strong>Backend · Windows PowerShell</strong></summary>

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
```

</details>

<details>
<summary><strong>Backend · macOS or Linux</strong></summary>

```sh
.venv/bin/python -m pip install -r backend/requirements-dev.txt
.venv/bin/python -m pytest -q
```

</details>

<details>
<summary><strong>Frontend · Type checking, production build and development</strong></summary>

```sh
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

For live frontend development, keep FastAPI running on port 8000. In another terminal run `npm --prefix frontend run dev`. Vite proxies `/api` to the backend.

</details>

<details>
<summary><strong>Browser · Check the demo by hand</strong></summary>

- [ ] Start with eight service rows and one critical Search alert.
- [ ] Toggle the flagged series and confirm the KPI totals stay unchanged.
- [ ] Expand a chart and press <kbd>Esc</kbd> to close it.
- [ ] Select **Last 7d** and check that the dashboard explains the limited history.
- [ ] Combine service filters with search, try an unmatched term, then reset.
- [ ] On a narrow screen, confirm the service table scrolls horizontally within its panel.

</details>

## Limitations and next improvement

OpsPulse reads a local snapshot. Restart the server to load changed data. Concurrent multi-region observations would require including the region in the service-day key. A weekly comparison can also miss an isolated spike.

**What I’d change next** — With more history, compare each weekday against several previous matching weekdays. Backtest the new thresholds against known incidents to measure how many false alarms they prevent and which incidents they miss.

<p align="center"><a href="#top">↑ Back to top</a> &nbsp;·&nbsp; <a href="#quick-start">Run OpsPulse</a> &nbsp;·&nbsp; <a href="#morning-review">Repeat the demo</a></p>
