export interface Filters {
  service: string[]
  search: string
  start_date: string
  end_date: string
}

export interface Metadata {
  start: string
  end: string
  services: string[]
  regions: string[]
  demo: boolean
}

interface Metrics {
  requests: number | null
  errors: number | null
  error_rate: number | null
  cost_usd: number | null
  observations: number
  costs: number
}

export type Day = Metrics & { date: string }
export interface Change {
  baseline: number | null
  recent: number | null
  delta: number | null
  percent: number | null
  triggered: boolean
  days: [number, number]
}

export interface Service extends Metrics {
  service: string
  region: string | null
  median_daily_p95_ms: number | null
  cost_per_1k: number | null
  assessment: {
    status: 'critical' | 'warning' | 'stable' | 'insufficient'
    error: Change
    latency: Change
  }
}

export interface Dashboard {
  metadata: Metadata
  filters: Filters
  summary: Metrics
  weekly: Partial<Record<'requests' | 'error_rate' | 'cost_usd', Change>>
  daily: Day[]
  alert_series: Record<string, Metrics[]>
  latency_series: Record<string, (number | null)[]>
  services: Service[]
  alerts: string[]
  data_quality: {
    expected: number
    findings: {date: string; service: string; issue: string; action: string}[]
  }
}

export async function getDashboard(query: string, signal: AbortSignal): Promise<Dashboard> {
  const res = await fetch('/api/dashboard?' + query, { signal })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(typeof body?.detail === 'string' ? body.detail : 'Unable to load usage data.')
  }
  return res.json()
}
