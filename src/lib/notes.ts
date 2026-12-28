// A student's private one-line notes. They live on this device only and are never sent anywhere.
import { useState, useSyncExternalStore } from 'react'

const KEY = 'huh:notes'
type Notes = Record<string, string>

function read(): Notes {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Notes
  } catch {
    return {}
  }
}

let notes = read()
const listeners = new Set<() => void>()

window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    notes = read()
    for (const fn of listeners) fn()
  }
})

const key = (code: string, topic: string) => `${code}:${topic}`

// A draft survives a reload, but the next review starts with a blank line.
export function useRecall(code: string, topic: string, due: number | null) {
  const storageKey = `huh:recall:${code}:${due}:${topic}`
  const [draft, setDraft] = useState(() => {
    try {
      return localStorage.getItem(storageKey) ?? ''
    } catch {
      return ''
    }
  })
  function edit(text: string) {
    setDraft(text)
    try {
      if (text) localStorage.setItem(storageKey, text)
      else localStorage.removeItem(storageKey)
    } catch {
      // Keep the in-memory draft when storage is unavailable.
    }
  }
  return [draft, edit] as const
}

export function setNote(code: string, topic: string, text: string): void {
  // The inputs stop at 120 characters. Two notes that "Not this?" joined can be longer.
  const t = text.trim().slice(0, 600)
  notes = { ...notes }
  if (t) notes[key(code, topic)] = t
  else delete notes[key(code, topic)]
  try {
    localStorage.setItem(KEY, JSON.stringify(notes))
  } catch {
    // Keep the note in memory while storage is unavailable.
  }
  for (const fn of listeners) fn()
}

export function readNote(code: string, topic: string): string {
  return notes[key(code, topic)] ?? ''
}

// What a topic's note said before the latest tap there, so the tap's own words can be told apart from it.
// It lasts as long as the tab, so a reload in class doesn't lose it.
interface Before {
  tap: string
  topic: string
  text: string
}
const befores = new Map<string, Before>()
const beforeKey = (code: string) => `huh:note-before:${code}`

function noteBefore(code: string, tap: string): Before | undefined {
  let found = befores.get(code)
  try {
    found ??= JSON.parse(sessionStorage.getItem(beforeKey(code)) ?? 'null') ?? undefined
  } catch {
    // Without it, Undo and "Not this?" leave the notes as they are.
  }
  return found?.tap === tap ? found : undefined
}

/** Remember the topic's note as it is, just before this tap. */
export function startNote(code: string, tap: string, topic: string): void {
  const before = { tap, topic, text: readNote(code, topic) }
  befores.set(code, before)
  try {
    sessionStorage.setItem(beforeKey(code), JSON.stringify(before))
  } catch {
    // Memory is enough until a reload.
  }
}

/** Undo: the note says again what it said before the tap. */
export function undoNote(code: string, tap: string): void {
  const before = noteBefore(code, tap)
  if (before) setNote(code, before.topic, before.text)
}

/** The tap is now about another topic. Its own words go along; a note either topic already had stays there. */
export function carryNote(code: string, tap: string, topic: string): void {
  const before = noteBefore(code, tap)
  if (!before || before.topic === topic) return
  const now = readNote(code, before.topic)
  const kept = before.text && `${before.text}; `
  const own = now === before.text ? '' : now.startsWith(kept) ? now.slice(kept.length) : now
  setNote(code, before.topic, before.text)
  startNote(code, tap, topic)
  const there = readNote(code, topic)
  if (own && own !== there) setNote(code, topic, there ? `${there}; ${own}` : own)
}

export function useNote(code: string, topic: string): string {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => readNote(code, topic),
  )
}
