// The rules that turn anonymous taps into what a teacher and a student see.
// Pure functions only: the same code runs in the browser demo and in the server.

export type Reason = 'fast' | 'example' | 'word' | 'track'
export const REASONS: Reason[] = ['fast', 'example', 'word', 'track']
export const REASON_LABEL: Record<Reason, string> = {
  fast: 'Too fast',
  example: 'The example',
  word: 'New word',
  track: 'Lost track',
}

export interface Check {
  question: string
  options: string[]
  answer: number
  why?: string[]
}

export const CHECK_LIMITS = { question: 240, option: 100, why: 160 }
export const SLIDE_LIMIT = 160
export const MAX_CHECKS = 3

function plainLine(text: unknown, max: number, optional = false): text is string {
  return typeof text === 'string' && text.length <= max && (optional || !!text.trim()) &&
    !/[\p{Cc}\p{Zl}\p{Zp}]|<[^>]*>/u.test(text)
}

export function validSlide(value: unknown): value is string {
  return plainLine(value, SLIDE_LIMIT, true)
}

function validQuestion(value: unknown): value is Check {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  if (Object.keys(value).some((key) => !['question', 'options', 'answer', 'why'].includes(key))) return false
  const { question, options, answer, why } = value as Partial<Check>
  if (!plainLine(question, CHECK_LIMITS.question) || !Array.isArray(options) || options.length < 2 || options.length > 4) return false
  if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer >= options.length) return false
  if (why !== undefined && (!Array.isArray(why) || why.length !== options.length)) return false
  for (let i = 0; i < options.length; i++) {
    if (!plainLine(options[i], CHECK_LIMITS.option) || (why && !plainLine(why[i], CHECK_LIMITS.why, true))) return false
  }
  return new Set(options.map((s) => s.trim())).size === options.length
}

export function validCheck(value: unknown): value is Check | Check[] {
  if (!Array.isArray(value)) return validQuestion(value)
  return value.length > 0 && value.length <= MAX_CHECKS && Array.from(value).every(validQuestion)
}

export function questionsFor(check: Topic['check']): Check[] {
  return Array.isArray(check) ? check : check ? [check] : []
}

/** The longest course, title, room or topic name. A calendar reminder's link refuses longer ones. */
export const NAME_LIMIT = 200

export interface Topic {
  name: string
  start: number // minute from the start of the lecture, inclusive
  end: number // exclusive
  slide: string // the line on the slide at that point
  check?: Check | Check[]
}

export interface Lecture {
  code: string
  course: string
  title: string
  room: string
  startHour: number
  startMin?: number
  length: number // minutes
  date: string // the lecture day, ISO
  utcOffset?: number // the classroom's minutes ahead of UTC; optional so saved lectures still load
  examDate: string // ISO
  topics: Topic[]
}

export interface Tap {
  id: string
  anonId: string
  minute: number
  reason?: Reason
  topic?: string // the topic when the tap was recorded, so a later "next topic" cannot move it
  private?: true // saved for the student only: left out of every count, alert and explanation request
  skipped?: true // the demo jumped ahead to its scripted moment for this tap
  moved?: true // the student said it was about another topic than the one the plan was on
}

export const OFFICE_TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

export const MEDIA_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  pdf: ['application/pdf'],
  audio: ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'],
  file: ['text/plain', OFFICE_TYPES.docx, OFFICE_TYPES.pptx],
}
export const MEDIA_COUNT = 3
export const AUDIO_SECONDS = 60
export const mediaLimit = (kind: Media['kind']) => (kind === 'audio' ? 3 : 5) * 1024 * 1024

export interface Media {
  id: string
  kind: keyof typeof MEDIA_TYPES
  name: string
  mime: string
  bytes: number
  seconds?: number
  src?: string // Only built-in examples may reference a static asset.
}

export function validMediaName(name: unknown): name is string {
  return plainLine(name, 80) && !/[<>/\\\p{Cf}]/u.test(name)
}

