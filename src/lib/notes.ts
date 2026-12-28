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
  const t = text.trim().slice(0, 120)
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

export function useNote(code: string, topic: string): string {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => readNote(code, topic),
  )
}
