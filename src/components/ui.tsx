import { Moon, Sun } from 'lucide-react'
import { useState, useSyncExternalStore, type ButtonHTMLAttributes } from 'react'
import { pressBell, reducedMotion, watchArt } from '../lib/motion'

const THEME_KEY = 'huh:theme'
type Theme = 'light' | 'dark'

function readTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

const themeListeners = new Set<() => void>()
function subscribeTheme(fn: () => void) {
  themeListeners.add(fn)
  return () => themeListeners.delete(fn)
}
function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0a1230' : '#bcdaf0')
  for (const fn of themeListeners) fn()
}
window.addEventListener('storage', (e) => {
  if (e.key === THEME_KEY && (e.newValue === 'light' || e.newValue === 'dark')) applyTheme(e.newValue)
})

export function useTheme(): [Theme, () => void] {
  const theme = useSyncExternalStore(subscribeTheme, readTheme)
  const toggle = () => {
    const next = readTheme() === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      // Still switch themes in this tab.
    }
    applyTheme(next)
  }
  return [theme, toggle]
}

export function ThemeToggle() {
  const [theme, toggle] = useTheme()
  const dark = theme === 'dark'
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label="Dark mode" aria-pressed={dark}>
      {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
    </button>
  )
}

export function Logo({ href = '#/' }: { href?: string }) {
  return (
    <a className="logo" href={href} aria-label="huh? home">
      huh?
    </a>
  )
}

export type ArtName =
  | 'hero'
  | 'mascot-sit'
  | 'mascot-peek'
  | 'mascot-rim'
  | 'mascot-book'
  | 'mascot-teacher'
  | 'mascot-bell-book'
  | 'badge-saved'

/** The felt creature artwork. Decorative: the text next to it carries the meaning. */
export function Art({ name, className, width, height }: { name: ArtName; className?: string; width: number; height: number }) {
  return (
    <img
      ref={watchArt}
      className={className}
      src={`${import.meta.env.BASE_URL}art/${name}.webp`}
      alt=""
      width={width}
      height={height}
      draggable={false}
    />
  )
}

type BellProps = ButtonHTMLAttributes<HTMLButtonElement> & { small?: boolean; label?: string }

// Only the current, already privacy-filtered label is text. The outgoing
// digits are decorative, so screen readers announce the new total once.
export function RollingCount({ label }: { label: string }) {
  const [roll, setRoll] = useState({ from: label, to: label })
  if (roll.to !== label) setRoll({ from: roll.to, to: label })
  if (!/^\d+$/.test(label)) return label
  const previous = /^\d+$/.test(roll.from) ? roll.from : ''
  return (
    <span className="odometer" aria-label={label} role="img">
      {Array.from(label, (digit, i) => {
        const place = label.length - i - 1
        const old = previous.at(-1 - place)
        return (
          <span className="reel" key={place} aria-hidden>
            <span
              key={digit}
              data-old={old !== digit ? old ?? '' : undefined}
              style={{ animationDelay: `calc(var(--roll-delay, 0ms) + ${Math.min(place, 3) * 36}ms)` }}
            >
              {digit}
            </span>
          </span>
        )
      })}
    </span>
  )
}

/** The red (or, in dark mode, yellow) desk-bell dome. */
export function Bell({ small, label = "I'm lost", className = '', onClick, onPointerDown, ...rest }: BellProps) {
  return (
    <button
      type="button"
      className={`bell ${small ? 'small' : ''} ${className}`}
      onPointerDown={(e) => {
        if (e.button === 0 && e.isPrimary) pressBell(e.currentTarget)
        onPointerDown?.(e)
      }}
      onClick={(e) => {
        if (!e.detail) pressBell(e.currentTarget)
        if (!reducedMotion()) navigator.vibrate?.(10)
        onClick?.(e)
      }}
      {...rest}
    >
      <span className="bell-ripple" aria-hidden />
      <span>{label}</span>
    </button>
  )
}
