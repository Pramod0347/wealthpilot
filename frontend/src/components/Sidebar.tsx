import { useEffect, useRef, useState, type FocusEvent } from 'react'
import { Icon, type IconName } from './Icon'
import Logo from './Logo'

type NavPage =
  | 'dashboard' | 'stocks' | 'research' | 'banks' | 'deposits' | 'pfepf' | 'cards' | 'transactions'
  | 'analytics' | 'goals' | 'marriage' | 'policies' | 'tax' | 'reports'

type NavItem = {
  /** Settings has no page yet, so it shows but can't be opened. */
  key: NavPage | 'settings'
  label: string
  icon: IconName
}

const navGroups: { title?: string; items: NavItem[] }[] = [
  { items: [{ key: 'dashboard', label: 'Dashboard', icon: 'dashboard' }] },
  {
    title: 'Money',
    items: [
      { key: 'transactions', label: 'Transactions', icon: 'transactions' },
      { key: 'banks', label: 'Banks', icon: 'banks' },
      { key: 'cards', label: 'Credit Cards', icon: 'cards' },
    ],
  },
  {
    title: 'Investments',
    items: [
      { key: 'stocks', label: 'Stocks', icon: 'stocks' },
      { key: 'research', label: 'Research', icon: 'research' },
      { key: 'deposits', label: 'Deposits', icon: 'deposits' },
      { key: 'pfepf', label: 'PF / EPF', icon: 'pfepf' },
    ],
  },
  {
    title: 'Planning',
    items: [
      { key: 'goals', label: 'Goals', icon: 'goals' },
      { key: 'marriage', label: 'Marriage Plan', icon: 'marriage' },
      { key: 'policies', label: 'Policies', icon: 'policies' },
    ],
  },
  {
    title: 'Insights',
    items: [
      { key: 'analytics', label: 'Analytics', icon: 'analytics' },
      { key: 'tax', label: 'Tax Center', icon: 'tax' },
      { key: 'reports', label: 'Reports', icon: 'reports' },
    ],
  },
]

const settingsItem: NavItem = { key: 'settings', label: 'Settings', icon: 'settings' }

const PINNED_KEY = 'wealthpilot.sidebarPinned'
/** Short waits so brushing past the edge doesn't flick it open or shut. */
const OPEN_DELAY_MS = 90
const CLOSE_DELAY_MS = 220

const FADE = 'transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none'