// Shared by the reducer and the socket boundary. Never accept URLs or file data from commands.
export function validMedia(value: unknown): value is Media[] {
  if (!Array.isArray(value) || value.length > MEDIA_COUNT) return false
  const ids = new Set<string>()
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false
    if (Object.keys(item).some((k) => !['id', 'kind', 'name', 'mime', 'bytes', 'seconds'].includes(k))) return false
    const { id, kind, name, mime, bytes, seconds } = item as Media
    if (typeof id !== 'string' || !/^[a-z0-9_-]{3,64}$/i.test(id) || ids.has(id)) return false
    ids.add(id)
    if (typeof kind !== 'string' || !Object.hasOwn(MEDIA_TYPES, kind) || !MEDIA_TYPES[kind].includes(mime)) return false
    if (!validMediaName(name) || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > mediaLimit(kind)) return false
    if (mime === OFFICE_TYPES.docx && !/\.docx$/i.test(name)) return false
    if (mime === OFFICE_TYPES.pptx && !/\.pptx$/i.test(name)) return false
    if (kind === 'audio') {
      if (typeof seconds !== 'number' || !(seconds > 0 && seconds <= AUDIO_SECONDS)) return false
    } else if (seconds !== undefined) return false
  }
  return true
}

export interface Explanation {
  id: string
  anonId: string
  topic: string
  text: string
  media?: Media[]
  /** A practice question the classmate suggests. It counts only once the teacher ticks the explanation. */
  check?: Check
  helped: string[] // anonIds of students who said it helped
  /** Written by the teacher, for a moment no classmate explained. */
  teacher?: true
}

export interface Review {
  anonId: string
  topic: string
  day: number // days after the lecture
  answer: 'yes' | 'fuzzy'
}

export interface Attempt {
  anonId: string
  topic: string
  choice: number
  correct: boolean
  attempt?: number // Older saved attempts have only their position in the list.
  day?: number // Day answered, or scheduled appearance for simulated classmates.
  questionIndex?: number // Earlier rooms only had question zero.
  source?: string // The explanation a classmate's question came with; absent for the teacher's own.
}

// ---------- Time ----------

export function clockLabel(lecture: Lecture, minute: number): string {
  const total = lecture.startHour * 60 + (lecture.startMin ?? 0) + minute
  return `${Math.floor(total / 60) % 24}:${String(total % 60).padStart(2, '0')}`
}

export function topicAt(lecture: Lecture, minute: number): Topic {
  const m = Math.min(Math.max(minute, 0), lecture.length - 1)
  return lecture.topics.find((t) => m >= t.start && m < t.end) ?? lecture.topics[lecture.topics.length - 1]
}

/** The topic a tap belongs to: the one recorded with it, else the one at its minute. */
export function tapTopic(lecture: Lecture, tap: Tap): Topic {
  return (tap.topic && [...lecture.topics, ASIDE].find((t) => t.name === tap.topic)) || topicAt(lecture, tap.minute)
}

/** Whether a topic can have this name. Huh uses the outside one itself, and topic names are keys in plain objects. */
export const validTopicName = (name: string) =>
  name.length <= NAME_LIMIT && name !== ASIDE.name && !Object.hasOwn(Object.prototype, name)

/** The button that ends a recall without a question. The demo's guide names it too. */
export const revealLabel = (topic: Topic, explained: boolean) =>
  topic.slide?.trim() ? 'Show the key idea' : explained ? 'Show the explanation' : 'Next'

/** Something from outside the plan. It counts in the live total and is saved for the student, but classmates aren't asked about it. */
export const ASIDE: Topic = { name: 'A question someone asked', start: 0, end: 0, slide: '' }

const DAY_MS = 86_400_000
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / DAY_MS)
}

/** Today's date in the classroom, so practice comes back on the same day everywhere. */
export function classroomDate(lecture: Lecture, now: number): string {
  return new Date(now + (lecture.utcOffset ?? 0) * 60_000).toISOString().slice(0, 10)
}

