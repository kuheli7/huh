// The client side of Huh. Screens send commands and render views.
// Local mode (the default, and the one on GitHub Pages): the engine runs inside the browser as a
// simulated server. Every tab of this browser shares it through localStorage, and a BroadcastChannel
// tells the other tabs when something changed. Commands wait a short, random network delay, and
// each one is written to a server log the demo page shows.
import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  initialEngine,
  reduce,
  scenarioFor,
  studentView,
  teacherView,
  type Command,
  type EngineState,
  type Result,
  type StudentView,
  type TeacherView,
} from './engine'
import { remote } from './remote'
import { hasKept, reloadKept } from './kept'
import { DEFAULT_CODE } from './scenarios'

// v3: built-in demo rooms changed shape (they open at the held minute), so earlier saved rooms are dropped.
const KEY = 'huh:v3'
const ME_KEY = 'huh:me'
const CODE_KEY = remote.enabled ? 'huh:live-code' : 'huh:code'

function load(): EngineState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as EngineState
      if (s && s.v === 2 && s.rooms && s.custom) return s
    }
  } catch {
    // fall through to a fresh state
  }
  return initialEngine()
}

try {
  localStorage.removeItem('huh:v1') // the first prototype's state
  if (localStorage.getItem('huh:v2') !== null) {
    // Rooms saved by the previous build, and the class code they used, would reopen an old demo.
    localStorage.removeItem('huh:v2')
    localStorage.removeItem(CODE_KEY)
  }
} catch {
  // private mode: nothing to clean
}

let state: EngineState = load()
const listeners = new Set<() => void>()
function openChannel() {
  try {
    return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('huh-v3')
  } catch {
    return null
  }
}
const channel = openChannel()

function emit() {
  for (const fn of listeners) fn()
}

// ---------- The server log ----------

export interface LogEntry {
  id: number
  t: number
  line: string
  ok: boolean
  ms: number
}

let log: LogEntry[] = []
let logSeq = 0
const logListeners = new Set<() => void>()

function pushLog(e: LogEntry) {
  if (log.some((x) => x.id === e.id && x.t === e.t)) return
  log = [...log, e].slice(-60)
  for (const fn of logListeners) fn()
}

export function useServerLog(): LogEntry[] {
  return useSyncExternalStore(
    (fn) => {
      logListeners.add(fn)
      return () => logListeners.delete(fn)
    },
    () => log,
  )
}

/** A short, stable tag for an anonymous id, so the log never shows the id itself. */
function tag(anonId: string): string {
  let h = 0
  for (const c of anonId) h = (h * 33 + c.charCodeAt(0)) >>> 0
  return `#${h.toString(36).slice(-4)}`
}

function describe(cmd: Command, r: Result): string {
  const who = 'anonId' in cmd ? `student ${tag(cmd.anonId)}` : 'teacher'
  const path: Record<Command['type'], string> = {
    join: 'POST /join',
    tap: 'POST /tap',
    undo: 'DELETE /tap',
    private: 'PATCH /tap',
    reason: 'PATCH /tap',
    topic: 'PATCH /tap',
    explain: 'POST /explanation',
    helped: 'POST /helped',
    better: 'POST /better',
    answer: 'POST /answer',
    review: 'POST /check',
    clock: 'POST /clock',
    restart: 'POST /restart',
    day: 'POST /day',
    mark: 'POST /mark',
    hide: 'POST /hide',
    check: 'POST /tick',
  teach: 'POST /teacher-answer',
    limit: 'POST /alert-limit',
    recap: 'POST /recap',
    ack: 'POST /ack',
    nextTopic: 'POST /next-topic',
    stay: 'POST /stay',
    create: 'POST /lecture',
  }
  return `${path[cmd.type]} ${cmd.code ?? ''} from ${who}: ${r.ok ? r.note : `refused, ${r.note}`}`
}

// ---------- Sync between tabs ----------

type Msg = { kind: 'state' } | { kind: 'log'; entry: LogEntry }

channel?.addEventListener('message', (e: MessageEvent<Msg>) => {
  if (e.data?.kind === 'state') {
    state = load()
    emit()
  } else if (e.data?.kind === 'log') pushLog(e.data.entry)
})

window.addEventListener('storage', (e) => {
  reloadKept(e.key)
  if (e.key === KEY) {
    state = load()
    emit()
  }
})

