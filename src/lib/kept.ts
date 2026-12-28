import { useSyncExternalStore } from 'react'
import { fromKeepsake, reduce, studentView, type Command, type Keepsake } from './engine'
import type { Attempt, Review } from './lecture'
import { SCENARIOS } from './scenarios'

const KEY = 'huh:kept'
const LIMIT = 40
// Mark phone-only entries so a reconnect can refresh the rest of the class
// without losing local progress or replaying it to the server.
type Entry<T> = T & { local?: true }
interface Saved extends Keepsake {
  attempts: Entry<Attempt>[]
  reviews: Entry<Review>[]
}

export function classKey({ lecture }: Keepsake) {
  return lecture.code + ':' + lecture.date
}

/** One damaged class must not stop the others from opening. */
function opens(k: Saved) {
  try {
    return !!keptView(k, Date.now())
  } catch {
    return false
  }
}

function read(): Saved[] {
  try {
    const list: Saved[] = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return list.filter((k) => Array.isArray(k?.lecture?.topics) && k.lecture.topics.length && !SCENARIOS[k.lecture.code] &&
      k.me && Array.isArray(k.taps) && k.taps.length && Array.isArray(k.explanations) &&
      Array.isArray(k.reviews) && Array.isArray(k.attempts) && opens(k)).slice(0, LIMIT)
  } catch {
    return []
  }
}

let classes = read()
let stored = true
const removed = new Set<string>()
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function emit() {
  for (const fn of listeners) fn()
}

export function reloadKept(key: string | null) {
  if (key !== KEY && key !== null) return
  const next = read()
  for (const k of classes) if (!next.some((n) => classKey(n) === classKey(k))) removed.add(classKey(k))
  classes = next
  stored = true
  emit()
}

export function useKept() {
  return useSyncExternalStore(subscribe, () => classes, () => classes)
}

export function hasKept() {
  return classes.length > 0
}

export function findKept(code: string, date?: string | null) {
  return classes.find((k) => k.lecture.code === code && (!date || k.lecture.date === date))
}

export function isStored(code: string, date: string) {
  return stored && !!findKept(code, date)
}

function write(next: Saved[]) {
  classes = next
  try {
    localStorage.setItem(KEY, JSON.stringify(classes))
    stored = true
  } catch {
    // A full or blocked store can still support this tab's practice.
    stored = false
  }
  emit()
}

export function keep(k: Keepsake) {
  const key = classKey(k)
  if (removed.has(key) || SCENARIOS[k.lecture.code]) return
  const previous = findKept(k.lecture.code, k.lecture.date)
  const next = previous?.me === k.me ? {
    ...k,
    reviews: [...k.reviews, ...previous.reviews.filter((r) => r.local)].sort((a, b) => a.day - b.day),
    attempts: [...k.attempts, ...previous.attempts.filter((a) => a.local)].sort((a, b) => (a.day ?? 0) - (b.day ?? 0)),
  } : k
  const list = [next, ...classes.filter((entry) => classKey(entry) !== key)]
  write(list.sort((a, b) => b.lecture.date.localeCompare(a.lecture.date)).slice(0, LIMIT))
}

export function removeKept(k: Keepsake) {
  // A still-open watch must not put it back on the next class broadcast.
  removed.add(classKey(k))
  write(classes.filter((entry) => classKey(entry) !== classKey(k)))
}

/** Puts back a moment carried by a reminder link. A copy that is already here has newer practice, so it wins. */
export function restoreKept(k: Keepsake) {
  const saved = findKept(k.lecture.code, k.lecture.date)
  const [topic] = k.lecture.topics
  if (SCENARIOS[k.lecture.code] || saved?.lecture.topics.some((t) => t.name === topic.name)) return
  removed.delete(classKey(k))
  const own = <T extends { anonId: string }>(list: T[]) => list.map((entry) => ({ ...entry, anonId: saved?.me ?? k.me }))
  const next: Saved = {
    lecture: { ...k.lecture, topics: [...saved?.lecture.topics ?? [], topic].sort((a, b) => a.start - b.start) },
    me: saved?.me ?? k.me,
    taps: [...saved?.taps ?? [], ...own(k.taps)],
    explanations: [...saved?.explanations ?? [], ...k.explanations],
    reviews: [...saved?.reviews ?? [], ...own(k.reviews)].sort((a, b) => a.day - b.day),
    attempts: [...saved?.attempts ?? [], ...own(k.attempts)].sort((a, b) => (a.day ?? 0) - (b.day ?? 0)),
  }
  const list = [next, ...classes.filter((entry) => entry !== saved)]
  write(list.sort((a, b) => b.lecture.date.localeCompare(a.lecture.date)).slice(0, LIMIT))
}

/** The server says this student has no lost moment in the class any more: they undid their only tap. */
export function forgetKept(code: string, date: string, me: string) {
  const saved = findKept(code, date)
  if (saved?.me === me) write(classes.filter((entry) => entry !== saved))
}

export function keptView(k: Keepsake, now: number) {
  return studentView(fromKeepsake(k), k.lecture.code, k.me, now)!
}

export function practise(k: Keepsake, cmd: Extract<Command, { type: 'answer' | 'review' }>, now: number) {
  const saved = findKept(cmd.code, k.lecture.date)
  if (!saved || saved.me !== cmd.anonId || classKey(saved) !== classKey(k)) return false
  const result = reduce(fromKeepsake(saved), cmd, now)
  if (!result.ok) return false
  const room = result.state.rooms[cmd.code]
  const next: Saved = cmd.type === 'answer'
    ? { ...saved, attempts: [...saved.attempts, { ...room.attempts!.at(-1)!, local: true }] }
    : { ...saved, reviews: [...saved.reviews, { ...room.reviews.at(-1)!, local: true }] }
  write(classes.map((entry) => entry === saved ? next : entry))
  return true
}
