// Server mode: open the app with ?server=ws://localhost:8787 and it talks to server/ over a
// WebSocket instead of running the engine in the browser. The server sends each screen only its
// own view: a teacher gets counts, a student gets their own moments.
import { useSyncExternalStore } from 'react'
import type { Command, Result, StudentView, TeacherView } from './engine'

const url = new URLSearchParams(window.location.search).get('server')

type ServerMsg =
  | { kind: 'result'; ref: number; ok: boolean; note: string }
  | { kind: 'teacher'; code: string; view: TeacherView | null }
  | { kind: 'student'; code: string; anonId: string; view: StudentView | null }

let socket: WebSocket | null = null
let ref = 0
const pending = new Map<number, (r: Result) => void>()
const views = new Map<string, TeacherView | StudentView | null>()
const listeners = new Set<() => void>()
const wanted = new Set<string>()

function connect(): WebSocket {
  if (socket && socket.readyState <= 1) return socket
  socket = new WebSocket(url!)
  socket.addEventListener('open', () => {
    for (const w of wanted) socket!.send(w)
  })
  socket.addEventListener('message', (e) => {
    const msg = JSON.parse(String(e.data)) as ServerMsg
    if (msg.kind === 'result') {
      pending.get(msg.ref)?.({ state: null as never, ok: msg.ok, note: msg.note })
      pending.delete(msg.ref)
    } else {
      const key = msg.kind === 'teacher' ? `t:${msg.code}` : `s:${msg.code}:${msg.anonId}`
      views.set(key, msg.view)
      for (const fn of listeners) fn()
    }
  })
  socket.addEventListener('close', () => setTimeout(connect, 1000))
  return socket
}

function watch(hello: object, key: string) {
  const line = JSON.stringify(hello)
  if (!wanted.has(line)) {
    wanted.add(line)
    const s = connect()
    if (s.readyState === 1) s.send(line)
  }
  return key
}

function useView<T>(key: string | null): T | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => (key ? ((views.get(key) as T) ?? null) : null),
  )
}

export const remote = {
  enabled: !!url,
  send(cmd: Command): Promise<Result> {
    const n = ++ref
    connect().send(JSON.stringify({ kind: 'command', ref: n, cmd }))
    return new Promise((resolve) => pending.set(n, resolve))
  },
  useTeacher(code: string): TeacherView | null {
    return useView<TeacherView>(url ? watch({ kind: 'watch', role: 'teacher', code }, `t:${code}`) : null)
  },
  useStudent(code: string, anonId: string): StudentView | null {
    return useView<StudentView>(url ? watch({ kind: 'watch', role: 'student', code, anonId }, `s:${code}:${anonId}`) : null)
  },
}
