/** "17 Feb 2028" from a YYYY-MM-DD date. */
export function formatDay(value: string | null | undefined): string {
  if (!value) return 'no date'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

/** "Dec" or "December" from a YYYY-MM month. */
export function formatMonth(value: string | null | undefined, style: 'short' | 'long' = 'short'): string {
  const [year, month] = (value ?? '').split('-').map(Number)
  if (!year || !month) return value ?? ''
  return new Intl.DateTimeFormat('en-IN', { month: style }).format(new Date(year, month - 1, 1))
}
