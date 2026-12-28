// The Huh engine: every change is a plain command, applied by one reducer. The browser demo runs it
// locally; server/ runs the same code behind a WebSocket. Views are built per role, so a teacher's
// screen only ever receives counts, never who tapped.
import {
  NAME_LIMIT,
  PRIVACY_FLOOR,
  REASONS,
  WINDOW,
  ASIDE,
  validTopicName,
  alertMinutes,
  DETECTOR,
  daysBetween,
  explainPrompt,
  explanationsFor,
  isClear,
  lostIn,
  myMoments,
  nextDue,
  perMinute,
  questionsFor,
  countReasons,
  nextTime,
  reasonsIn,
  classroomDate,
  revisitList,
  topicMoments,
  shownCount,
  suggestion,
  thresholdAt,
  tapTopic,
  topicAt,
  validCheck,
  validMedia,
  validSlide,
  visibleTaps,
  windowSeries,
  type Attempt,
  type Check,
  type Explanation,
  type ClassSize,
  type Lecture,
  type Limit,
  type Media,
  type Reason,
  type ReasonCount,
  type Review,
  type Tap,
  type Topic,
} from './lecture'
import { SCENARIOS, customScenario, type CustomLecture, type Scenario } from './scenarios'
import { simulatedRecovery } from './sim'

// ---------- State ----------

export interface Clock {
  running: boolean
  startedAt: number // ms, when the clock last started running
  startMinute: number // lecture minute at startedAt
  msPerMinute: number
  holdAt: number | null // the demo waits here until a real student taps
}

export interface Room {
  taps: Tap[] // real taps only; the simulated class comes from the scenario
  explanations: Explanation[]
  helped: { id: string; anonId: string }[]
  checked: string[] // explanation ids the teacher ticked as correct
  unchecked?: string[] // ids they ticked and then took back
  hidden: string[] // explanation ids the teacher hid
  reviews: Review[]
  // Optional so rooms saved before revision checks and recovery still load.
  attempts?: Attempt[]
  recovery?: { minute?: number; asked: string[]; replies: { anonId: string; answer: 'yes' | 'no' }[] }
  joined: string[]
  sizes?: { minute: number; students: number }[] // how many were in class from each minute on, once someone joins late
  marks: string[] // topics marked for the recap
  recapDay: number | null
  acks: number[] // minutes at which the teacher said "going over it again"
  limits?: Limit[] // alert limits the teacher set, oldest first; optional so saved rooms still load
  topicStarts: Record<string, number> // when the teacher moved on early: topic name to its real start
  clock: Clock
  day: number // demo day: days after the lecture
}

export interface EngineState {
  v: 2
  rooms: Record<string, Room>
  custom: Record<string, CustomLecture>
}

export function initialEngine(): EngineState {
  return { v: 2, rooms: {}, custom: {} }
}

// Let a deleted room's scenario go when its immutable lecture leaves the engine.
const customCache = new WeakMap<CustomLecture, Scenario>()

export function scenarioFor(state: EngineState, code: string): Scenario | undefined {
  const c = code.toUpperCase()
  if (SCENARIOS[c]) return SCENARIOS[c]
  const custom = state.custom[c]
  if (!custom) return undefined
  const hit = customCache.get(custom)
  if (hit) return hit
  const sc = customScenario(custom)
  customCache.set(custom, sc)
  return sc
}

export function freshRoom(sc: Scenario): Room {
  return {
    taps: [],
    explanations: [],
    helped: [],
    checked: [],
    hidden: [],
    reviews: [],
    joined: [],
    marks: [],
    recapDay: null,
    acks: [],
    topicStarts: {},
    clock: { running: false, startedAt: 0, startMinute: sc.startMinute, msPerMinute: sc.msPerMinute, holdAt: sc.holdAt ?? null },
    day: 0,
  }
}

export function roomOf(state: EngineState, code: string): Room | undefined {
  const sc = scenarioFor(state, code)
  if (!sc) return undefined
  return state.rooms[sc.code] ?? freshRoom(sc)
}

/** The public lecture with the teacher's "next topic" moves applied. Only a
 * student's own moment can reveal the check, never a slide or explain prompt. */
export function effectiveLecture(sc: Scenario, room: Room): Lecture {
  const topics = sc.lecture.topics.map(({ name, start, end, slide }) => ({ name, start, end, slide }))
  for (let i = 1; i < topics.length; i++) {
    const s = room.topicStarts[topics[i].name]
    if (s === undefined) continue
    topics[i].start = s
    topics[i - 1].end = s
    if (topics[i].end <= s) topics[i].end = Math.min(sc.lecture.length, s + 1)
  }
  // A topic that runs over pushes the ones after it. Each keeps at least a minute while the lecture has any left.
  const { length } = sc.lecture
  for (let i = 1; i < topics.length; i++) {
    const t = topics[i]
    t.start = Math.min(length, Math.max(t.start, topics[i - 1].end))
    t.end = Math.min(length, Math.max(t.end, t.start + 1))
  }
  return { ...sc.lecture, topics }
}

export function currentMinute(clock: Clock, now: number, length: number): number {
  // A view can be drawn a moment before the command that started the clock was applied: never step back.
  let m = clock.running ? clock.startMinute + Math.floor(Math.max(0, now - clock.startedAt) / clock.msPerMinute) : clock.startMinute
  if (clock.holdAt !== null) m = Math.min(m, clock.holdAt)
  return Math.max(0, Math.min(m, length))
}

/** While a demo waits at a minute, time stands still there. */
function timeLeft(clock: Clock, now: number, length: number): number {
  const stop = clock.holdAt === null ? length : Math.min(clock.holdAt, length)
  const run = clock.running ? Math.max(0, now - clock.startedAt) : 0
  const played = Math.min(run, Math.max(0, stop - clock.startMinute) * clock.msPerMinute)
  return Math.max(0, (length - clock.startMinute) * clock.msPerMinute - played)
}

/** Everything the class may know about. A student's private taps are only ever added back for that student. */
function sharedTaps(sc: Scenario, room: Room, me?: string): Tap[] {
  return [...sc.seedTaps, ...room.taps.filter((t) => !t.private || t.anonId === me)]
}

/** True when every tap this student made on a topic is private, so their practice there stays out of the totals too. */
function keptPrivate(sc: Scenario, room: Room, anonId: string, topic: string): boolean {
  const mine = room.taps.filter((t) => t.anonId === anonId && tapTopic(sc.lecture, t).name === topic)
  return mine.length > 0 && mine.every((t) => t.private)
}

function allExplanations(sc: Scenario, room: Room): Explanation[] {
  return [...sc.seedExplanations, ...room.explanations].map((e) => ({
    ...e,
    helped: [...e.helped, ...room.helped.filter((h) => h.id === e.id && !e.helped.includes(h.anonId)).map((h) => h.anonId)],
  }))
}