function readPinned() {
  try {
    return window.localStorage.getItem(PINNED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * A slim icon strip that opens over the page on hover or keyboard focus, or stays open
 * (and takes up its own space) once pinned. Icons keep the same position in both states.
 */
export default function Sidebar({
  className = '',
  activePage,
  onNavigate,
}: {
  className?: string
  activePage: NavPage
  onNavigate: (page: NavPage) => void
}) {
  const [pinned, setPinned] = useState(readPinned)
  const [peeking, setPeeking] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const open = pinned || peeking

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const peek = (next: boolean, delay = 0) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setPeeking(next), delay)
  }

  const togglePinned = () => {
    const next = !pinned
    window.clearTimeout(timer.current)
    setPinned(next)
    setPeeking(false)
    try {
      window.localStorage.setItem(PINNED_KEY, next ? '1' : '0')
    } catch {
      // Private browsing: it just won't be remembered.
    }
  }

  const handleFocus = (event: FocusEvent<HTMLElement>) => {
    // Keyboard focus only: a mouse click shouldn't hold it open.
    if (event.target.matches(':focus-visible')) peek(true)
  }
  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(':hover')) peek(false)
  }

  const renderItem = (item: NavItem) => (
    <NavButton key={item.key} item={item} active={item.key === activePage} open={open} onNavigate={onNavigate} />
  )

  return (
    <div
      className={[
        className,
        // Above the sticky header (z-40), below dialogs (z-50).
        'z-[45] transition-[width] duration-250 ease-out motion-reduce:transition-none',
        pinned ? 'w-56' : 'w-[60px]',
      ].join(' ')}
    >
      <aside
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') peek(true, OPEN_DELAY_MS) }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') peek(false, CLOSE_DELAY_MS) }}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={[
          'absolute inset-y-0 left-0 flex flex-col overflow-hidden px-3 py-4',
          'border-r border-slate-200 bg-white text-slate-700 dark:border-slate-700/30 dark:bg-slate-900 dark:text-slate-300',
          'transition-[width,box-shadow] duration-250 ease-out motion-reduce:transition-none',
          open ? 'w-56' : 'w-[60px]',
          peeking && !pinned ? 'shadow-2xl shadow-slate-900/20 dark:shadow-black/60' : '',
        ].join(' ')}
      >
        {/* Logo: the mark and the full logo cross-fade in the same spot */}
        <div className="relative h-14 shrink-0">
          <div className={['absolute -left-0.5 top-2', FADE, open ? 'opacity-0' : 'opacity-100'].join(' ')}>
            <Logo collapsed />
          </div>
          <div className={['absolute left-0 top-0 w-44', FADE, open ? 'opacity-100' : 'pointer-events-none opacity-0'].join(' ')}>
            <Logo />
          </div>
        </div>

        <nav className="no-scrollbar mt-3 min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {navGroups.map((group) => (
            <div key={group.title ?? 'home'} role="group" aria-label={group.title}>
              {group.title ? (
                <div className="relative mb-1 mt-2.5 h-4" aria-hidden="true">
                  <span
                    className={[
                      'absolute left-[9px] top-0 whitespace-nowrap text-[10px] font-semibold uppercase leading-4 tracking-[0.14em] text-slate-400 dark:text-slate-500',
                      FADE,
                      open ? 'opacity-100' : '-translate-x-1 opacity-0',
                    ].join(' ')}
                  >
                    {group.title}
                  </span>
                  <span
                    className={[
                      'absolute left-2 top-1/2 h-px w-5 bg-slate-200 dark:bg-slate-700/60',
                      FADE,
                      open ? 'opacity-0' : 'opacity-100',
                    ].join(' ')}
                  />
                </div>
              ) : null}
              <div className="flex flex-col gap-0.5">{group.items.map(renderItem)}</div>
            </div>
          ))}
        </nav>

        {/* Settings and the pin stay at the bottom */}
        <div className="mt-2 flex shrink-0 flex-col gap-0.5 border-t border-slate-200 pt-2 dark:border-slate-700/40">
          {renderItem(settingsItem)}
          <button
            type="button"
            onClick={togglePinned}
            aria-pressed={pinned}
            aria-label="Keep sidebar open"
            className={[ROW, 'cursor-pointer', ROW_IDLE].join(' ')}
          >
            <Icon name={pinned ? 'collapse' : 'pin'} className={ROW_ICON} strokeWidth={1.75} />
            <RowLabel open={open}>{pinned ? 'Collapse' : 'Keep open'}</RowLabel>
          </button>
        </div>
      </aside>
    </div>
  )
}

// 9px of padding centres the 18px icon in the closed strip and keeps it there when open.
const ROW = [
  'group relative flex h-8 w-full shrink-0 items-center gap-3 rounded-lg px-[9px] text-left',
  'transition-colors duration-150 motion-reduce:transition-none',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500/40',
].join(' ')
const ROW_IDLE =
  'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
const ROW_ICON =
  'h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-enabled:group-hover:scale-110 group-active:scale-95 motion-reduce:transition-none'

function RowLabel({ open, children }: { open: boolean; children: string }) {
  return (
    <span
      className={[
        'whitespace-nowrap text-[13px] font-medium tracking-[-0.01em]',
        FADE,
        open ? 'opacity-100 group-enabled:group-hover:translate-x-0.5' : '-translate-x-1 opacity-0',
      ].join(' ')}
    >
      {children}
    </span>
  )
}

function NavButton({
  item,
  active,
  open,
  onNavigate,
}: {
  item: NavItem
  active: boolean
  open: boolean
  onNavigate: (page: NavPage) => void
}) {
  const page = item.key === 'settings' ? null : item.key
  return (
    <button
      type="button"
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      onClick={page ? () => onNavigate(page) : undefined}
      disabled={!page}
      className={[
        ROW,
        active
          ? 'cursor-pointer bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300'
          : page
            ? `cursor-pointer ${ROW_IDLE}`
            : 'cursor-default text-slate-400 dark:text-slate-500',
      ].join(' ')}
    >
      <Icon name={item.icon} className={ROW_ICON} strokeWidth={active ? 2 : 1.75} />
      <RowLabel open={open}>{item.label}</RowLabel>
    </button>
  )
}
