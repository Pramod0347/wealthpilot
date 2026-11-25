const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const shortInrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
})

const pctFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
})

export function formatINR(value: number) {
  return inrFormatter.format(value)
}

export function formatINRShort(value: number) {
  const abs = Math.abs(value)
  const suffix = abs >= 10000000 ? ' Cr' : abs >= 100000 ? ' L' : ''
  const scaled = abs >= 10000000 ? value / 10000000 : abs >= 100000 ? value / 100000 : value
  const formatted = shortInrFormatter.format(scaled)
  return `${formatted}${suffix}`
}

export function formatUSD(value: number) {
  return usdFormatter.format(value)
}

export function formatNativeMoney(value: number, currency: string = 'INR') {
  if (currency === 'USD') {
    return formatUSD(value)
  }
  return formatINR(value)
}

export function formatPct(value: number) {
  return `${pctFormatter.format(Math.abs(value))}%`
}

export function formatSignedPct(value: number) {
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  return `${sign}${pctFormatter.format(Math.abs(value))}%`
}

export function getTrendTone(value: number) {
  if (value > 0) return 'positive'
  if (value < 0) return 'negative'
  return 'neutral'
}

export function getTrendClass(value: number, positiveClass = 'text-emerald-400', negativeClass = 'text-rose-400', neutralClass = 'text-slate-300') {
  const tone = getTrendTone(value)
  if (tone === 'positive') return positiveClass
  if (tone === 'negative') return negativeClass
  return neutralClass
}

export function formatCrores(valCr: number | null | undefined): string {
  if (valCr === null || valCr === undefined || isNaN(valCr)) {
    return 'N/A'
  }
  const abs = Math.abs(valCr)
  if (abs >= 100000) {
    // 1 Lakh Crore = 100,000 Crores
    const lakhCr = valCr / 100000
    return `₹${lakhCr.toFixed(2)} Lakh Cr`
  }
  if (abs >= 1) {
    return `₹${valCr.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 })} Cr`
  }
  return `₹${valCr.toFixed(2)} Cr`
}

export function formatRawINRToCrores(rawInr: number | null | undefined): string {
  if (rawInr === null || rawInr === undefined || isNaN(rawInr)) {
    return 'N/A'
  }
  return formatCrores(rawInr / 10000000)
}

