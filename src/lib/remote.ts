/// <reference types="vite/client" />
import { useSyncExternalStore } from 'react'
import type { Command, Keepsake, Result, StudentView, TeacherView } from './engine'
import { forgetKept, keep } from './kept'
import { newTeacherKey, validTeacherKey } from './teacherKey'

const browser = globalThis as { window?: { location: { search: string } } }
const query = new URLSearchParams(browser.window?.location.search)
const configured = import.meta.env.VITE_LIVE_SERVER?.trim()
const url = query.get('server') ?? (query.has('live') ? configured : undefined)
export const liveAvailable = !!configured
export const live = !!url
export const liveSearch = query.has('server') ? '?server=' + encodeURIComponent(url!) : '?live'
export const connecting = 'Connecting. This can take up to a minute.'

// Never send a saved key to a different endpoint supplied in a ?server link.
const endpoint = url ?? configured
// With full or blocked storage, the class still runs until this tab closes.
const unsaved = new Map<string, string>()
function remember(code: string, key: string) {
  try {
    localStorage.setItem('huh:key:' + code, key)
    localStorage.setItem('huh:server:' + code, endpoint!)
  } catch {
    unsaved.set(code, key)
  }
}

export function teacherKey(code: string) {
  if (unsaved.has(code)) return unsaved.get(code)
  if (globalThis.localStorage?.getItem('huh:server:' + code) === endpoint) {
    return localStorage.getItem('huh:key:' + code) ?? undefined
  }
}

type ServerMsg =
  | { kind: 'result'; ref: number; ok: boolean; note: string; correct?: boolean }
  | { kind: 'teacher'; code: string; view: TeacherView | null; note?: string }
  | { kind: 'student'; code: string; anonId: string; view: StudentView | null; note?: string; keepsake?: Keepsake | null }

// Free hosting sleeps after 15 minutes without a message coming in. A quiet lecture must not end that way.
const KEEP_AWAKE = 4 * 60_000

