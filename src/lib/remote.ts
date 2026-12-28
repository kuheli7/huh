// Server mode: open the app with ?server=ws://localhost:8787 and it talks to server/ over a
// WebSocket instead of running the engine in the browser. The server sends each screen only its
// own view: a teacher gets counts, a student gets their own moments.
import { useSyncExternalStore } from 'react'
import type { Command, Result, StudentView, TeacherView } from './engine'

const browser = globalThis as { window?: { location: { search: string } } }
const url = new URLSearchParams(browser.window?.location.search).get('server')

type ServerMsg =
  | { kind: 'result'; ref: number; ok: boolean; note: string; correct?: boolean }
  | { kind: 'teacher'; code: string; view: TeacherView | null }
  | { kind: 'student'; code: string; anonId: string; view: StudentView | null }

type Request = { line: string; resolve: (result: Result) => void }
const listeners = new Set<() => void>()

// The store expects the reducer's Result, but full engine state stays on the server.
function reply(ok: boolean, note: string, correct?: boolean): Result {
  const result: Result = { state: null as never, ok, note }
  if (correct !== undefined) result.correct = correct
  return result
}

// A socket can watch several rooms, but the server binds it to one role and student id.
function connection(anonId?: string) {
  const role = anonId === undefined ? 'teacher' : 'student'
  const watches = new Map<string, string>()
  const views = new Map<string, TeacherView | StudentView | null>()
  let active: { socket: WebSocket; pending: Map<number, Request> } | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let ref = 0

  function connect() {
    if (active && active.socket.readyState <= WebSocket.OPEN) return active
    clearTimeout(retry)
    const socket = new WebSocket(url!)
    const pending = new Map<number, Request>()
    active = { socket, pending }

    socket.addEventListener('open', () => {
      // The join form can submit before the student screen subscribes.
      for (const line of watches.values()) socket.send(line)
      for (const request of pending.values()) socket.send(request.line)
    })
    socket.addEventListener('message', (e) => {
      const msg = JSON.parse(String(e.data)) as ServerMsg
      if (msg.kind === 'result') {
        pending.get(msg.ref)?.resolve(reply(msg.ok, msg.note, msg.correct))
        pending.delete(msg.ref)
      } else if (active?.socket === socket && msg.kind === role) {
        views.set(msg.code.toUpperCase(), msg.view)
        for (const fn of listeners) fn()
      }
    })
    socket.addEventListener('close', () => {
      // Delivery is uncertain. Never replay a tap or toggle on a replacement socket.
      for (const request of pending.values()) {
        request.resolve(reply(false, 'connection lost'))
      }
      pending.clear()
      if (active?.socket !== socket) return
      active = undefined
      if (watches.size) retry = setTimeout(connect, 1000)
    })
    return active
  }

  function watch(code: string) {
    if (watches.has(code)) return
    const line = JSON.stringify({ kind: 'watch', role, code, anonId })
    watches.set(code, line)
    const { socket } = connect()
    if (socket.readyState === WebSocket.OPEN) socket.send(line)
  }

  function send(cmd: Command): Promise<Result> {
    if (cmd.type !== 'create') watch(cmd.code.toUpperCase())
    const { socket, pending } = connect()
    const n = ++ref
    const line = JSON.stringify({ kind: 'command', ref: n, cmd })
    return new Promise((resolve) => {
      pending.set(n, { line, resolve })
      if (socket.readyState === WebSocket.OPEN) socket.send(line)
    })
  }

  function close() {
    clearTimeout(retry)
    active?.socket.close()
    active = undefined
  }

  return { watch, send, views, close }
}

const connections = new Map<string | undefined, ReturnType<typeof connection>>()

function forRole(anonId?: string) {
  let client = connections.get(anonId)
  if (!client) {
    client = connection(anonId)
    connections.set(anonId, client)
  }
  return client
}

function useView<T>(code: string, anonId?: string): T | null {
  const key = code.toUpperCase()
  const client = url ? forRole(anonId) : null
  client?.watch(key)
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => (client?.views.get(key) as T) ?? null,
  )
}

export const remote = {
  enabled: !!url,
  send(cmd: Command): Promise<Result> {
    return forRole('anonId' in cmd ? cmd.anonId : undefined).send(cmd)
  },
  useTeacher(code: string): TeacherView | null {
    return useView<TeacherView>(code)
  },
  useStudent(code: string, anonId: string): StudentView | null {
    return useView<StudentView>(code, anonId)
  },
  close() {
    for (const client of connections.values()) client.close()
    connections.clear()
  },
}
