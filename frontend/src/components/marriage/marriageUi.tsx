import { useEffect, useRef, type ReactNode } from 'react'
import {
  BedDouble, Building2, Bus, Camera, Car, Flame, Flower2, Gem, Gift, Music, Package, Plane, Shirt, Sofa, Tag, Utensils, X,
  type LucideIcon,
} from 'lucide-react'
import { ApiError } from '../../lib/api'
import { formatINRShort } from '../../lib/format'
import PrivateValue from '../ui/PrivateValue'

export const CARD = 'rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-6'
export const INPUT =
  'w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-teal-400'
export const QUIET =
  'rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'

const ICONS: Record<string, LucideIcon> = {
  venue: Building2,
  catering: Utensils,
  decor: Flower2,
  travel_stay: BedDouble,
  guest_travel: Bus,
  photography: Camera,
  outfits: Shirt,
  entertainment: Music,
  rituals: Flame,
  gifts_favors: Gift,
  gold_jewelry: Gem,
  car: Car,
  furniture: Sofa,
  honeymoon: Plane,
  other: Package,
}

export function CategoryIcon({ category, muted = false }: { category: { key: string; color: string }; muted?: boolean }) {
  const Glyph = ICONS[category.key] ?? Tag
  return (
    <span
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${muted ? 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500' : ''}`}
      style={muted ? undefined : { backgroundColor: `${category.color}22`, color: category.color }}
    >
      <Glyph className="h-5 w-5" />
    </span>
  )
}

export function Money({ value }: { value: number }) {
  return <PrivateValue value={formatINRShort(value)} mask="••••" hideColor />
}

export function num(value: string | number | null | undefined): number {
  return Number(value) || 0
}

export function saveProblem(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Could not save. Check your connection and try again.'
}

export function Problem({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="rounded-xl bg-rose-500/10 px-3 py-2.5 text-xs text-rose-600 dark:text-rose-300">{text}</p>
  ) : null
}

export function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>
      {children}
    </label>
  )
}

/** A panel from the right. The native dialog keeps focus inside and closes on Escape. */
export function SidePanel({ title, icon, aside, onClose, children }: {
  title: string
  icon?: ReactNode
  aside?: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      dialog?.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-md translate-x-0 overflow-hidden border-l border-slate-200 bg-white p-0 text-slate-900 shadow-2xl transition-transform duration-200 ease-out backdrop:bg-slate-950/50 motion-reduce:transition-none starting:translate-x-full dark:border-slate-800 dark:bg-slate-950 dark:text-white"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          {icon}
          <h2 className="min-w-0 flex-1 break-words text-base font-semibold">{title}</h2>
          {aside}
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </dialog>
  )
}