function size(sc: Scenario, room: Room): number {
  return sc.sim.length + room.joined.length
}

/** The class size the alert used at each minute. Someone who joins at 10:40 must not change what happened at 10:10. */
function sizeAt(sc: Scenario, room: Room): ClassSize {
  const { sizes } = room
  return sizes ? (minute) => (sizes.findLast((s) => s.minute <= minute) ?? sizes[0]).students : size(sc, room)
}

function effectiveDay(lecture: Lecture, room: Room, now: number): number {
  if (SCENARIOS[lecture.code]) return room.day
  return Math.max(room.day, daysBetween(lecture.date, classroomDate(lecture, now)))
}

/** The setup form fills in the teacher's local time. Compared with the real time, that gives the time zone. */
function utcOffset(lecture: Lecture, now: number): number | undefined {
  // Only the form gives the minute, so a lecture without one was not filled in just now.
  if (lecture.startMin === undefined) return undefined
  const local = Date.parse(lecture.date) / 60_000 + lecture.startHour * 60 + lecture.startMin
  const ahead = local - now / 60_000
  const zone = Math.round(ahead / 15) * 15
  return Math.abs(ahead - zone) <= 3 && zone >= -12 * 60 && zone <= 14 * 60 ? zone : undefined
}

/** A lecture set up early starts when the teacher presses Start, so saved moments show the real time. */
function startedNow(custom: CustomLecture, now: number): CustomLecture {
  const { lecture, setAt } = custom
  if (setAt === undefined || now < setAt) return custom
  const total = lecture.startHour * 60 + (lecture.startMin ?? 0) + Math.round((now - setAt) / 60_000)
  const date = new Date(Date.parse(lecture.date) + Math.floor(total / 1440) * 86_400_000).toISOString().slice(0, 10)
  if (date >= lecture.examDate) return custom
  return { ...custom, setAt: now, lecture: { ...lecture, date, startHour: Math.floor(total / 60) % 24, startMin: total % 60 } }
}

// Give the visitor time to pick a reason and see the alert before the window moves.
const GRACE_MS = 60_000
// Include taps exactly five minutes ago as well as taps earlier in the ack minute.
const ACK_WINDOW = 5 + 1

// Minutes in which a student can still take back or change a tap.
const UNDO = 5

/** After class the topic may already be with a classmate to explain, so it stays put. */
function canMove(tap: Tap, minute: number, over: boolean): boolean {
  return !over && minute - tap.minute <= UNDO
}

/** Once none of a student's recent taps count, they leave the open "Better now?" poll, along with any reply. */
function leavePoll(poll: Room['recovery'], taps: Tap[], anonId: string, minute: number): Room['recovery'] {
  if (!poll || taps.some((t) => t.anonId === anonId && !t.private && t.minute > minute - ACK_WINDOW)) return poll
  return { ...poll, asked: poll.asked.filter((id) => id !== anonId), replies: poll.replies.filter((r) => r.anonId !== anonId) }
}

function askBetter(room: Room, anonId: string, minute: number): boolean {
  const poll = room.recovery
  if (!poll || (poll.minute !== undefined && minute <= poll.minute)) return false
  return poll.asked.includes(anonId) && !poll.replies.some((r) => r.anonId === anonId)
}

// Advance on a later visit, never on a retry. Skipping day 3 still leaves the
// first question for day 21. A review also dates attempts saved before day tracking.
function ownQuestions(sc: Scenario, topic: string): Check[] {
  return questionsFor(sc.lecture.topics.find((t) => t.name === topic)?.check)
}

/** The teacher's questions for a topic. Without any, a classmate's suggested question counts once the teacher ticks it.
 * The first one ticked stays, so a later tick never swaps the question under students who already answered. */
function topicQuestions(sc: Scenario, room: Room, topic: string): { questions: Check[]; source?: string } {
  const questions = ownQuestions(sc, topic)
  if (questions.length) return { questions }
  const suggested = allExplanations(sc, room).filter((e) => e.topic === topic && e.check && !room.hidden.includes(e.id))
  const source = room.checked.find((id) => suggested.some((e) => e.id === id))
  const check = suggested.find((e) => e.id === source)?.check
  return check ? { questions: [check], source } : { questions: [] }
}

function practiceFor(sc: Scenario, room: Room, anonId: string, topic: string, day: number) {
  const { questions, source } = topicQuestions(sc, room, topic)
  const mine = (entry: Review | Attempt) => entry.anonId === anonId && entry.topic === topic
  const reviews = room.reviews.filter(mine)
  const history = (room.attempts ?? []).filter(mine)
  const priorDays = new Set<number>()
  for (const entry of [...reviews, ...history]) {
    if (entry.day !== undefined && entry.day < day) priorDays.add(entry.day)
  }
  const questionIndex = questions.length ? priorDays.size % questions.length : 0
  const attempts = history.filter((a) => (a.questionIndex ?? 0) === questionIndex && a.source === source)
  return { reviews, check: questions[questionIndex], questionIndex, source, attempts }
}

// A live class, projected onto one student's topics from their first tap on: they may leave before it ends. Keep the question
// bank for later visits, but only the winning verified suggestion, if any.
export interface Keepsake {
  lecture: Lecture
  me: string
  taps: Tap[]
  explanations: (Pick<Explanation, 'id' | 'topic' | 'text' | 'teacher' | 'check'> & { checked: boolean })[]
  reviews: Review[]
  attempts: Attempt[]
}

export function keepsakeFor(state: EngineState, code: string, me: string): Keepsake | undefined {
  const sc = scenarioFor(state, code)
  if (!sc || sc.autoStart) return
  const room = state.rooms[sc.code]
  if (!room) return
  const taps = room.taps.filter((t) => t.anonId === me)
  if (!taps.length) return
  const lecture = effectiveLecture(sc, room)
  const names = new Set(taps.map((t) => tapTopic(lecture, t).name))
  // Kept as a topic of its own, so the copy on the phone and in a reminder's link opens like any other.
  const topics = [...lecture.topics, ASIDE].filter((t) => names.has(t.name)).map((t) => ({ ...t }))
  const visible = explanationViews(sc, room, me).filter((e) => !e.mine && !e.hidden && names.has(e.topic))
  const explanations: Keepsake['explanations'] = []
  for (const topic of topics) {
    const { questions, source } = topicQuestions(sc, room, topic.name)
    if (!source && questions.length) topic.check = questions
    // Preserve ranking without copying votes or their authors.
    for (const { id, text, teacher, checked } of explanationsFor(visible, topic.name)) {
      explanations.push({ id, topic: topic.name, text, teacher, checked, ...(id === source && { check: questions[0] }) })
    }
  }
  const mine = (entry: Review | Attempt) => entry.anonId === me && names.has(entry.topic)
  return {
    lecture: { ...lecture, topics }, me, taps, explanations,
    reviews: room.reviews.filter(mine), attempts: (room.attempts ?? []).filter(mine),
  }
}

