import { useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, CircleCheck, Info, OctagonAlert, TriangleAlert } from 'lucide-react'
import type { Dashboard, Service } from '../api'
import { count, day, ms, offset, pct, signed, usd } from '../format'
import { Modal } from './Controls'

type Props = { data: Dashboard; select: (name: string) => void }
const labels = { critical: 'Critical', warning: 'Warning', stable: 'No degradation detected', insufficient: 'Limited data' }
const statuses = Object.keys(labels)

function investigation(s: Service) {
  const { error, latency } = s.assessment
  if (error.triggered && latency.triggered)
    return 'Check failed requests for upstream timeouts. Compare slow traces with recent deployments to see if both increases started together.'
  if (error.triggered)
    return 'Group failures by endpoint and status code. Check whether the largest increase followed a release or configuration change.'
  return 'Inspect slow traces for database waits or dependency delays. Compare queue depth with traffic during the slowdown.'
}

function Signals({ service }: {service: Service}) {
  return <div className="signals">
    {(['error', 'latency'] as const).map(metric => {
      const change = service.assessment[metric]
      if (!change.triggered || change.delta === null) return null
      const error = metric === 'error'
      const format = error ? pct : ms
      return <span key={metric}>
        {error ? 'Error rate' : 'Median daily P95'} <b>
          {change.percent === null ? 'from zero' : signed(change.percent) + '%'}
        </b> {format(change.baseline)} → {format(change.recent)}
        {error ? ' (' + signed(change.delta, 2) + ' pp)' : ' (+' + ms(change.delta) + ')'}
      </span>
    })}
  </div>
}

export function Attention({data, select}: Props) {
  const [details, setDetails] = useState(false)
  const end = data.filters.end_date
  const limited = data.services.some(s => s.assessment.status === 'insufficient')
  const focus = data.services.filter(s => data.alerts.includes(s.service))
  const full = data.daily.length >= 14
  return <section className="attention">
    <div className="attention-heading">
      <h2>{focus.length ? 'Needs attention' : 'Performance check'}
        {focus.length > 0 && <span className="badge">{focus.length}</span>}
      </h2>
      <button onClick={() => setDetails(true)}>
        {full ? day(offset(end,-6)) + ' – ' + day(end) + ' vs ' +
          day(offset(end,-13)) + ' – ' + day(offset(end,-7)) : 'Comparison criteria'} <Info size={14} />
      </button>
    </div>
    {focus.map(s => <article key={s.service} className={'notice ' + s.assessment.status}>
      {s.assessment.status === 'critical' ? <OctagonAlert size={22} /> : <TriangleAlert size={22} />}
      <div className="grow">
        <h3>{s.service}<span className={'status ' + s.assessment.status}>{labels[s.assessment.status]}</span></h3>
        <Signals service={s} />
        <p><strong>Investigate</strong> · {investigation(s)}</p>
      </div>
      {data.services.length > 1 ?
        <button onClick={() => select(s.service)}>View service <ArrowRight size={15} /></button> :
        <button onClick={() => setDetails(true)}>View details <ArrowRight size={15} /></button>}
    </article>)}
    {limited && <p className="message"><Info />{!full ?
      'Select at least 14 days to compare the latest two weeks.' :
      'Some services have fewer than five valid days per metric in a comparison week.'}</p>}
    {!focus.length && !limited && <p className="message"><CircleCheck /> No degradation detected in the selected services.</p>}
    {details && <Modal title="How performance is assessed" close={() => setDetails(false)}>
      <div className="explanation">
        <p>We compare the final 7 days with the preceding 7 days inside your selection. Each metric needs at least 5 valid days in both weeks.</p>
        <p><b>Errors</b> trigger at a 50% increase in weighted error rate with a rise of at least 0.20 percentage points.</p>
        <p><b>Latency</b> triggers at a 30% increase in median daily P95 with a rise of at least 50 ms.</p>
        <p>Only the absolute threshold applies for a zero baseline. One trigger means warning. Both mean critical.</p>
        {focus.map(s => <div key={s.service}><h3>{s.service}</h3>
          <Signals service={s} />
          <p>{investigation(s)}</p></div>)}
      </div>
    </Modal>}
  </section>
}

const columns = [
  ['service', 'Service'], ['status', 'Status'], ['requests', 'Requests'],
  ['error_rate', 'Error rate'], ['median_daily_p95_ms', 'Median daily P95'],
  ['cost_usd', 'Recorded cost'], ['cost_per_1k', 'Cost / 1K'],
] as const
type Column = typeof columns[number][0]

export function Services({ data, select }: Props) {
  const [sort, setSort] = useState<Column>('status')
  const [asc, setAsc] = useState(true)
  const value = (s: Service) => sort === 'status' ? statuses.indexOf(s.assessment.status) : s[sort]
  const rows = [...data.services].sort((a, b) => {
    const left = value(a), right = value(b)
    if (left === right) return a.service.localeCompare(b.service)
    if (left == null) return 1
    if (right == null) return -1
    return (left < right ? -1 : 1) * (asc ? 1 : -1)
  })
  return <section className="panel services" id="services">
    <h2>Service performance <span className="badge">{rows.length}</span></h2>
    <div className="overflow-x-auto" role="region" tabIndex={0} aria-label="Sortable service metrics">
      <table><thead><tr>
        {columns.map(([key,label]) => {
          const Icon = key !== sort ? ArrowUpDown : asc ? ArrowUp : ArrowDown
          return <th key={key} aria-sort={key !== sort ? 'none' : asc ? 'ascending' : 'descending'}>
            <button onClick={() => {
              setAsc(sort === key ? !asc : key === 'service' || key === 'status')
              setSort(key)
            }}>{label}<Icon size={13} /></button>
          </th>
        })}
      </tr></thead><tbody>
        {rows.map(s => <tr key={s.service}>
          <td><button onClick={() => select(s.service)}>{s.service}</button><small>{s.region}</small></td>
          <td><span className={'status ' + s.assessment.status}>{labels[s.assessment.status]}</span></td>
          <td>{count(s.requests)}</td><td>{pct(s.error_rate, 3)}</td>
          <td>{ms(s.median_daily_p95_ms)}</td>
          <td>{usd(s.cost_usd)}</td><td>{usd(s.cost_per_1k)}</td>
        </tr>)}
      </tbody></table>
    </div>
  </section>
}

export function Quality({ data, close }: {data: Dashboard; close: () => void}) {
  return <Modal title="Data quality" close={close}>
    <div className="explanation">
      <p>{data.summary.observations} of {data.data_quality.expected} expected service days available for this selection. Missing measurements are excluded from their respective calculations.</p>
      {!data.data_quality.findings.length && <p>No issues found in the selection.</p>}
      {data.data_quality.findings.map((item,i) => <div key={i}>
        <h3>{day(item.date)} · {item.service}</h3><p>{item.action}</p>
      </div>)}
    </div>
  </Modal>
}
