/** Today as YYYY-MM-DD on the user's own clock. toISOString() is UTC, which is
 *  still yesterday in India until 5:30 am. */
export function todayISO(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