export function fromKeepsake(kept: Keepsake): EngineState {
  const { lecture, me, taps, explanations, reviews, attempts } = kept
  const state = initialEngine()
  state.custom[lecture.code] = { lecture, students: 1, simulate: false }
  const room = freshRoom(scenarioFor(state, lecture.code)!)
  room.clock.startMinute = lecture.length
  state.rooms[lecture.code] = {
    ...room, joined: [me], taps, reviews, attempts,
    checked: explanations.filter((e) => e.checked).map((e) => e.id),
    explanations: explanations.map(({ id, topic, text, teacher, check }) =>
      ({ id, topic, text, teacher, check, anonId: '', helped: [] })),
  }
  return state
}

// ---------- Commands ----------

export type Command =
  | { type: 'join'; code: string; anonId: string }
  | { type: 'tap'; code: string; anonId: string; id: string; private?: true }
  | { type: 'undo'; code: string; anonId: string; id: string }
  | { type: 'private'; code: string; anonId: string; id: string; on: boolean }
  | { type: 'reason'; code: string; anonId: string; id: string; reason: Reason }
  | { type: 'topic'; code: string; anonId: string; id: string; topic: string }
  | { type: 'explain'; code: string; anonId: string; id: string; topic: string; text: string; media?: Media[]; check?: Check }
  | { type: 'helped'; code: string; anonId: string; id: string }
  | { type: 'better'; code: string; anonId: string; answer: 'yes' | 'no' }
  | { type: 'answer'; code: string; anonId: string; topic: string; choice: number }
  | { type: 'review'; code: string; anonId: string; topic: string; answer: 'yes' | 'fuzzy' }
  | { type: 'clock'; code: string; action: 'play' | 'pause' | 'end' }
  | { type: 'clock'; code: string; action: 'seek'; minute: number }
  | { type: 'clock'; code: string; action: 'speed'; msPerMinute: number }
  | { type: 'restart'; code: string }
  | { type: 'day'; code: string; day: number }
  | { type: 'mark'; code: string; topic: string }
  | { type: 'hide'; code: string; id: string }
  | { type: 'check'; code: string; id: string }
  | { type: 'limit'; code: string; students: number | null }
  | { type: 'teach'; code: string; id: string; topic: string; text: string }
  | { type: 'recap'; code: string }
  | { type: 'ack'; code: string }
  | { type: 'nextTopic'; code: string }
  | { type: 'stay'; code: string }
  | { type: 'create'; code: string; lecture: Lecture; simulate: boolean; students: number }

/** The server binds a role on the socket's first watch and checks the room for each command. The local demo trusts the tab. */
export const TEACHER_ANSWER_MAX = 240
export const MAX_LIMIT = 400

export const TEACHER_COMMANDS = new Set<Command['type']>(['clock', 'restart', 'day', 'mark', 'hide', 'check', 'teach', 'limit', 'recap', 'ack', 'nextTopic', 'stay'])

/** Minutes a late lecture gets when the teacher says they're still on a topic, and how long after the change they can say so. */
export const STAY = 5

function alertOn(sc: Scenario, room: Room, lecture: Lecture, minute: number): boolean {
  const upTo = Math.min(minute, lecture.length - 1)
  return alertMinutes(visibleTaps(sharedTaps(sc, room), minute), upTo, sizeAt(sc, room), DETECTOR, room.limits)[upTo]
}

/** The topic the clock just moved past, if the teacher can still say they're on it. Demo classes keep their script. */
function justLeft(sc: Scenario, lecture: Lecture, minute: number): { from: Topic; to: Topic } | undefined {
  if (SCENARIOS[sc.code]) return undefined
  const i = lecture.topics.findIndex((t) => minute >= t.start && minute < t.end)
  if (i < 1 || minute - lecture.topics[i].start >= STAY || minute + 1 >= lecture.length) return undefined
  return { from: lecture.topics[i - 1], to: lecture.topics[i] }
}

/** A demo class as it was at minute m: everything recorded later is undone, and the
 * scripted wait for the visitor's tap comes back if it lies ahead again. */
function rewind(sc: Scenario, room: Room, m: number, now: number, wasOver: boolean): Room {
  const c = room.clock
  const hold = sc.holdAt ?? null
  const taps = room.taps.filter((t) => t.minute <= m)
  // The wait comes back when its moment lies ahead again, or is where we land and nobody has tapped there.
  const rearm = hold !== null && m <= hold && !taps.some((t) => t.minute >= hold)
  const back: Room = {
    ...room,
    taps,
    acks: room.acks.filter((a) => a <= m),
    limits: room.limits?.filter((l) => l.minute <= m),
    recovery: room.recovery && (room.recovery.minute ?? 0) <= m ? room.recovery : undefined,
    topicStarts: Object.fromEntries(Object.entries(room.topicStarts).filter(([, s]) => s <= m)),
    clock: { ...c, running: wasOver ? false : c.running, startMinute: m, startedAt: now, holdAt: rearm ? hold : null },
  }
  // Leaving the after-class part undoes it too: the lecture is running again.
  if (wasOver) Object.assign(back, { explanations: [], helped: [], checked: [], unchecked: [], hidden: [], reviews: [], attempts: [], day: 0, recapDay: null })
  return back
}

export interface Result {
  state: EngineState
  ok: boolean
  note: string // what happened, for the server log
  correct?: boolean // an accepted revision answer, independent of command success
}

const ok = (state: EngineState, note: string): Result => ({ state, ok: true, note })
const no = (state: EngineState, note: string): Result => ({ state, ok: false, note })
const ID = /^[a-z0-9-]{3,40}$/i

