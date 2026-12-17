import { useId, useState } from 'react'
import { Activity, CircleAlert, DollarSign, Maximize2 } from 'lucide-react'
import {
  Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'
import type { Dashboard, Day } from '../api'
import { count, day, ms, pct, short, usd } from '../format'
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

function Detail({ data, kind, index, lines }: {
  data: Dashboard; kind: Kind; index: number; lines: {name: string; color: string}[]
}) {
  const row = data.daily[index]
  if (!row) return null
  const total = data.services.length
  const observed = kind === 'cost_usd' ? row.costs : row.observations
  return <div className="tip">
    <strong>{day(row.date, true)}</strong>
    {kind === 'latency' ? lines.map(({name, color}) => <div key={name}>
      <span><i style={{background: color}} />{name}</span>
      <b>{ms(data.latency_series[name][index])}</b>
    </div>) : <>
      <div>{specs[kind].title}<b>{kind === 'cost_usd' ? usd(row.cost_usd) :
        kind === 'requests' ? count(row.requests) : pct(row.error_rate, 3)}</b></div>
      {kind === 'error_rate' && <div>Errors<b>{count(row.errors)}</b></div>}
      {observed < total && <p>Partial data · {observed} of {total} services</p>}
    </>}
  </div>
}

function Plot({ kind, data, expanded = false }: {kind: Kind; data: Dashboard; expanded?: boolean}) {
  const id = useId()
  const [hidden, setHidden] = useState<string[]>([])
  const { color, title } = specs[kind]
  const { daily, metadata, latency_series } = data
  const lines = Object.keys(latency_series).map(name =>
    ({name, color: colors[metadata.services.indexOf(name) % colors.length]}))
  const visible = lines.filter(l => !hidden.includes(l.name))
  const points = daily.map((row, i) => ({
    ...row, values: Object.fromEntries(lines.map(({name}) => [name, latency_series[name][i]])),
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
            {kind === 'latency' ? visible.map(({ name, color: stroke }) =>
              <Line key={name} dataKey={d => d.values[name]}
                name={name} stroke={stroke} strokeWidth={2} type="linear" dot={dots}
                isAnimationActive={false} activeDot={{ r: 4 }} />) :
              kind === 'cost_usd' ? <Bar dataKey={kind} fill={color} maxBarSize={32}
                radius={[3, 3, 0, 0]} isAnimationActive={false} /> :
              <Area dataKey={kind} stroke={color} strokeWidth={2.4} type="monotone"
                dot={dots} fill={'url(#' + id + ')'} activeDot={{r: 4}} isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>}
    </div>
    {kind === 'latency' && <div className="legend">
      {lines.map(({name, color}) => <button key={name} aria-pressed={!hidden.includes(name)}
        disabled={visible.length === 1 && visible[0].name === name}
        onClick={() => setHidden(hidden.includes(name) ? hidden.filter(n => n !== name) : [...hidden, name])}>
        <i style={{background: color}} />{name}</button>)}
    </div>}
  </>
}

export function Charts({ data }: { data: Dashboard }) {
  const [zoom, setZoom] = useState<Kind>()
  const kinds: Kind[] = ['requests', 'error_rate', 'latency', 'cost_usd']
  const key = data.services.map(s => s.service).join(',')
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
