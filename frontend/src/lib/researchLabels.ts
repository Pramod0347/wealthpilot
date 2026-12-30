// How backend research labels are shown. The labels are the backend's own words, so any change
// there needs a change here (see tests/researchLabels.test.ts).

export type Tone = 'good' | 'warn' | 'bad' | 'none'

/** "Bullish (Golden Alignment)", "Bearish Crossover", "Neutral" */
export function trendTone(label: string | null | undefined): Tone {
  if (label?.startsWith('Bullish')) return 'good'
  if (label?.startsWith('Bearish')) return 'bad'
  return 'none'
}

export function trendLabel(label: string | null | undefined): string {
  const tone = trendTone(label)
  return tone === 'good' ? 'Rising' : tone === 'bad' ? 'Falling' : 'Mixed'
}

/** An overbought price has run up fast and an oversold one has dropped fast; neither is good or bad by itself. */
export function rsiTone(condition: string | null | undefined): Tone {
  return condition === 'Overbought' || condition === 'Oversold' ? 'warn' : 'none'
}

export function riskTone(rating: string | null | undefined): Tone {
  if (rating === 'Low Risk') return 'good'
  if (rating === 'Moderate Risk') return 'warn'
  if (rating === 'Elevated Risk') return 'bad'
  return 'none'
}

const INDICATORS: Record<string, { label: string; tone: Tone }> = {
  LOW: { label: 'Low risk', tone: 'good' },
  MODERATE: { label: 'Moderate', tone: 'warn' },
  HIGH: { label: 'High risk', tone: 'bad' },
}

/** Null when the measure is missing or doesn't apply: the value text already says so. */
export function indicatorBadge(status: string): { label: string; tone: Tone } | null {
  return INDICATORS[status] ?? null
}

export const NOT_AVAILABLE = 'Not available'

/** Zero is a real value; only missing is "Not available". */
export function figure(value: number | null | undefined, unit: '%' | 'x' | '' = '', digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return NOT_AVAILABLE
  return `${Number(value.toFixed(digits)).toLocaleString('en-IN', { maximumFractionDigits: digits })}${unit}`
}

/** Strengths and risks are plain text in older reports and sourced in newer ones. */
export function readClaim(claim: string | { text: string; source_ids: string[] }) {
  return typeof claim === 'string' ? { text: claim, source_ids: [] as string[] } : claim
}

/** Today's date in India, YYYY-MM-DD: AI reports are made once per Indian day. */
export function istDay(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}

/** "today, 10:12 am" or "18 Dec, 10:12 am", in Indian time. */
export function madeAt(iso: string, now: Date = new Date()): string {
  const made = new Date(iso)
  const time = made.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })
  if (istDay(made) === istDay(now)) return `today, ${time}`
  const day = made.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })
  return `${day}, ${time}`
}