export function reduce(state: EngineState, cmd: Command, now: number): Result {
  if (cmd.type === 'create') {
    const code = cmd.code.toUpperCase()
    if (!/^[A-Z0-9]{4}$/.test(code)) return no(state, 'code must be 4 letters or digits')
    if (SCENARIOS[code] || state.custom[code]) return no(state, 'code already in use')
    const lecture = { ...cmd.lecture, code }
    if (!lecture.topics.length || lecture.length < 5 || lecture.length > 240) return no(state, 'lecture needs topics and 5 to 240 minutes')
    if ([lecture.course, lecture.title, lecture.room].some((name) => name.length > NAME_LIMIT)) return no(state, `Keep names under ${NAME_LIMIT} characters.`)
    if (!lecture.topics.every((t) => validTopicName(t.name))) return no(state, 'Rename one of the topics.')
    if (lecture.topics.some((t) => !validSlide(t.slide))) return no(state, 'Invalid key idea.')
    if (lecture.topics.some((t) => t.check !== undefined && !validCheck(t.check))) return no(state, 'Invalid revision question.')
    const zone = utcOffset(lecture, now)
    if (zone !== undefined) lecture.utcOffset = zone
    const custom: CustomLecture = { lecture, setAt: now, simulate: cmd.simulate, students: Math.max(1, Math.min(400, Math.round(cmd.students))) }
    return ok({ ...state, custom: { ...state.custom, [code]: custom } }, `created lecture ${code}`)
  }

  const sc = scenarioFor(state, cmd.code)
  if (!sc) return no(state, `no lecture with code ${cmd.code}`)
  const code = sc.code
  const room = state.rooms[code] ?? freshRoom(sc)
  const lecture = effectiveLecture(sc, room)
  const minute = currentMinute(room.clock, now, lecture.length)
  const over = minute >= lecture.length
  const put = (r: Room, note: string) => ok({ ...state, rooms: { ...state.rooms, [code]: r } }, note)

  if ('anonId' in cmd && !ID.test(cmd.anonId)) return no(state, 'bad student id')

  switch (cmd.type) {
    case 'join': {
      // Joining a demo class that has ended starts it again, so it can be replayed any number of times.
      if (sc.autoStart && over) {
        const again = freshRoom(sc)
        return put({ ...again, joined: [cmd.anonId], clock: { ...again.clock, running: true, startedAt: now } }, 'demo class started again')
      }
      if (room.joined.includes(cmd.anonId)) return ok(state, 'already joined')
      let clock = room.clock
      // The demo lecture starts when the first student joins.
      if (sc.autoStart && !clock.running && (clock.startedAt === 0 || (!room.joined.length && clock.holdAt !== null)) && !over) {
        clock = { ...clock, running: true, startedAt: now }
      }
      const joined = [...room.joined, cmd.anonId]
      if (!room.clock.startedAt) return put({ ...room, joined, clock }, 'student joined')
      const before = room.sizes ?? [{ minute: 0, students: size(sc, room) }]
      const sizes = [...before.filter((s) => s.minute <= minute), { minute: minute + 1, students: sc.sim.length + joined.length }]
      return put({ ...room, joined, clock, sizes }, 'student joined')
    }

    case 'tap': {
      if (!room.joined.includes(cmd.anonId)) return no(state, 'join the class first')
      if (over) return no(state, 'the lecture is over')
      if (!ID.test(cmd.id) || room.taps.some((t) => t.id === cmd.id)) return no(state, 'bad tap id')
      const recent = room.taps.find((t) => t.anonId === cmd.anonId && t.minute > minute - WINDOW)
      if (recent) return no(state, 'already counted in this 2-minute window')
      let clock = room.clock
      let at = minute
      // A tap in the short run-up to the scripted moment counts there. A tap anywhere earlier,
      // say after the visitor went back to another topic, stays where it was made.
      if (clock.holdAt !== null && minute >= Math.min(sc.startMinute, clock.holdAt)) {
        at = Math.max(minute, clock.holdAt)
        clock = { ...clock, holdAt: null, startMinute: at, startedAt: now + GRACE_MS, running: true }
      }
      const tap: Tap = { id: cmd.id, anonId: cmd.anonId, minute: at, topic: topicAt(lecture, at).name }
      if (at !== minute) tap.skipped = true
      if (cmd.private) tap.private = true
      return put({ ...room, taps: [...room.taps, tap], clock }, `tap at minute ${at}`)
    }

    case 'undo': {
      const t = room.taps.find((x) => x.id === cmd.id && x.anonId === cmd.anonId)
      if (!t) return no(state, 'no such tap')
      if (minute - t.minute > UNDO) return no(state, 'too late to undo')
      const taps = room.taps.filter((x) => x !== t)
      return put({ ...room, taps, recovery: leavePoll(room.recovery, taps, cmd.anonId, minute) }, 'tap undone')
    }

    case 'private': {
      const t = room.taps.find((x) => x.id === cmd.id && x.anonId === cmd.anonId)
      if (!t) return no(state, 'no such tap')
      // After class the topic may already be with a classmate to explain.
      if (!canMove(t, minute, over)) return no(state, 'too late to change')
      const { private: _, ...shared } = t
      const next: Tap = cmd.on ? { ...t, private: true } : shared
      const taps = room.taps.map((x) => (x === t ? next : x))
      const recovery = cmd.on ? leavePoll(room.recovery, taps, cmd.anonId, minute) : room.recovery
      return put({ ...room, taps, recovery }, cmd.on ? 'tap kept private' : 'tap counted')
    }

    case 'reason': {
      if (!REASONS.includes(cmd.reason)) return no(state, 'unknown reason')
      const t = room.taps.find((x) => x.id === cmd.id && x.anonId === cmd.anonId)
      if (!t) return no(state, 'no such tap')
      return put({ ...room, taps: room.taps.map((x) => (x === t ? { ...x, reason: cmd.reason } : x)) }, 'reason saved')
    }

    case 'topic': {
      const t = room.taps.find((x) => x.id === cmd.id && x.anonId === cmd.anonId)
      if (!t) return no(state, 'no such tap')
      if (!canMove(t, minute, over)) return no(state, 'too late to change')
      if (![...lecture.topics, ASIDE].some((x) => x.name === cmd.topic)) return no(state, 'unknown topic')
      const { moved: _, ...rest } = t
      const next: Tap = { ...rest, topic: cmd.topic }
      if (cmd.topic !== topicAt(lecture, t.minute).name) next.moved = true
      return put({ ...room, taps: room.taps.map((x) => (x === t ? next : x)) }, 'tap moved')
    }

    case 'explain': {
      const text = cmd.text.trim().replace(/\s+/g, ' ')
      if (!over) return no(state, 'explaining opens after class')
      if (cmd.media !== undefined && !validMedia(cmd.media)) return no(state, 'Invalid attachment.')
      if (cmd.check !== undefined && (Array.isArray(cmd.check) || !validCheck(cmd.check))) return no(state, 'Invalid practice question.')
      const min = cmd.media?.length ? 3 : 4
      if (text.length < min || text.length > 160) return no(state, `Use ${min} to 160 characters.`)
      const existing = allExplanations(sc, room)
      // An explanation must never inherit a previous teacher check.
      if (!ID.test(cmd.id) || existing.some((e) => e.id === cmd.id) || room.checked.includes(cmd.id)) {
        return no(state, 'Invalid explanation id.')
      }
      if (cmd.media?.some((m) => existing.some((e) => e.media?.some((other) => other.id === m.id)))) {
        return no(state, 'Attachment already used.')
      }
      const taps = sharedTaps(sc, room, cmd.anonId)
      const prompt = explainPrompt(lecture, taps, existing, cmd.anonId, sizeAt(sc, room), undefined, room.limits)
      if (!prompt || prompt.topic.name !== cmd.topic) return no(state, 'not your moment to explain')
      if (cmd.check && ownQuestions(sc, cmd.topic).length) return no(state, 'Your teacher already wrote a question for this topic.')
      const e: Explanation = { id: cmd.id, anonId: cmd.anonId, topic: cmd.topic, text, helped: [] }
      if (cmd.media?.length) e.media = cmd.media.map((m) => ({ ...m }))
      if (cmd.check) {
        const { question, options, answer, why } = cmd.check
        e.check = { question: question.trim(), options: options.map((o) => o.trim()), answer, ...(why ? { why: why.map((w) => w.trim()) } : {}) }
      }
      return put({ ...room, explanations: [...room.explanations, e] }, `explanation for ${cmd.topic}`)
    }

    case 'limit': {
      if (over) return no(state, 'the lecture is over')
      const { students } = cmd
      // Never below the privacy floor: an alert must not point at one or two people.
      if (students !== null && (!Number.isInteger(students) || students < PRIVACY_FLOOR || students > MAX_LIMIT)) {
        return no(state, `Choose ${PRIVACY_FLOOR} students or more.`)
      }
      // An alert already on the teacher's screen stays in the record: a new limit counts from the next minute.
      const from = alertOn(sc, room, lecture, minute) ? minute + 1 : minute
      const limits = [...(room.limits ?? []).filter((l) => l.minute < from), { minute: from, students }]
      return put({ ...room, limits }, students === null ? 'alert limit back to suggested' : `alert limit set to ${students}`)
    }

    case 'teach': {
      const text = cmd.text.trim().replace(/\s+/g, ' ')
      if (!over) return no(state, 'answering opens after class')
      if (text.length < 4 || text.length > TEACHER_ANSWER_MAX) return no(state, `Use 4 to ${TEACHER_ANSWER_MAX} characters.`)
      const existing = allExplanations(sc, room)
      if (!ID.test(cmd.id) || existing.some((e) => e.id === cmd.id) || room.checked.includes(cmd.id)) return no(state, 'Invalid explanation id.')
      const lost = topicMoments(lecture, sharedTaps(sc, room), size(sc, room)).some((m) => m.topic.name === cmd.topic && m.peak > 0)
      if (!lost) return no(state, 'nobody got lost there')
      const mine = existing.find((e) => e.teacher && e.topic === cmd.topic && !room.hidden.includes(e.id))
      if (mine) return no(state, 'You already answered this. Hide that answer to write a new one.')
      const e: Explanation = { id: cmd.id, anonId: 'teacher', topic: cmd.topic, text, helped: [], teacher: true }
      return put({ ...room, explanations: [...room.explanations, e] }, `teacher answered ${cmd.topic}`)
    }

    case 'helped': {
      const e = allExplanations(sc, room).find((x) => x.id === cmd.id)
      if (!e) return no(state, 'no such explanation')
      if (e.anonId === cmd.anonId) return no(state, 'cannot mark your own explanation')
      const has = room.helped.some((h) => h.id === cmd.id && h.anonId === cmd.anonId) || e.helped.includes(cmd.anonId)
      const helped = has
        ? room.helped.filter((h) => !(h.id === cmd.id && h.anonId === cmd.anonId))
        : [...room.helped, { id: cmd.id, anonId: cmd.anonId }]
      return put({ ...room, helped }, has ? 'helped removed' : 'marked helpful')
    }

    case 'better': {
      const poll = room.recovery
      if (!poll || !askBetter(room, cmd.anonId, minute)) return no(state, 'no open question for you')
      if (cmd.answer !== 'yes' && cmd.answer !== 'no') return no(state, 'choose yes or no')
      const replies = [...poll.replies, { anonId: cmd.anonId, answer: cmd.answer }]
      return put({ ...room, recovery: { ...poll, replies } }, 'feedback recorded')
    }

    case 'answer': {
      const day = effectiveDay(lecture, room, now)
      const { check, questionIndex, source, attempts: previous } = practiceFor(sc, room, cmd.anonId, cmd.topic, day)
      if (!check) return no(state, 'no question for this topic')
      if (!room.taps.some((t) => t.anonId === cmd.anonId && tapTopic(lecture, t).name === cmd.topic)) {
        return no(state, 'this topic is not in your moments')
      }
      if (!Number.isInteger(cmd.choice) || cmd.choice < 0 || cmd.choice >= check.options.length) return no(state, 'choose a listed option')
      const correct = cmd.choice === check.answer
      const attempt: Attempt = { anonId: cmd.anonId, topic: cmd.topic, day, questionIndex, choice: cmd.choice, correct, attempt: previous.length + 1 }
      if (source) attempt.source = source
      const attempts = [...(room.attempts ?? []), attempt]
      return { ...put({ ...room, attempts }, 'answer recorded'), correct }
    }

    case 'review': {
      const asked = cmd.topic === ASIDE.name && room.taps.some((t) => t.anonId === cmd.anonId && t.topic === ASIDE.name)
      if (!asked && !lecture.topics.some((t) => t.name === cmd.topic)) return no(state, 'unknown topic')
      const r: Review = { anonId: cmd.anonId, topic: cmd.topic, day: effectiveDay(lecture, room, now), answer: cmd.answer }
      return put({ ...room, reviews: [...room.reviews, r] }, `check: ${cmd.answer}`)
    }

    case 'clock': {
      const c = room.clock
      if (cmd.action === 'seek') {
        if (!Number.isInteger(cmd.minute) || cmd.minute < 0 || cmd.minute > lecture.length || cmd.minute === minute) {
          return no(state, 'choose another minute within the lecture')
        }
        if (cmd.minute < minute) {
          // Only a demo can rewind: in a real class it would erase students' taps.
          if (!sc.autoStart) return no(state, 'a live class only moves forward')
          return put(rewind(sc, room, cmd.minute, now, over), `went back to minute ${cmd.minute}`)
        }
        // A jump goes exactly where asked. Jumping past the moment the demo waits for skips the wait;
        // jumping onto it waits there.
        const holdAt = c.holdAt !== null && (minute >= c.holdAt || cmd.minute > c.holdAt) ? null : c.holdAt
        return put({ ...room, clock: { ...c, holdAt, startMinute: cmd.minute, startedAt: now } }, `jumped to minute ${cmd.minute}`)
      }
      if (cmd.action === 'speed') {
        const { msPerMinute } = cmd
        if (!Number.isInteger(msPerMinute) || msPerMinute < 500 || msPerMinute > 10000) {
          return no(state, 'choose 500 to 10000 ms per minute')
        }
        const clock = { ...c, startMinute: minute, startedAt: now, msPerMinute }
        return put({ ...room, clock }, `speed: ${msPerMinute} ms per minute`)
      }
      if (cmd.action === 'play') {
        if (over) return no(state, 'the lecture is over')
        // Play while the demo waits for the tap goes on without it.
        const holdAt = c.holdAt !== null && minute >= c.holdAt ? null : c.holdAt
        const played = put({ ...room, clock: { ...c, holdAt, running: true, startedAt: now, startMinute: minute } }, 'clock running')
        const custom = state.custom[code]
        if (c.startedAt || !custom) return played
        return { ...played, state: { ...played.state, custom: { ...state.custom, [code]: startedNow(custom, now) } } }
      }
      if (cmd.action === 'pause') return put({ ...room, clock: { ...c, running: false, startMinute: minute } }, 'clock paused')
      if (cmd.action !== 'end') return no(state, 'unknown clock action')
      return put({ ...room, clock: { ...c, running: false, startMinute: lecture.length, holdAt: null } }, 'lecture ended')
    }

    case 'restart':
      return put(freshRoom(sc), 'room restarted')

    case 'day': {
      const exam = daysBetween(lecture.date, lecture.examDate)
      const day = Math.max(0, Math.min(exam, Math.round(cmd.day)))
      const clock = over ? room.clock : { ...room.clock, running: false, startMinute: lecture.length, holdAt: null }
      // A visitor may skip Verify. The demo's teacher then does it before practice is due.
      const late = sc.verifiesLater
      const skipped = late !== undefined && day > 0 && ![...room.checked, ...room.hidden, ...room.unchecked ?? []].includes(late)
      return put({ ...room, day, clock, checked: skipped ? [...room.checked, late] : room.checked }, `day ${day}`)
    }

    case 'mark': {
      const marks = room.marks.includes(cmd.topic) ? room.marks.filter((t) => t !== cmd.topic) : [...room.marks, cmd.topic]
      return put({ ...room, marks }, 'recap mark toggled')
    }

    case 'hide': {
      const hidden = room.hidden.includes(cmd.id) ? room.hidden.filter((x) => x !== cmd.id) : [...room.hidden, cmd.id]
      return put({ ...room, hidden }, 'explanation hidden toggled')
    }

    case 'check': {
      const was = room.checked.includes(cmd.id)
      const unchecked = (room.unchecked ?? []).filter((x) => x !== cmd.id)
      return put({
        ...room,
        checked: was ? room.checked.filter((x) => x !== cmd.id) : [...room.checked, cmd.id],
        unchecked: was ? [...unchecked, cmd.id] : unchecked,
      }, 'explanation check toggled')
    }

    case 'recap':
      return put({ ...room, recapDay: effectiveDay(lecture, room, now) }, 'recap shared with the class')

    case 'ack': {
      if (over) return no(state, 'the lecture is over')
      // Snapshot before any later tap in this minute. Even two acks in one minute are separate polls.
      const asked = [...lostIn(room.taps.filter((t) => !t.private), minute, ACK_WINDOW)]
      // Acknowledging ends the grace period and gives the teacher a full minute to explain.
      const clock = room.clock.running ? { ...room.clock, startMinute: minute, startedAt: now } : room.clock
      return put({ ...room, clock, acks: [...room.acks, minute], recovery: { minute, asked, replies: [] } }, 'teacher is going over it again')
    }

    case 'nextTopic': {
      if (over) return no(state, 'the lecture is over')
      const i = lecture.topics.findIndex((t) => minute >= t.start && minute < t.end)
      const next = lecture.topics[i + 1]
      if (!next) return no(state, 'already on the last topic')
      if (minute <= lecture.topics[i].start) return no(state, 'this topic just started')
      return put({ ...room, topicStarts: { ...room.topicStarts, [next.name]: minute } }, `moved on to ${next.name}`)
    }

    case 'stay': {
      const moved = over ? undefined : justLeft(sc, lecture, minute)
      if (!moved) return no(state, 'no topic to go back to')
      const { from, to } = moved
      // Taps since the clock moved on were about the topic the class was really on.
      const taps = room.taps.map((t) => (t.minute >= to.start && t.topic === to.name ? { ...t, topic: from.name } : t))
      const start = Math.min(minute + STAY, lecture.length - 1)
      return put({ ...room, taps, topicStarts: { ...room.topicStarts, [to.name]: start } }, `still on ${from.name}`)
    }
  }
}

