import { useId, useState } from 'react'
import { Activity, CircleAlert, DollarSign, Info, Maximize2, TriangleAlert } from 'lucide-react'
import {
  Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'
import type { Dashboard, Day } from '../api'
import { count, dateRange, day, ms, offset, pct, short, signed, usd } from '../format'
import { Modal } from './Controls'

const specs = {
  requests: { title: 'Request volume', label: 'Total requests', color: '#3268ed', icon: Activity },
  error_rate: { title: 'Error rate', label: 'Error rate', color: '#ec5661', icon: CircleAlert },
  cost_usd: { title: 'Recorded cost', label: 'Recorded cost', color: '#019980', icon: DollarSign },
  latency: { title: 'Daily P95 latency', color: '#8054dd' },
}
type Kind = keyof typeof specs
type Metric = Exclude<Kind, 'latency'>
const colors = ['#316bea', '#dc6c1b', '#07988b', '#be4899', '#60718d', '#7751d6', '#d2a01f', '#0085ad']

function metricValue(metric: Metric, value: number | null) {
  return metric === 'requests' ? count(value) : metric === 'cost_usd' ? usd(value) : pct(value, 3)
}

function Weekly({ data, metric }: { data: Dashboard; metric: Metric }) {
  const [open, setOpen] = useState(false)
  const change = data.weekly[metric]
  if (!change || change.delta === null) return null
  const end = data.filters.end_date
  const expected = data.services.length * 7
  const partial = change.days.some(n => n < expected)
  const delta = metric === 'error_rate' ? signed(change.delta, 3) + ' pp' :
    (change.delta > 0 ? '+' : '') + metricValue(metric, change.delta)
  return <>
    <button className="weekly" onClick={() => setOpen(true)}>
      <b>{change.percent === null ? delta : signed(change.percent) + '%'}</b>
      Last 7d vs prior 7d {partial && <span>Partial</span>} <Info size={13} />
    </button>
    {open && <Modal title={specs[metric].title + ' · Weekly comparison'} close={() => setOpen(false)}>
      <div className="explanation">
        {[change.baseline, change.recent].map((value, i) => <p key={i}>
          {dateRange(offset(end, i * 7 - 13), offset(end, i * 7 - 7))} · <b>{metricValue(metric, value)}</b>
          <br />{change.days[i]} of {expected} service days recorded
        </p>)}
        <p>Change of <b>{delta}</b>{change.percent === null ? ' from zero. Relative change is undefined.' :
          ' (' + signed(change.percent) + '%).'}</p>
        {metric === 'error_rate' && <p>Percentage points (pp) show the difference between weekly weighted rates.</p>}
        {partial && <p>Partial coverage. Missing observations can affect this comparison.</p>}
      </div>
    </Modal>}
  </>
}

function Gradient({ id, color }: { id: string; color: string }) {
  return <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stopColor={color} stopOpacity={0.22} />
    <stop offset="100%" stopColor={color} stopOpacity={0.015} />
  </linearGradient></defs>
}

function Sparkline({ daily, metric }: { daily: Day[]; metric: Metric }) {
  const id = useId()
  const { color } = specs[metric]
  return <div className="spark" aria-hidden="true">
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={daily} accessibilityLayer={false} margin={{top: 4, bottom: 0, left: 3, right: 3}}>
        <Gradient id={id} color={color} />
        <YAxis hide domain={['dataMin', 'dataMax']} />
        <Area dataKey={metric} type="monotone" stroke={color} strokeWidth={2}
          fill={'url(#' + id + ')'} isAnimationActive={false} dot={daily.length === 1} />
      </ComposedChart>
    </ResponsiveContainer>
  </div>
}

export function Cards({ data }: { data: Dashboard }) {
  const { summary, daily, data_quality } = data
  const cards = [
    ['requests', short(summary.requests), count(summary.requests) + ' requests'],
    ['error_rate', pct(summary.error_rate, 3), count(summary.errors) + ' errors'],
    ['cost_usd', usd(summary.cost_usd), summary.costs + ' of ' + data_quality.expected + ' costs recorded'],
  ] as const
  return <div className="cards grid md:grid-cols-3 gap-4">
    {cards.map(([metric, value, detail]) => {
      const { icon: Icon, color, label } = specs[metric]
      return <section className="panel kpi" key={metric}>
        <h2><span style={{color, background: color + '12'}}><Icon size={18} /></span>{label}</h2>
        <div className="figure">{value}</div>
        <p>{detail}</p>
        <Sparkline daily={daily} metric={metric} />
        <Weekly data={data} metric={metric} />
      </section>
    })}
  </div>
}

function formatAxis(kind: Kind, value: number) {
  if (kind === 'cost_usd') return '$' + short(value)
  if (kind === 'error_rate') return +value.toFixed(4) + '%'
  if (kind === 'latency') return count(value) + ' ms'
  return short(value)
}

interface Series { name: string; color: string; alert: boolean }

function Detail({ data, kind, index, lines }: {
  data: Dashboard; kind: Kind; index: number; lines: Series[]
}) {
  const row = data.daily[index]
  if (!row) return null
  const total = data.services.length
  const observed = kind === 'cost_usd' ? row.costs : row.observations
  return <div className="tip">
    <strong>{day(row.date, true)}</strong>
    {kind !== 'latency' && <>
      <div>{specs[kind].title}<b>{metricValue(kind, row[kind])}</b></div>
      {kind === 'error_rate' && <div>Errors<b>{count(row.errors)}</b></div>}
      {observed < total && <p>Partial data · {observed} of {total} services</p>}
    </>}
    {lines.map(({name, color, alert}) => <div key={name}>
      <span>{alert ? <TriangleAlert size={13} color={color} /> : <i style={{background: color}} />}{name}</span>
      <b>{kind === 'latency' ? ms(data.latency_series[name][index]) :
        metricValue(kind, data.alert_series[name][index][kind])}</b>
    </div>)}
  </div>
}

function Plot({ kind, data, expanded = false }: {kind: Kind; data: Dashboard; expanded?: boolean}) {
  const id = useId()
  const [hidden, setHidden] = useState<string[]>([])
  const { color, title } = specs[kind]
  const { daily, metadata, latency_series } = data
  const single = data.services.length === 1
  const names = kind === 'latency' ? Object.keys(latency_series) : single ? [] : data.alerts
  const lines = names.map(name => {
    const level = data.services.find(s => s.service === name)?.assessment.status
    const serviceColor = colors[metadata.services.indexOf(name) % colors.length]
    const stroke = data.alerts.length > 1 ? serviceColor :
      level === 'critical' ? '#b41941' : level === 'warning' ? '#ae5807' : serviceColor
    return {name, color: stroke, alert: data.alerts.includes(name)}
  }).sort((a, b) => Number(a.alert) - Number(b.alert))
  const visible = lines.filter(l => !hidden.includes(l.name))
  const points = daily.map((row, i) => ({
    ...row, values: Object.fromEntries(lines.map(({name}) => [name,
      kind === 'latency' ? latency_series[name][i] : data.alert_series[name][i][kind]])),
  }))
  const dots = daily.length < 3 ? { r: 3 } : false
  const hasValues = kind === 'latency' ? visible.some(({name}) =>
    latency_series[name].some(v => v !== null)) : daily.some(row => row[kind] !== null)
  return <>
    <div className={expanded ? 'plot expanded' : 'plot'} role="group" aria-label={title + ' by day'}>
      {!hasValues ? <p className="no-values">No measurements available</p> :
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={points} margin={{ top: 8, left: 0, right: 14, bottom: 0 }}>
            <Gradient id={id} color={color} />
            <CartesianGrid vertical={false} stroke="#dfe5ef" strokeDasharray="3 4" />
            <XAxis dataKey="date" tickFormatter={v => day(v)} axisLine={false} tickLine={false} interval="preserveStartEnd"
              minTickGap={22} tickMargin={10} tick={{fontSize: 11, fill: '#64748b'}} />
            <YAxis tickFormatter={v => formatAxis(kind, v)} width={kind === 'latency' ? 76 : 54}
              tickCount={5} tickLine={false} axisLine={false} tickMargin={10}
              tick={{fontSize: 11, fill: '#64748b'}} allowDecimals={kind === 'error_rate' || kind === 'cost_usd'} />
            <Tooltip isAnimationActive={false} filterNull={false}
              cursor={{stroke: '#94a3b8', strokeDasharray: '3 3', fill: '#eff6ff'}}
              content={({active, label}) => active ? <Detail kind={kind} data={data}
                index={daily.findIndex(d => d.date === label)} lines={visible} /> : null} />
            {kind !== 'latency' && (kind === 'cost_usd' ? <Bar dataKey={kind} fill={color}
                fillOpacity={visible.length ? 0.55 : 1} maxBarSize={32}
                radius={[3, 3, 0, 0]} isAnimationActive={false} /> :
              <Area dataKey={kind} stroke={color} strokeWidth={2.4} type="monotone"
                dot={dots} fill={'url(#' + id + ')'} activeDot={{r: 4}} isAnimationActive={false} />)}
            {visible.map(({ name, color: stroke, alert }) =>
              <Line key={name} dataKey={d => d.values[name]} name={name} stroke={stroke}
                strokeWidth={alert ? 2.8 : 1.7} strokeDasharray={kind === 'latency' ? undefined : '6 4'}
                type="linear" dot={dots} isAnimationActive={false} activeDot={{ r: 4 }} />)}
          </ComposedChart>
        </ResponsiveContainer>}
    </div>
    {lines.length > 0 && <div className="legend">
      {kind !== 'latency' && <span><i style={{background: color}} />All selected</span>}
      {lines.map(({name, color, alert}) => <button key={name} aria-pressed={!hidden.includes(name)}
        className={alert ? 'flagged' : undefined}
        disabled={kind === 'latency' && visible.length === 1 && visible[0].name === name}
        onClick={() => setHidden(hidden.includes(name) ? hidden.filter(n => n !== name) : [...hidden, name])}>
        {alert ? <TriangleAlert size={13} color={color} aria-label="Needs attention" /> :
          <i style={{background: color}} />}{name}{alert && kind !== 'latency' && <em style={{borderColor:color}} />}</button>)}
    </div>}
  </>
}

export function Charts({ data }: { data: Dashboard }) {
  const [zoom, setZoom] = useState<Kind>()
  const kinds: Kind[] = ['requests', 'error_rate', 'latency', 'cost_usd']
  const key = data.services.map(s => s.service + s.assessment.status).join(',')
  return <div className="grid lg:grid-cols-2 gap-4">
    {kinds.map(kind => <section key={kind} className="panel chart">
      <div className="flex justify-between items-center mb-5">
        <h2>{specs[kind].title}</h2>
        <button className="icon" aria-label={'Expand ' + specs[kind].title}
          onClick={() => setZoom(kind)}><Maximize2 /></button>
      </div>
      <Plot kind={kind} data={data} key={key} />
    </section>)}
    {zoom && <Modal title={specs[zoom].title} close={() => setZoom(undefined)} wide>
      <Plot kind={zoom} data={data} expanded />
    </Modal>}
  </div>
}