export function getState(): EngineState {
  return state
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Send a command to the server. Resolves with what the server said. */
export function dispatch(cmd: Command): Promise<Result> {
  if (remote.enabled) return remote.send(cmd)
  const ms = 25 + Math.round(Math.random() * 95)
  return new Promise((resolve) => {
    setTimeout(() => {
      const now = Date.now()
      const r = reduce(load(), cmd, now)
      if (r.ok && r.state !== state) {
        localStorage.setItem(KEY, JSON.stringify(r.state))
        state = r.state
        emit()
        channel?.postMessage({ kind: 'state' } satisfies Msg)
      }
      const entry: LogEntry = { id: ++logSeq + Math.random(), t: now, line: describe(cmd, r), ok: r.ok, ms }
      pushLog(entry)
      channel?.postMessage({ kind: 'log', entry } satisfies Msg)
      resolve(r)
    }, ms)
  })
}

export function resetAll(): void {
  localStorage.removeItem(KEY)
  state = initialEngine()
  emit()
  channel?.postMessage({ kind: 'state' } satisfies Msg)
}

// ---------- Views ----------

/** Re-render every `ms` so the lecture clock moves. */
export function useNow(ms = 500): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, ms)
    // Behind the teacher's slides the browser slows this timer to once a minute, but a tap still arrives at once.
    const stop = subscribe(tick)
    return () => {
      clearInterval(id)
      stop()
    }
  }, [ms])
  return now
}

export function useEngine(): EngineState {
  return useSyncExternalStore(subscribe, getState)
}

export function useTeacherView(code: string): TeacherView | null {
  const s = useEngine()
  const now = useNow()
  const r = remote.useTeacher(code)
  return remote.enabled ? r : teacherView(s, code, now)
}

export function useStudentView(code: string): StudentView | null {
  const s = useEngine()
  const now = useNow()
  const me = myId()
  const r = remote.useStudent(code, me)
  return remote.enabled ? r : studentView(s, code, me, now)
}

export function codeExists(code: string): boolean {
  return remote.enabled ? true : !!scenarioFor(state, code)
}

// ---------- Identity ----------

let tabId: string | undefined
let tabCode: string | undefined

/** One anonymous student per browser profile, including after the tab closes. */
export function myId(): string {
  if (tabId) return tabId
  try {
    // Preserve moments from a tab that was already open before the storage change.
    tabId = localStorage.getItem(ME_KEY) ?? sessionStorage.getItem(ME_KEY) ?? undefined
  } catch {
    // Storage may be blocked entirely.
  }
  tabId ??= `v-${crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36), '')}`.slice(0, 14)
  try {
    localStorage.setItem(ME_KEY, tabId)
  } catch {
    // Keep the same identity for this tab.
  }
  return tabId
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

/** The class code this tab is in. */
export function myCode(): string {
  const code = routeCode() ?? tabCode
  if (code) return code
  try {
    return sessionStorage.getItem(CODE_KEY) ?? DEFAULT_CODE
  } catch {
    return DEFAULT_CODE
  }
}

export function setMyCode(code: string): void {
  tabCode = code.toUpperCase()
  try {
    sessionStorage.setItem(CODE_KEY, tabCode)
  } catch {
    // The route and in-memory class code still work.
  }
}

// ---------- Routing ----------

function readRoute(): string {
  const route = window.location.hash.replace(/^#/, '') || '/'
  if (remote.enabled && route.split('?')[0] === '/demo' && !new URLSearchParams(location.search).has('server')) {
    location.replace(location.pathname + '#' + route)
    return '/'
  }
  if (remote.enabled && route.startsWith('/teacher?')) {
    const params = new URLSearchParams(route.split('?')[1])
    const key = params.get('key')
    const code = params.get('code')?.toUpperCase()
    if (key !== null) {
      params.delete('key')
      const clean = '/teacher?' + params
      try {
        if (code && /^[A-Z0-9]{4}$/.test(code)) remote.openTeacher(code, key.toUpperCase(), true)
      } finally {
        history.replaceState(history.state, '', '#' + clean)
      }
      return clean
    }
  }
  return route
}

export function routeCode(): string | null {
  const q = readRoute().split('?')[1] ?? ''
  return new URLSearchParams(q).get('code')?.toUpperCase() ?? null
}

export function useRoute(): string {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const on = async (event: HashChangeEvent) => {
      const next = readRoute()
      const { changeView, goesBack } = await import('./motion')
      changeView(() => {
        setRoute(next)
        window.scrollTo(0, 0)
      }, goesBack(new URL(event.oldURL).hash.slice(1) || '/', next))
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export function go(path: string): void {
  // Keep the demo's skip button inside its class when the library is present.
  window.location.hash = path === '/moments' && !remote.enabled && hasKept() ? path + '?code=' + myCode() : path
}