// ---------- Views ----------

export interface ExplanationView {
  id: string
  topic: string
  text: string
  helped: number
  helpedByMe: boolean
  checked: boolean
  hidden: boolean
  mine: boolean
  teacher?: true
  media?: Media[]
  mediaPending?: boolean
  /** A classmate's suggested practice question, shown to the teacher and its author only, never to the students it is for. */
  suggested?: { question: string; options: string[]; answer: number }
}

function explanationViews(sc: Scenario, room: Room, anonId?: string): ExplanationView[] {
  return allExplanations(sc, room).map((e) => {
    const view: ExplanationView = {
      id: e.id,
      topic: e.topic,
      text: e.text,
      helped: e.helped.length,
      helpedByMe: anonId ? e.helped.includes(anonId) : false,
      checked: room.checked.includes(e.id),
      hidden: room.hidden.includes(e.id),
      mine: !e.teacher && e.anonId === anonId,
    }
    if (e.teacher) view.teacher = true
    if (e.media?.length && !view.hidden) {
      if (anonId === undefined || view.mine || view.checked) view.media = e.media
      else view.mediaPending = true
    }
    if (e.check && (anonId === undefined || view.mine)) {
      view.suggested = { question: e.check.question, options: [...e.check.options], answer: e.check.answer }
    }
    return view
  })
}

