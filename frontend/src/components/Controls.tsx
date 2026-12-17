import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, Check, ChevronDown, Layers, RotateCcw, Search, X } from 'lucide-react'
import type { Filters, Metadata } from '../api'
import { dateRange, offset } from '../format'

export function Modal({ title, close, children, wide = false }: {
  title: string; close: () => void; children: ReactNode; wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={ref} aria-labelledby={id} onCancel={close}
    onClick={e => { if (e.target === ref.current) close() }} className={wide ? 'wide' : ''}>
    <div className="p-5 sm:p-7">
      <div className="flex items-center justify-between gap-2 mb-5">
        <h2 id={id} className="text-lg">{title}</h2>
        <button className="icon" aria-label="Close dialog" onClick={close}><X /></button>
      </div>
      {children}
    </div>
  </dialog>
}

function Dropdown({ label, children }: {
  label: ReactNode; children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  function close() { setOpen(false); trigger.current?.focus() }
  return <div className="dropdown" ref={ref} onKeyDown={e => { if (e.key === 'Escape') close() }}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
    <button ref={trigger} className="control" aria-expanded={open} onClick={() => setOpen(!open)}>
      {label}<ChevronDown size={14} />
    </button>
    {open && <div className="menu">{children(close)}</div>}
  </div>
}

function Dates({ start, end, meta, apply }: {
  start: string; end: string; meta: Metadata; apply: (from: string, to: string) => void
}) {
  const [from, setFrom] = useState(start)
  const [to, setTo] = useState(end)
  return <form onSubmit={e => { e.preventDefault(); apply(from, to) }} className="grid gap-3">
    <div className="flex gap-2">
      {[7, 14, 30].map(n => <button key={n} type="button" className="preset"
        onClick={() => {
          const first = offset(meta.end, 1 - n)
          apply(first < meta.start ? meta.start : first, meta.end)
        }}>Last {n}d</button>)}
    </div>
    <label>Start date<input required type="date" min={meta.start} max={meta.end}
      value={from} onChange={e => setFrom(e.target.value)} /></label>
    <label>End date<input required type="date" min={meta.start} max={meta.end}
      value={to} onChange={e => setTo(e.target.value)} /></label>
    {from > to && <p role="alert">Start must be on or before end.</p>}
    <button className="primary" disabled={!from || !to || from > to}>Apply dates</button>
  </form>
}

type Props = {
  meta: Metadata; filters: Filters; update: (patch: Partial<Filters>) => void; reset: () => void
}

export function Controls({ meta, filters, update, reset }: Props) {
  const active = filters.service
  const start = filters.start_date || meta.start
  const end = filters.end_date || meta.end
  const changed = !!(filters.search || active.length || start !== meta.start || end !== meta.end)
  return <div className="controls">
    <label className="control search">
      <Search /><input type="search" aria-label="Search services" placeholder="Search services"
        maxLength={100} value={filters.search} onChange={e => update({ search: e.target.value })} />
    </label>
    <Dropdown label={<><Layers /><span>{active.length === 0 ? 'All services' :
      active.length === 1 ? active[0] : active.length + ' services'}</span></>}>
      {close => <>
        <button className="option" onClick={() => { update({service: []}); close() }}>
          All services {!active.length && <Check />}</button>
        {meta.services.map(name => <label className="option" key={name}>
          <input type="checkbox" checked={active.includes(name)} onChange={e =>
            update({ service: e.target.checked ? [...active, name] : active.filter(s => s !== name) })} />
          {name}
        </label>)}
      </>}
    </Dropdown>
    <Dropdown label={<><CalendarDays />{dateRange(start, end)}</>}>
      {close => <Dates start={start} end={end} meta={meta} apply={(start_date, end_date) => {
        update({ start_date, end_date }); close()
      }} />}
    </Dropdown>
    {changed && <button className="control reset" aria-label="Reset filters" title="Reset filters"
      onClick={reset}><RotateCcw /></button>}
  </div>
}
