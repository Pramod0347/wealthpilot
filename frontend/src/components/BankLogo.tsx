import { siAxisbank, siHdfcbank, siIcicibank, type SimpleIcon } from 'simple-icons'

const BANK_LOGOS: Array<{ match: RegExp; icon: SimpleIcon }> = [
  { match: /axis/, icon: siAxisbank },
  { match: /hdfc/, icon: siHdfcbank },
  { match: /icici/, icon: siIcicibank },
]

function getBankIcon(bankName: string, cardName: string) {
  const normalized = `${bankName} ${cardName}`.toLowerCase()
  return BANK_LOGOS.find(({ match }) => match.test(normalized))?.icon
}

function getMonogram(bankName: string) {
  const normalized = bankName.toLowerCase()
  if (normalized.includes('state bank') || /\bsbi\b/.test(normalized)) return 'SBI'
  if (normalized.includes('kotak')) return 'KOT'
  if (normalized.includes('onecard')) return 'ONE'
  if (normalized.includes('idfc')) return 'IDF'
  if (normalized.includes('baroda')) return 'BOB'
  if (/\bau\b/.test(normalized)) return 'AU'

  const words = bankName
    .replace(/\b(bank|limited|ltd|financial|services|of|the)\b/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  return words.length > 1
    ? words.slice(0, 3).map((word) => word[0]).join('').toUpperCase()
    : (words[0] || bankName).slice(0, 3).toUpperCase()
}

type BankLogoProps = {
  bankName: string
  cardName?: string
  className?: string
}

export default function BankLogo({ bankName, cardName = '', className = '' }: BankLogoProps) {
  const icon = getBankIcon(bankName, cardName)

  return (
    <span
      role="img"
      aria-label={`${bankName} logo`}
      className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-lg bg-white p-1 ${className}`}
    >
      {icon ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-full w-full"
          fill="currentColor"
          style={{ color: `#${icon.hex}` }}
        >
          <path d={icon.path} />
        </svg>
      ) : (
        <span className="text-[9px] font-black leading-none tracking-tight text-slate-800">
          {getMonogram(bankName)}
        </span>
      )}
    </span>
  )
}
