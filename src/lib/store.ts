// One shared state for every open tab of the demo, in this browser only:
// saved in localStorage, with other tabs told about changes over a BroadcastChannel.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { initialState, type State } from './state'

const KEY = 'huh:v1'
const ME_KEY = 'huh:me'

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as State
      if (s && s.v === 1) return s
    }
  } catch {
    // fall through to a fresh state
  }
  return initialState()
}

let state: State = load()
const listeners = new Set<() => void>()
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('huh')

function emit() {
  for (const fn of listeners) fn()
}

function reload() {
  state = load()
  emit()
}

channel?.addEventListener('message', reload)
window.addEventListener('storage', (e) => {
  if (e.key === KEY) reload()
})

export function getState(): State {
  return state
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Read the latest saved state, apply the change, save it and tell the other tabs. */
export function update(fn: (s: State) => State): void {
  const next = fn(load())
  localStorage.setItem(KEY, JSON.stringify(next))
  state = next
  emit()
  channel?.postMessage('changed')
}

export function resetDemo(): void {
  update(() => initialState())
}

export function useAppState(): State {
  return useSyncExternalStore(subscribe, getState)
}

/** Re-render every `ms` so the lecture clock moves. */
export function useNow(ms = 500): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** This tab's anonymous student id. Each tab is its own student. */
export function myId(): string {
  let id = sessionStorage.getItem(ME_KEY)
  if (!id) {
    id = `v-${Math.random().toString(36).slice(2, 8)}`
    sessionStorage.setItem(ME_KEY, id)
  }
  return id
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

// ---------- Routing ----------

function readRoute(): string {
  return window.location.hash.replace(/^#/, '') || '/'
}

export function useRoute(): string {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const on = () => {
      setRoute(readRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export function go(path: string): void {
  window.location.hash = path
}