export interface Base {
  code: string
  useCase: string
  lecture: Lecture
  minute: number
  over: boolean
  running: boolean
  holding: boolean
  holdAt: number | null
  inGrace: boolean
  msPerMinute: number
  /** A demo class, which runs its own clock and may be skipped ahead. */
  demo: boolean
  /** Real time until the lecture ends, if the clock keeps running. */
  msLeft: number
  size: number
  joined: number
  simulated: number
  notStarted: boolean
  day: number
  topic: Topic
}

function base(sc: Scenario, room: Room, now: number): Base {
  const lecture = effectiveLecture(sc, room)
  const minute = currentMinute(room.clock, now, lecture.length)
  return {
    code: sc.code,
    useCase: sc.useCase,
    lecture,
    minute,
    over: minute >= lecture.length,
    running: room.clock.running && minute < lecture.length,
    holding: room.clock.holdAt !== null && minute >= room.clock.holdAt && room.clock.running,
    holdAt: room.clock.holdAt,
    // Ignore the short skew between the local view poll and a new command.
    inGrace: room.clock.running && room.clock.startedAt - now > 500,
    msPerMinute: room.clock.msPerMinute,
    demo: !!sc.autoStart,
    msLeft: timeLeft(room.clock, now, lecture.length),
    size: size(sc, room),
    joined: room.joined.length,
    simulated: sc.sim.length,
    notStarted: room.clock.startedAt === 0 && !room.clock.running && minute < lecture.length,
    day: effectiveDay(lecture, room, now),
    topic: topicAt(lecture, minute),
  }
}

