// A student's private one-line notes. They live on this device only and are never sent anywhere.
import { useSyncExternalStore } from 'react'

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

export function setNote(code: string, topic: string, text: string): void {
  const t = text.trim().slice(0, 120)
  notes = { ...notes }
  if (t) notes[key(code, topic)] = t
  else delete notes[key(code, topic)]
  localStorage.setItem(KEY, JSON.stringify(notes))
  for (const fn of listeners) fn()
}

export function useNote(code: string, topic: string): string {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => notes[key(code, topic)] ?? '',
  )
}