type Request = { line: string; resolve: (result: Result) => void }
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function emit() {
  for (const fn of listeners) fn()
}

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
  const candidates = new Map<string, string>()
  const views = new Map<string, TeacherView | StudentView | null>()
  const current = new Set<string>()
  const errors = new Map<string, string>()
  let reconnecting = false
  let active: { socket: WebSocket; pending: Map<number, Request> } | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let ref = 0

  function connect(pending = new Map<number, Request>(), started = Date.now()) {
    if (active && (retry || active.socket.readyState <= WebSocket.OPEN)) return active
    clearTimeout(retry)
    retry = undefined
    const socket = new WebSocket(endpoint!)
    let opened = false
    active = { socket, pending }

    socket.addEventListener('open', () => {
      opened = true
      current.clear()
      reconnecting = false
      emit()
      // The join form can submit before the student screen subscribes.
      for (const line of watches.values()) socket.send(line)
      for (const request of pending.values()) socket.send(request.line)
      const awake = setInterval(() => socket.send('{"kind":"awake"}'), KEEP_AWAKE)
      socket.addEventListener('close', () => clearInterval(awake))
    })
    socket.addEventListener('message', (e) => {
      const msg = JSON.parse(String(e.data)) as ServerMsg
      if (msg.kind === 'result') {
        pending.get(msg.ref)?.resolve(reply(msg.ok, msg.note, msg.correct))
        pending.delete(msg.ref)
      } else if (active?.socket === socket && msg.kind === role) {
        const code = msg.code.toUpperCase()
        const candidate = candidates.get(code)
        if (candidate && msg.view) remember(code, candidate)
        candidates.delete(code)
        views.set(code, msg.view)
        current.add(code)
        if (msg.kind === 'student' && msg.view && msg.keepsake === null) forgetKept(code, msg.view.lecture.date, anonId!)
        if (msg.kind === 'student' && msg.view && !msg.view.demo && msg.keepsake &&
            msg.keepsake.me === anonId && msg.keepsake.lecture.code === code && msg.keepsake.lecture.date === msg.view.lecture.date) {
          keep(msg.keepsake)
        }
        if (msg.view) errors.delete(code)
        else {
          errors.set(code, msg.note ?? `No class has the code ${code}.`)
          watches.delete(code)
        }
        emit()
      }
    })
    socket.addEventListener('close', () => {
      // A sleeping server may reject the handshake. Only unsent frames can wait for it.
      if (!opened && active?.socket === socket && Date.now() - started < 60_000) {
        retry = setTimeout(() => {
          active = undefined
          connect(pending, started)
        }, 1500)
        return
      }
      // Delivery is uncertain. Never replay a tap or toggle on a replacement socket.
      for (const request of pending.values()) {
        request.resolve(reply(false, 'connection lost'))
      }
      pending.clear()
      if (active?.socket !== socket) return
      active = undefined
      if (watches.size) {
        reconnecting = true
        retry = setTimeout(connect, 1000)
      }
      emit()
    })
    return active
  }

  function watch(code: string, retryWatch = false, candidate?: string) {
    if (!retryWatch && (watches.has(code) || errors.has(code))) return
    if (!/^[A-Z0-9]{4}$/.test(code)) {
      errors.set(code, 'Enter a four-character class code.')
      return
    }
    errors.delete(code)
    views.delete(code)
    if (candidate) candidates.set(code, candidate)
    const key = role === 'teacher' ? candidate ?? teacherKey(code) : undefined
    const line = JSON.stringify({ kind: 'watch', role, code, anonId, key })
    watches.set(code, line)
    const { socket } = connect()
    if (socket.readyState === WebSocket.OPEN) socket.send(line)
  }

  async function send(cmd: Command): Promise<Result> {
    const code = cmd.code.toUpperCase()
    const key = cmd.type === 'create' ? newTeacherKey() : role === 'teacher' ? teacherKey(code) : undefined
    if (cmd.type !== 'create') watch(code, errors.has(code))
    const { socket, pending } = connect()
    const n = ++ref
    const line = JSON.stringify({ kind: 'command', ref: n, cmd, key })
    const result = await new Promise<Result>((resolve) => {
      pending.set(n, { line, resolve })
      if (socket.readyState === WebSocket.OPEN) socket.send(line)
    })
    if (result.ok && cmd.type === 'create') {
      remember(code, key!)
      errors.delete(code)
    }
    return result
  }

  function close() {
    clearTimeout(retry)
    for (const request of active?.pending.values() ?? []) request.resolve(reply(false, 'connection lost'))
    active?.socket.close()
    active = undefined
  }

  function status(code: string) {
    return errors.get(code) ?? (!views.has(code) ? connecting : reconnecting ? 'Reconnecting' : '')
  }
  function connectedView(code: string) {
    if (!active || active.socket.readyState !== WebSocket.OPEN || !current.has(code)) return null
    return views.get(code) ?? null
  }
  return { watch, send, views, status, connectedView, close }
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
  return useSyncExternalStore(subscribe, () => (client?.views.get(key) as T) ?? null)
}

export const remote = {
  enabled: live,
  openTeacher(code: string, key: string, fromLink = false) {
    if (!live || !validTeacherKey(key)) return
    // Keep a fresh link through a cold start or reload. Never overwrite an
    // existing key with a typo until the server accepts the replacement.
    if (fromLink && !teacherKey(code)) remember(code, key)
    forRole().watch(code, true, teacherKey(code) === key ? undefined : key)
    emit()
  },
  useStatus(code: string, anonId?: string) {
    const client = forRole(anonId)
    client.watch(code)
    return useSyncExternalStore(subscribe, () => client.status(code))
  },
  send(cmd: Command): Promise<Result> {
    if (cmd.type === 'explain' && cmd.media) return Promise.resolve(reply(false, 'Send text only.'))
    return forRole('anonId' in cmd ? cmd.anonId : undefined).send(cmd)
  },
  useTeacher(code: string): TeacherView | null {
    return useView<TeacherView>(code)
  },
  useStudent(code: string, anonId: string): StudentView | null {
    return useView<StudentView>(code, anonId)
  },
  // A saved class is usable immediately. Only switch to a current server view
  // after the watch succeeds, never a stale view left over from a disconnect.
  useConnectedStudent(code: string, anonId: string) {
    const client = live ? forRole(anonId) : null
    try {
      client?.watch(code)
    } catch {
      // The browser may block the socket before it can emit a close event.
    }
    return useSyncExternalStore(subscribe, () => (client?.connectedView(code) as StudentView | null) ?? null)
  },
  close() {
    for (const client of connections.values()) client.close()
    connections.clear()
  },
}