interface AnswerCounts {
  answeredLabel: string
  firstCorrectLabel: string
  correctLabel: string
}

export interface RevisitView extends AnswerCounts {
  topic: Topic
  /** Why students got lost on the topic, once at least three did. 1 stands for "a few". Older servers don't send it. */
  why?: ReasonCount | null
  nextTime?: string | null
  peakLabel: string
  /** How many were in class at that minute. Older servers don't send it. */
  ofLabel?: string
  at: number
  alerted: boolean
  marked: boolean
  explanations: ExplanationView[]
  fuzzyLabel: string | null
  questionResults: AnswerCounts[]
}

export interface TeacherView extends Base {
  lost: number
  lostLabel: string
  alert: boolean
  /** How many students in 2 minutes set off the alert right now. */
  threshold: number
  /** The limit Huh would use for this class, and whether the teacher set their own instead. */
  suggested: number
  ownLimit: boolean
  /** The topic the clock just moved past, while the teacher can still say the class is on it. */
  stayOn?: string
  reasons: ReasonCount | null
  suggestion: string | null
  acked: boolean
  ackMinutes: number[]
  recovery: { askedLabel: string; betterLabel: string; stillLabel: string } | null
  bars: { count: number | 'few'; hot: boolean }[]
  /** Students lost in the 2-minute window at each minute: what the alert compares with. Under 3 reads 'few'. */
  lostBars: (number | 'few')[]
  /** For each minute, whether the alert was on under the limit set at that time. */
  alerts: boolean[]
  /** The first minute the alert fired in this lecture, or null. */
  alertMinute: number | null
  marks: string[]
  revisit: RevisitView[]
  /** Topics with no alert that a classmate still explained, so the teacher can check them. */
  quiet: RevisitView[]
  /** Topics where someone got lost and no one has explained it yet, for the teacher to answer. */
  waiting: RevisitView[]
  lostAnyLabel: string
  shared: boolean
}

function fuzzyCount(sc: Scenario, room: Room, topic: string): number {
  const ids = new Set(room.reviews.filter((r) => r.topic === topic && !keptPrivate(sc, room, r.anonId, topic)).map((r) => r.anonId))
  let n = 0
  for (const id of ids) if (!isClear(room.reviews.filter((r) => r.anonId === id && r.topic === topic))) n++
  return n
}

function recoveryView(sc: Scenario, room: Room, minute: number): TeacherView['recovery'] {
  const ack = room.acks.at(-1)
  const poll = room.recovery
  if (ack === undefined || !poll) return null
  const asked = lostIn(sc.seedTaps, ack, ACK_WINDOW).size
  const sim = simulatedRecovery(asked, ack, minute)
  const better = poll.replies.filter((r) => r.answer === 'yes').length
  return {
    askedLabel: shownCount(asked + poll.asked.length),
    betterLabel: shownCount(sim.better + better),
    stillLabel: shownCount(sim.still + poll.replies.length - better),
  }
}

function answerCounts(sc: Scenario, room: Room, topic: string, day: number, questionIndex: number, source?: string): AnswerCounts {
  // Keep simulated and real students distinct even if their ids happen to match.
  const latest = new Map<string, boolean>()
  let firstCorrect = 0
  function count(a: Attempt, id: string) {
    if (a.topic !== topic || a.source !== source || (a.questionIndex ?? 0) !== questionIndex || (a.day !== undefined && day < a.day)) return
    const first = a.attempt === undefined ? !latest.has(id) : a.attempt === 1
    if (first && a.correct) firstCorrect++
    latest.set(id, a.correct)
  }
  for (const a of sc.seedAttempts ?? []) count(a, 'demo:' + a.anonId)
  for (const a of room.attempts ?? []) if (!keptPrivate(sc, room, a.anonId, topic)) count(a, a.anonId)
  return {
    answeredLabel: shownCount(latest.size),
    firstCorrectLabel: shownCount(firstCorrect),
    correctLabel: shownCount([...latest.values()].filter(Boolean).length),
  }
}

function topicResults(sc: Scenario, room: Room, topic: string, day: number) {
  const { questions, source } = topicQuestions(sc, room, topic)
  const questionResults = questions.map((_, i) => answerCounts(sc, room, topic, day, i, source))
  // Keep the original labels for clients that show just one result.
  const latest = questionResults.findLast((q) => q.answeredLabel !== '0') ?? questionResults[0]
  return { questionResults, ...(latest ?? { answeredLabel: '0', firstCorrectLabel: '0', correctLabel: '0' }) }
}

