import { useEffect, useState } from 'react'
import { getDashboard, type Dashboard, type Filters } from './api'

const initial: Filters = { service: [], search: '', start_date: '', end_date: '' }

export function useDashboard() {
  const [filters, setFilters] = useState(initial)
  const [result, setResult] = useState<Dashboard>()
  const [failure, setFailure] = useState('')
  const [pending, setPending] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setPending(true)
    const params = new URLSearchParams()
    filters.service.forEach(name => params.append('service', name))
    if (filters.search.trim()) params.set('search', filters.search.trim())
    if (filters.start_date) params.set('start_date', filters.start_date)
    if (filters.end_date) params.set('end_date', filters.end_date)
    const timer = window.setTimeout(async () => {
      try {
        const response = await getDashboard(params.toString(), controller.signal)
        if (!controller.signal.aborted) {
          setResult(response)
          setFailure('')
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setFailure(error instanceof Error ? error.message : 'Connection failed.')
        }
      } finally {
        if (!controller.signal.aborted) setPending(false)
      }
    }, filters.search ? 220 : 0)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [filters, attempt])

  const update = (patch: Partial<Filters>) => setFilters(current => ({ ...current, ...patch }))
  return { result, pending, failure, filters, update, reset: () => setFilters(initial),
           retry: () => { setPending(true); setAttempt(n => n + 1) } }
}
