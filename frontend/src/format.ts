const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export const count = (n: number | null) => n == null ? '—' : integer.format(n)
export const short = (n: number | null) => n == null ? '—' : compact.format(n)
export const usd = (n: number | null) => n == null ? '—' : money.format(n)
export const pct = (n: number | null, digits = 2) => n == null ? '—' : n.toFixed(digits) + '%'
export const ms = (n: number | null) => n == null ? '—' : count(n) + ' ms'
export function signed(n: number, digits = 1) {
  const value = Math.abs(n)
  if (value && value < 10 ** -digits) return (n > 0 ? '+' : '−') + Number(value.toPrecision(2))
  return (n > 0 ? '+' : n < 0 ? '−' : '') + value.toFixed(digits)
}
export const day = (iso: string, year = false) => new Date(iso + 'T00:00:00Z').toLocaleDateString(
  'en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: year ? 'numeric' : undefined })
export const offset = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10)
export function dateRange(start: string, end: string) {
  if (start === end) return day(end, true)
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  return day(start, start.slice(0, 4) !== end.slice(0, 4)) + ' – ' +
    (sameMonth ? Number(end.slice(-2)) + ', ' + end.slice(0, 4) : day(end, true))
}