export function teacherView(state: EngineState, code: string, now: number): TeacherView | null {
  const sc = scenarioFor(state, code)
  if (!sc) return null
  const room = state.rooms[sc.code] ?? freshRoom(sc)
  const b = base(sc, room, now)
  const taps = visibleTaps(sharedTaps(sc, room), b.minute)
  const upTo = Math.min(b.minute, b.lecture.length - 1)
  const lostNow = b.over ? 0 : lostIn(taps, b.minute).size
  const series = windowSeries(taps, upTo)
  const students = sizeAt(sc, room)
  const suggested = thresholdAt(series, upTo, typeof students === 'number' ? students : students(upTo))
  const limit = room.limits?.at(-1)?.students ?? null
  const alerts = alertMinutes(taps, upTo, students, DETECTOR, room.limits)
  const counts = perMinute(taps, upTo)
  const exps = explanationViews(sc, room)
  // Counts under the privacy floor leave the server as 1, meaning "a few": a teacher can never tell 1 from 2.
  const few = (n: number) => (n > 0 && n < PRIVACY_FLOOR ? 1 : n)
  const counted = (r: ReasonCount) => Object.fromEntries(Object.entries(r).map(([k, n]) => [k, few(n)])) as ReasonCount
  const rawReasons = lostNow >= PRIVACY_FLOOR ? reasonsIn(taps, b.minute) : null
  const revisit = revisitList(b.lecture, taps, students, b.minute, room.marks, room.limits)
  const others = topicMoments(b.lecture, taps, students, b.minute, room.limits)
    .filter((m) => m.peak > 0 && !revisit.some((r) => r.topic === m.topic))
    .sort((x, y) => y.peak - x.peak || x.at - y.at)
  const why = (m: (typeof revisit)[number]) => {
    if (m.lost.size < PRIVACY_FLOOR) return { why: null, nextTime: null }
    const reasons = countReasons(taps.filter((t) => tapTopic(b.lecture, t) === m.topic))
    return { why: counted(reasons), nextTime: nextTime(reasons) }
  }
  const row = (m: (typeof revisit)[number]): RevisitView => ({
    topic: m.topic,
    ...why(m),
    peakLabel: shownCount(m.peak),
    // Someone who joins and taps in the same minute was there, though the alert only counts them from the next one.
    ofLabel: shownCount(typeof students === 'number' ? students : students(m.at + 1)),
    at: m.at,
    alerted: m.alerted,
    marked: room.marks.includes(m.topic.name),
    explanations: explanationsFor(exps, m.topic.name),
    ...topicResults(sc, room, m.topic.name, b.day),
    fuzzyLabel: fuzzyCount(sc, room, m.topic.name) ? shownCount(fuzzyCount(sc, room, m.topic.name)) : null,
  })
  return {
    ...b,
    lost: few(lostNow),
    lostLabel: shownCount(lostNow),
    alert: !b.over && alerts[upTo] === true,
    threshold: limit ?? suggested,
    suggested,
    ownLimit: limit !== null,
    stayOn: b.over ? undefined : justLeft(sc, b.lecture, b.minute)?.from.name,
    reasons: rawReasons && counted(rawReasons),
    suggestion: !b.over && alerts[upTo] ? suggestion(reasonsIn(taps, b.minute)) : null,
    acked: room.acks.some((m) => b.minute - m <= 3),
    ackMinutes: [...room.acks],
    recovery: recoveryView(sc, room, b.minute),
    bars: counts.map((n, m) => ({ count: n > 0 && n < PRIVACY_FLOOR ? 'few' : n, hot: alerts[m] || alerts[m + 1] === true })),
    alerts,
    lostBars: series.map((n) => (n > 0 && n < PRIVACY_FLOOR ? 'few' : n)),
    alertMinute: alerts.indexOf(true) >= 0 ? alerts.indexOf(true) : null,
    marks: room.marks,
    revisit: revisit.map(row),
    quiet: others.filter((m) => exps.some((e) => e.topic === m.topic.name)).map(row),
    waiting: others.filter((m) => !exps.some((e) => e.topic === m.topic.name)).map(row),
    lostAnyLabel: shownCount(new Set(taps.map((t) => t.anonId)).size),
    shared: room.recapDay !== null,
  }
}

export interface StudentMomentView {
  topic: Topic
  minute: number
  reason?: Reason
  explanations: ExplanationView[]
  due: boolean
  clear: boolean
  checks: number
  nextDue: number | null
  check: { question: string; options: string[]; answer?: number; why?: string[] } | null
  /** The question came from a classmate, and the teacher verified it. */
  fromClassmate?: true
  attempts: number
  lastCorrect: boolean | null
}

export type EarlierMomentView = Omit<import('./scenarios').EarlierMoment, 'check'> & {
  readonly check: { readonly question: string; readonly options: readonly string[] }
}

export interface StudentView extends Base {
  me: string
  isJoined: boolean
  /** movable: the student can still say it was about another topic. Older servers don't send it. */
  lastTap: { id: string; minute: number; reason?: Reason; topic: string; private?: true; skipped?: true; movable?: boolean } | null
  coolingDown: boolean
  acked: boolean
  askBetter: boolean
  moments: StudentMomentView[]
  readonly earlierMoments: readonly EarlierMomentView[]
  myExplanations?: ExplanationView[]
  /** canSuggest: the teacher wrote no question for this topic, so the explainer may offer one. */
  prompt: { topic: Topic; peakLabel: string; at: number; canSuggest: boolean } | null
  recap: string[] | null
  examDay: number
  fuzzy: number
}

export function studentView(state: EngineState, code: string, anonId: string, now: number): StudentView | null {
  const sc = scenarioFor(state, code)
  if (!sc) return null
  const room = state.rooms[sc.code] ?? freshRoom(sc)
  const b = base(sc, room, now)
  const taps = visibleTaps(sharedTaps(sc, room, anonId), b.minute)
  const mine = room.taps.filter((t) => t.anonId === anonId).sort((a, c) => a.minute - c.minute)
  const last = mine.at(-1)
  const exps = explanationViews(sc, room, anonId).filter((e) => !e.hidden)
  const classmates = exps.filter((e) => !e.mine)
  const prompt = b.over ? explainPrompt(b.lecture, taps, allExplanations(sc, room), anonId, sizeAt(sc, room), undefined, room.limits) : undefined
  const moments = myMoments(b.lecture, taps, anonId).map((m) => {
    const { reviews, check, source, attempts: tries } = practiceFor(sc, room, anonId, m.topic.name, b.day)
    // Each visit starts with the question again: a try on day 3 must not open the answer on day 21.
    const attempts = tries.filter((a) => a.day === undefined || a.day === b.day)
    const due = nextDue(b.lecture, reviews)
    return {
      topic: m.topic,
      minute: m.minute,
      reason: m.reason,
      explanations: b.over ? explanationsFor(classmates, m.topic.name) : [],
      due: due !== null && due <= b.day && b.day <= daysBetween(b.lecture.date, b.lecture.examDate),
      clear: isClear(reviews),
      checks: reviews.length,
      nextDue: due,
      check: !check ? null : attempts.length ? check : { question: check.question, options: check.options },
      ...(source && { fromClassmate: true as const }),
      attempts: attempts.length,
      lastCorrect: attempts.at(-1)?.correct ?? null,
    }
  })
  return {
    ...b,
    me: anonId,
    isJoined: room.joined.includes(anonId),
    lastTap: last ? { id: last.id, minute: last.minute, reason: last.reason, topic: tapTopic(b.lecture, last).name, private: last.private, skipped: last.skipped, movable: canMove(last, b.minute, b.over) } : null,
    coolingDown: !!last && !b.over && last.minute > b.minute - WINDOW,
    acked: !!last && room.acks.some((m) => m >= last.minute && m - last.minute <= 5 && b.minute - m <= 3),
    askBetter: askBetter(room, anonId, b.minute),
    moments,
    // The browser grades these examples locally. Keep keys out of the student payload.
    earlierMoments: (sc.earlierMoments ?? []).map(({ check, ...m }) => ({
      ...m, explanations: m.explanations.map((e) => ({ ...e })),
      check: { question: check.question, options: [...check.options] },
    })),
    myExplanations: b.over ? exps.filter((e) => e.mine) : [],
    prompt: prompt ? { topic: prompt.topic, peakLabel: shownCount(prompt.peak), at: prompt.at, canSuggest: !ownQuestions(sc, prompt.topic.name).length } : null,
    recap:
      room.recapDay !== null
        ? revisitList(b.lecture, visibleTaps(sharedTaps(sc, room), b.minute), sizeAt(sc, room), b.lecture.length, room.marks, room.limits).map((m) => m.topic.name)
        : null,
    examDay: daysBetween(b.lecture.date, b.lecture.examDate),
    fuzzy: moments.filter((m) => !m.clear).length,
  }
}