export function dateLabel(lecture: Lecture, day: number): string {
  const d = new Date(Date.parse(lecture.date) + day * DAY_MS)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export function agoLabel(daysAgo: number): string {
  if (daysAgo <= 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  if (daysAgo < 7) return `${daysAgo} days ago`
  const weeks = Math.round(daysAgo / 7)
  return weeks === 1 ? '1 week ago' : `${weeks} weeks ago`
}

// ---------- Counting ----------

export const WINDOW = 2 // minutes: "lost in the last 2 minutes"

/** Below this, people see "a few" instead of an exact count, so no single tap stands out. */
export const PRIVACY_FLOOR = 3

export function shownCount(n: number): string {
  return n > 0 && n < PRIVACY_FLOOR ? 'A few' : String(n)
}

/** Distinct students with a tap in the window that ends at `minute`. */
export function lostIn(taps: Tap[], minute: number, window = WINDOW): Set<string> {
  const ids = new Set<string>()
  for (const t of taps) if (t.minute <= minute && t.minute > minute - window) ids.add(t.anonId)
  return ids
}

export function visibleTaps(taps: Tap[], minute: number): Tap[] {
  return taps.filter((t) => t.minute <= minute)
}

/** Distinct students who tapped in each minute, from 0 up to `upTo`. */
export function perMinute(taps: Tap[], upTo: number): number[] {
  const sets = Array.from({ length: Math.max(0, upTo + 1) }, () => new Set<string>())
  for (const t of taps) if (t.minute >= 0 && t.minute <= upTo) sets[t.minute].add(t.anonId)
  return sets.map((s) => s.size)
}

/** The 2-minute window count at every minute up to `upTo`. */
export function windowSeries(taps: Tap[], upTo: number): number[] {
  const byMinute = Array.from({ length: Math.max(0, upTo + 1) }, () => [] as string[])
  for (const t of taps) if (t.minute >= 0 && t.minute <= upTo) byMinute[t.minute].push(t.anonId)
  return byMinute.map((_, m) => new Set([...(byMinute[m - 1] ?? []), ...byMinute[m]]).size)
}

// ---------- The detector ----------

/**
 * Alert when the 2-minute count is at least
 *  - 4 students,
 *  - 5% of the class, and
 *  - 4 times the class's usual level so far: the median 2-minute count, which one earlier spike cannot drag up.
 * The usual level never drops below 1% of the class, so a quiet start does not alert on noise.
 * A fixed share of the class would miss big halls, where only some lost students ever tap.
 */
export const DETECTOR = { floor: 4, minShare: 0.05, lift: 4, prior: 0.01 }
export type DetectorConfig = typeof DETECTOR

function median(xs: number[]): number {
  if (xs.length === 0) return 0
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export function usualLevel(series: number[], minute: number, size: number, d: DetectorConfig = DETECTOR): number {
  const past = series.slice(1, Math.max(1, minute - 1)) // windows that end before this one starts
  return Math.max(d.prior * size, median(past))
}

export function thresholdAt(series: number[], minute: number, size: number, d: DetectorConfig = DETECTOR): number {
  return Math.max(d.floor, Math.ceil(d.minShare * size), Math.ceil(d.lift * usualLevel(series, minute, size, d)))
}

/** From this minute on the teacher wants an alert at `students`, or null to go back to the suggested limit. */
export interface Limit {
  minute: number
  students: number | null
}

/** The limit the teacher had set at a minute, if any. A later change never rewrites an earlier alert. */
export function limitAt(limits: Limit[], minute: number): number | null {
  return limits.findLast((l) => l.minute <= minute)?.students ?? null
}

/** How many students are in class: one number, or the number at each minute, so a late joiner never undoes an earlier alert. */
export type ClassSize = number | ((minute: number) => number)

/** For each minute up to `upTo`: is the alert on? */
export function alertMinutes(taps: Tap[], upTo: number, size: ClassSize, d: DetectorConfig = DETECTOR, limits: Limit[] = []): boolean[] {
  const series = windowSeries(taps, upTo)
  return series.map((n, m) => n >= (limitAt(limits, m) ?? thresholdAt(series, m, typeof size === 'number' ? size : size(m), d)))
}

/** The simple rule the detector is compared with: alert at 20% of the class. */
export function fixedAlertMinutes(taps: Tap[], upTo: number, size: number, share = 0.2): boolean[] {
  return windowSeries(taps, upTo).map((n) => n >= Math.max(PRIVACY_FLOOR, Math.ceil(share * size)))
}

export type ReasonCount = Record<Reason | 'none', number>

/** One reason per lost student in the window: the latest one they picked, or none. */
export function reasonsIn(taps: Tap[], minute: number, window = WINDOW): ReasonCount {
  return countReasons(taps.filter((t) => t.minute <= minute && t.minute > minute - window))
}

/** One reason per student, the latest they gave. */
export function countReasons(taps: Tap[]): ReasonCount {
  const latest = new Map<string, Reason | undefined>()
  for (const t of [...taps].sort((a, b) => a.minute - b.minute)) {
    if (!latest.has(t.anonId) || t.reason) latest.set(t.anonId, t.reason ?? latest.get(t.anonId))
  }
  const out: ReasonCount = { fast: 0, example: 0, word: 0, track: 0, none: 0 }
  for (const r of latest.values()) out[r ?? 'none'] += 1
  return out
}

const NEXT_TIME: Record<Reason, string> = {
  example: 'try a different example.',
  fast: 'go slower here.',
  word: 'define the new word first.',
  track: 'recap before moving on.',
}

/** After class: what to change, but only when one reason stands out and enough students gave it. */
export function nextTime(reasons: ReasonCount): string | null {
  const [top, second] = [...REASONS].sort((a, b) => reasons[b] - reasons[a])
  return reasons[top] >= PRIVACY_FLOOR && reasons[top] > reasons[second] ? NEXT_TIME[top] : null
}

/** What the teacher could do next, from the most common reason. */
export function suggestion(reasons: ReasonCount): string {
  const ranked = (Object.entries(reasons) as [Reason | 'none', number][])
    .filter(([k]) => k !== 'none')
    .sort((a, b) => b[1] - a[1])
  const [top, n] = ranked[0] ?? ['none', 0]
  if (!n) return 'Ask the room which part lost them.'
  return {
    example: 'Try a different example.',
    fast: 'Slow down and go back one slide.',
    word: 'Define the new word in plain terms.',
    track: 'Recap the last two minutes.',
  }[top as Reason]
}

// ---------- Moments ----------

export interface Moment {
  topic: Topic
  peak: number // most distinct students lost in any 2-minute window of the topic
  at: number // the minute the peak was reached
  alerted: boolean // the detector fired during this topic
  lost: Set<string> // everyone who tapped during the topic
}

/** For each topic so far: its worst 2-minute window, and whether the alert fired. */
export function topicMoments(lecture: Lecture, taps: Tap[], size: ClassSize, upTo = lecture.length, limits: Limit[] = []): Moment[] {
  const last = Math.min(upTo, lecture.length - 1)
  const alerts = alertMinutes(taps, last, size, DETECTOR, limits)
  // A student can move a tap to a topic the class hasn't reached yet.
  const tapped = new Set(taps.filter((t) => t.minute <= last).map((t) => tapTopic(lecture, t)))
  return lecture.topics
    .filter((t) => t.start <= last || tapped.has(t))
    .map((topic) => {
      const inTopic = taps.filter((t) => tapTopic(lecture, t) === topic && t.minute <= last)
      const moved = inTopic.filter((t) => t.moved)
      const stayed = inTopic.filter((t) => !t.moved)
      // A tap recorded just before the teacher moved on still counts for its own topic.
      const end = Math.max(topic.end, ...stayed.map((t) => t.minute + 1))
      let peak = 0
      let at = topic.start
      let alerted = false
      const start = Math.min(topic.start, ...inTopic.map((t) => t.minute))
      // A moved tap stays in the two-minute count for one more minute, when the alert may only just fire.
      const until = Math.max(end, ...moved.map((t) => t.minute + WINDOW))
      for (let m = start; m < Math.min(until, last + 1); m++) {
        const n = lostIn(inTopic, m).size
        if (n > peak) {
          peak = n
          at = m
        }
        // An alert at the end of one topic lasts into the next. Credit only a topic someone tapped.
        // One moved tap must not drag along an alert about something else, unless most of the taps behind it moved too.
        const own = m < end && lostIn(stayed, m).size > 0
        if (alerts[m] && (own || (lostIn(moved, m).size > 0 && n * 2 >= lostIn(taps, m).size))) alerted = true
      }
      return { topic, peak, at, alerted, lost: new Set(inTopic.map((t) => t.anonId)) }
    })
}

/** The moments to revisit next class: topics that set off the alert (worst first, at most three), plus any the teacher marked. */
export function revisitList(
  lecture: Lecture,
  taps: Tap[],
  size: ClassSize,
  upTo = lecture.length,
  marked: string[] = [],
  limits: Limit[] = [],
): Moment[] {
  const ranked = topicMoments(lecture, taps, size, upTo, limits).sort((a, b) => b.peak - a.peak || a.at - b.at)
  const top = ranked.filter((m) => m.alerted).slice(0, 3)
  const extra = ranked.filter((m) => marked.includes(m.topic.name) && !top.includes(m))
  return [...top, ...extra]
}

// ---------- One student's view ----------

export interface MyMoment {
  topic: Topic
  minute: number // first tap in that topic
  reason?: Reason
}

export function myMoments(lecture: Lecture, taps: Tap[], anonId: string): MyMoment[] {
  const out = new Map<string, MyMoment>()
  for (const t of [...taps].sort((a, b) => a.minute - b.minute)) {
    if (t.anonId !== anonId) continue
    const topic = tapTopic(lecture, t)
    const moment = out.get(topic.name)
    if (!moment) out.set(topic.name, { topic, minute: t.minute, reason: t.reason })
    else if (t.reason) moment.reason = t.reason
  }
  return [...out.values()]
}

export function explanationsFor<E extends { topic: string; helped: number; checked?: boolean; teacher?: true }>(explanations: E[], topic: string): E[] {
  return explanations
    .filter((e) => e.topic === topic)
    .sort((a, b) => Number(!!b.teacher) - Number(!!a.teacher) || Number(!!b.checked) - Number(!!a.checked) || b.helped - a.helped)
}

/** Ask a student to explain the worst moment they were not lost in and have not explained yet. */
export function explainPrompt(
  lecture: Lecture,
  taps: Tap[],
  explanations: Explanation[],
  anonId: string,
  size: ClassSize,
  upTo = lecture.length,
  limits: Limit[] = [],
): Moment | undefined {
  const mine = new Set(taps.filter((t) => t.anonId === anonId).map((t) => tapTopic(lecture, t)))
  const open = (m: Moment) => !mine.has(m.topic) && !explanations.some((e) => e.anonId === anonId && e.topic === m.topic.name)
  // Every topic that set off the alert comes first. After those, one that only a few tapped still deserves an explanation.
  // The student's own private taps only rule topics out: they never change the order.
  return topicMoments(lecture, taps.filter((t) => !t.private), size, upTo, limits)
    .filter((m) => m.peak > 0)
    .sort((a, b) => Number(b.alerted) - Number(a.alerted) || b.peak - a.peak || a.at - b.at)
    .find(open)
}

// ---------- Coming back before the exam ----------

/** Check-in days: 3 days after, 3 weeks after, and 2 days before the exam, all before the exam. */
export function reviewDays(lecture: Lecture): number[] {
  const exam = daysBetween(lecture.date, lecture.examDate)
  return [...new Set([3, 21, exam - 2])].filter((d) => d > 0 && d < exam).sort((a, b) => a - b)
}

/** The day this moment should come back next, or null once it is settled. Never on or after the exam day. */
export function nextDue(lecture: Lecture, reviews: Review[]): number | null {
  const exam = daysBetween(lecture.date, lecture.examDate)
  const last = [...reviews].sort((a, b) => a.day - b.day).at(-1)
  const days = reviewDays(lecture)
  let next: number | null
  if (!last) next = days[0] ?? null
  else if (last.answer === 'fuzzy') next = last.day + 2
  else next = days.find((d) => d > last.day) ?? null
  if (next === null) return null
  if (next < exam) return next
  // A fuzzy moment still gets one last look the day before the exam.
  return last?.answer === 'fuzzy' && last.day < exam - 1 ? exam - 1 : null
}

export function isClear(reviews: Review[]): boolean {
  return [...reviews].sort((a, b) => a.day - b.day).at(-1)?.answer === 'yes'
}
