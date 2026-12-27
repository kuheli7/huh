import { Moon, Sun } from 'lucide-react'
import { useSyncExternalStore, type ButtonHTMLAttributes } from 'react'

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
    localStorage.setItem(THEME_KEY, next)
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
  | 'mascot-book'
  | 'mascot-teacher'
  | 'mascot-bell-book'
  | 'badge-saved'

/** The felt creature artwork. Decorative: the text next to it carries the meaning. */
export function Art({ name, className, width, height }: { name: ArtName; className?: string; width: number; height: number }) {
  return (
    <img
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

/** The red (or, in dark mode, yellow) desk-bell dome. */
export function Bell({ small, label = "I'm lost", className = '', ...rest }: BellProps) {
  return (
    <button type="button" className={`bell ${small ? 'small' : ''} ${className}`} {...rest}>
      <span>{label}</span>
    </button>
  )
}
