// The demo's whole state and the actions on it, as plain functions.
import {
  LECTURE,
  SEED_EXPLANATIONS,
  SEED_TAPS,
  SIM_STUDENTS,
  type Explanation,
  type Note,
  type Reason,
  type Review,
  type Tap,
} from './lecture'

export interface Clock {
  running: boolean
  startedAt: number // ms, when the clock last started running
  startMinute: number // lecture minute at startedAt
  msPerMinute: number
}

export interface State {
  v: 1
  taps: Tap[] // real taps only; the simulated class lives in SEED_TAPS
  explanations: Explanation[] // real ones
  helped: { id: string; anonId: string }[] // real "this helped" marks
  reviews: Review[]
  notes: Note[]
  joined: string[]
  marks: string[] // topics the teacher marked for the recap
  hidden: string[] // explanation ids the teacher hid
  recapDay: number | null // the day the teacher shared the recap with the class
  clock: Clock
  day: number // demo day: days after the lecture
}

export const DEMO_START_MINUTE = 19
export const DEMO_MS_PER_MINUTE = 5000

export function initialState(): State {
  return {
    v: 1,
    taps: [],
    explanations: [],
    helped: [],
    reviews: [],
    notes: [],
    joined: [],
    marks: [],
    hidden: [],
    recapDay: null,
    clock: { running: false, startedAt: 0, startMinute: DEMO_START_MINUTE, msPerMinute: DEMO_MS_PER_MINUTE },
    day: 0,
  }
}

// ---------- Clock ----------

export function currentMinute(clock: Clock, now: number): number {
  if (!clock.running) return clock.startMinute
  const m = clock.startMinute + Math.floor((now - clock.startedAt) / clock.msPerMinute)
  return Math.min(m, LECTURE.length)
}

export function play(s: State, now: number): State {
  if (s.clock.running) return s
  return { ...s, clock: { ...s.clock, running: true, startedAt: now } }
}

export function pause(s: State, now: number): State {
  if (!s.clock.running) return s
  return { ...s, clock: { ...s.clock, running: false, startMinute: currentMinute(s.clock, now) } }
}

export function setMinute(s: State, minute: number, now: number): State {
  const m = Math.max(0, Math.min(minute, LECTURE.length))
  return { ...s, clock: { ...s.clock, startMinute: m, startedAt: now, running: s.clock.running && m < LECTURE.length } }
}

export function isOver(s: State, now: number): boolean {
  return currentMinute(s.clock, now) >= LECTURE.length
}

// ---------- Class ----------

export function join(s: State, anonId: string): State {
  return s.joined.includes(anonId) ? s : { ...s, joined: [...s.joined, anonId] }
}

export function classSize(s: State): number {
  return SIM_STUDENTS.length + s.joined.length
}

export function addTap(s: State, tap: Tap): State {
  return { ...s, taps: [...s.taps, tap] }
}

export function undoTap(s: State, id: string): State {
  return { ...s, taps: s.taps.filter((t) => t.id !== id) }
}

export function setReason(s: State, id: string, reason: Reason): State {
  return { ...s, taps: s.taps.map((t) => (t.id === id ? { ...t, reason } : t)) }
}

export function allTaps(s: State): Tap[] {
  return [...SEED_TAPS, ...s.taps]
}

// ---------- After class ----------

export function addExplanation(s: State, e: Explanation): State {
  return { ...s, explanations: [...s.explanations, e] }
}

export function toggleHelped(s: State, id: string, anonId: string): State {
  const has = s.helped.some((h) => h.id === id && h.anonId === anonId)
  return {
    ...s,
    helped: has ? s.helped.filter((h) => !(h.id === id && h.anonId === anonId)) : [...s.helped, { id, anonId }],
  }
}

export function allExplanations(s: State): Explanation[] {
  return [...SEED_EXPLANATIONS, ...s.explanations].map((e) => ({
    ...e,
    helped: [...e.helped, ...s.helped.filter((h) => h.id === e.id && !e.helped.includes(h.anonId)).map((h) => h.anonId)],
  }))
}

export function addReview(s: State, r: Review): State {
  return { ...s, reviews: [...s.reviews, r] }
}

export function reviewsFor(s: State, anonId: string, topic: string): Review[] {
  return s.reviews.filter((r) => r.anonId === anonId && r.topic === topic)
}

export function setNote(s: State, n: Note): State {
  const rest = s.notes.filter((x) => !(x.anonId === n.anonId && x.topic === n.topic))
  return { ...s, notes: n.text.trim() ? [...rest, { ...n, text: n.text.trim() }] : rest }
}

export function noteFor(s: State, anonId: string, topic: string): string {
  return s.notes.find((n) => n.anonId === anonId && n.topic === topic)?.text ?? ''
}

export function setDay(s: State, day: number): State {
  return { ...s, day: Math.max(0, day) }
}

export function toggleMark(s: State, topic: string): State {
  return { ...s, marks: s.marks.includes(topic) ? s.marks.filter((t) => t !== topic) : [...s.marks, topic] }
}

export function toggleHidden(s: State, id: string): State {
  return { ...s, hidden: s.hidden.includes(id) ? s.hidden.filter((x) => x !== id) : [...s.hidden, id] }
}

export function shareRecap(s: State): State {
  return { ...s, recapDay: s.day }
}

/** Explanations a student can see: everything the teacher has not hidden. */
export function shownExplanations(s: State): Explanation[] {
  return allExplanations(s).filter((e) => !s.hidden.includes(e.id))
}
