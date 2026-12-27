// The demo lecture, its simulated class, and every rule that turns taps into numbers.
// All data here is synthetic: 31 made-up students in a made-up DBMS lecture.

export type Reason = 'fast' | 'example' | 'word' | 'track'
export const REASONS: Reason[] = ['fast', 'example', 'word', 'track']
export const REASON_LABEL: Record<Reason, string> = {
  fast: 'Too fast',
  example: 'The example',
  word: 'New word',
  track: 'Lost track',
}

export interface Topic {
  name: string
  start: number // minute from the start of the lecture, inclusive
  end: number // exclusive
  slide: string // the line on the slide at that point
}

export interface Lecture {
  code: string
  course: string
  title: string
  room: string
  startHour: number
  length: number // minutes
  date: string // the lecture day, ISO
  examDate: string // ISO
  topics: Topic[]
}

export interface Tap {
  id: string
  anonId: string
  minute: number
  reason?: Reason
}

export interface Explanation {
  id: string
  anonId: string
  topic: string
  text: string
  helped: string[] // anonIds of students who said it helped
}

export interface Review {
  anonId: string
  topic: string
  day: number // days after the lecture
  answer: 'yes' | 'fuzzy'
}

export interface Note {
  anonId: string
  topic: string
  text: string
}

export const LECTURE: Lecture = {
  code: 'DB4K',
  course: 'DBMS',
  title: 'Normalisation',
  room: 'Room 402',
  startHour: 10,
  length: 50,
  date: '2026-12-28',
  examDate: '2027-01-22',
  topics: [
    { name: 'Why normalise', start: 0, end: 8, slide: 'The same fact stored twice drifts out of sync.' },
    { name: 'Functional dependencies', start: 8, end: 16, slide: 'If you know X, you always know Y.' },
    { name: '1NF', start: 16, end: 20, slide: 'Every cell holds one value.' },
    { name: 'Partial dependency', start: 20, end: 30, slide: 'A non-key column depends on only part of a composite key.' },
    { name: 'Transitive dependency', start: 30, end: 42, slide: 'A non-key column depends on another non-key column.' },
    { name: 'BCNF', start: 42, end: 48, slide: 'Every determinant must be a candidate key.' },
    { name: 'Recap', start: 48, end: 50, slide: 'One fact, one place.' },
  ],
}

// 31 simulated students. The real visitor who joins makes it 32.
export const SIM_STUDENTS = Array.from({ length: 31 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`)

type SeedTap = [string, number, Reason?]
const SEED: SeedTap[] = [
  ['s05', 2],
  ['s11', 6, 'word'],
  ['s14', 9],
  ['s02', 10, 'word'],
  ['s19', 10],
  ['s07', 11, 'fast'],
  ['s21', 12, 'example'],
  ['s03', 12],
  ['s09', 13, 'word'],
  ['s30', 14],
  ['s12', 17],
  ['s27', 19, 'fast'],
  ['s04', 20],
  ['s08', 21, 'fast'],
  // The planted spike: partial dependency, 10:22 to 10:23.
  ['s01', 22, 'example'],
  ['s06', 22, 'fast'],
  ['s13', 22, 'example'],
  ['s15', 23, 'fast'],
  ['s18', 23, 'word'],
  ['s22', 23, 'example'],
  ['s26', 23, 'fast'],
  ['s29', 23, 'example'],
  ['s10', 24, 'example'],
  ['s20', 24],
  ['s17', 26, 'fast'],
  ['s24', 28],
  // Transitive dependency, 10:33 to 10:34.
  ['s02', 33, 'example'],
  ['s28', 33, 'word'],
  ['s05', 34, 'example'],
  ['s23', 34],
  ['s31', 37],
  // BCNF, 10:44 to 10:45.
  ['s07', 44, 'word'],
  ['s11', 44, 'example'],
  ['s14', 44],
  ['s19', 45, 'word'],
  ['s25', 45, 'fast'],
  ['s30', 45, 'example'],
  ['s21', 47],
]
export const SEED_TAPS: Tap[] = SEED.map(([anonId, minute, reason], i) => ({ id: `seed-${i}`, anonId, minute, reason }))

export const SEED_EXPLANATIONS: Explanation[] = [
  {
    id: 'x1',
    anonId: 's03',
    topic: 'Partial dependency',
    text: "Half the key is enough, so it's a partial dependency.",
    helped: ['s01', 's06', 's13', 's15', 's18'],
  },
  {
    id: 'x2',
    anonId: 's16',
    topic: 'Partial dependency',
    text: 'If the key is (roll no, subject), student name only needs roll no.',
    helped: ['s22', 's26'],
  },
  {
    id: 'x3',
    anonId: 's27',
    topic: 'Partial dependency',
    text: 'Split the table until every column needs the whole key.',
    helped: [],
  },
  {
    id: 'x4',
    anonId: 's09',
    topic: 'Transitive dependency',
    text: 'Roll no gives dept, dept gives HOD. HOD hangs on dept, not on the key.',
    helped: ['s05'],
  },
  {
    id: 'x5',
    anonId: 's04',
    topic: 'BCNF',
    text: 'Anything that decides another column must itself be a key.',
    helped: ['s07', 's19'],
  },
  {
    id: 'x6',
    anonId: 's12',
    topic: 'BCNF',
    text: 'It is 3NF with no exceptions: every left side of a dependency is a key.',
    helped: [],
  },
]

// ---------- Time ----------

export function clockLabel(lecture: Lecture, minute: number): string {
  const total = lecture.startHour * 60 + minute
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export function topicAt(lecture: Lecture, minute: number): Topic {
  const m = Math.min(Math.max(minute, 0), lecture.length - 1)
  return lecture.topics.find((t) => m >= t.start && m < t.end) ?? lecture.topics[lecture.topics.length - 1]
}

const DAY_MS = 86_400_000
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / DAY_MS)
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

export const WINDOW = 2 // minutes: "lost in the last 2 min"

/** Below this, the teacher sees "a few" instead of an exact count, so no one tap stands out. */
export const PRIVACY_FLOOR = 3

export function shownCount(n: number): string {
  return n > 0 && n < PRIVACY_FLOOR ? 'A few' : String(n)
}

/** What the teacher could do next, from the most common reason. */
export function suggestion(reasons: ReasonCount): string {
  const ranked = (Object.entries(reasons) as [Reason | 'none', number][]).filter(([k]) => k !== 'none').sort((a, b) => b[1] - a[1])
  const [top, n] = ranked[0] ?? ['none', 0]
  if (!n) return 'Ask the room which part lost them.'
  return {
    example: 'Try a different example.',
    fast: 'Slow down and go back one slide.',
    word: 'Define the new word in plain terms.',
    track: 'Recap the last two minutes.',
  }[top as Reason]
}

export function alertThreshold(size: number): number {
  return Math.max(3, Math.ceil(size * 0.2))
}

export function revisitThreshold(size: number): number {
  return Math.max(2, Math.ceil(size * 0.1))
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
  return Array.from({ length: upTo + 1 }, (_, m) => new Set(taps.filter((t) => t.minute === m).map((t) => t.anonId)).size)
}

export type ReasonCount = Record<Reason | 'none', number>

/** One reason per lost student in the window: the latest one they picked, or none. */
export function reasonsIn(taps: Tap[], minute: number, window = WINDOW): ReasonCount {
  const latest = new Map<string, Reason | undefined>()
  const inWindow = taps
    .filter((t) => t.minute <= minute && t.minute > minute - window)
    .sort((a, b) => a.minute - b.minute)
  for (const t of inWindow) {
    if (!latest.has(t.anonId) || t.reason) latest.set(t.anonId, t.reason ?? latest.get(t.anonId))
  }
  const out: ReasonCount = { fast: 0, example: 0, word: 0, track: 0, none: 0 }
  for (const r of latest.values()) out[r ?? 'none'] += 1
  return out
}

export interface Moment {
  topic: Topic
  peak: number // most distinct students lost in any 2-minute window of the topic
  at: number // the minute the peak was reached
  lost: Set<string> // everyone who tapped during the topic
}

/** For each topic so far: its worst 2-minute window. */
export function topicMoments(lecture: Lecture, taps: Tap[], upTo = lecture.length): Moment[] {
  return lecture.topics
    .filter((t) => t.start <= upTo)
    .map((topic) => {
      const inTopic = taps.filter((t) => t.minute >= topic.start && t.minute < topic.end && t.minute <= upTo)
      let peak = 0
      let at = topic.start
      for (let m = topic.start; m < Math.min(topic.end, upTo + 1); m++) {
        const n = lostIn(inTopic, m).size
        if (n > peak) {
          peak = n
          at = m
        }
      }
      return { topic, peak, at, lost: new Set(inTopic.map((t) => t.anonId)) }
    })
}

/** The moments worth revisiting next class, worst first: the top three, plus any the teacher marked. */
export function revisitList(lecture: Lecture, taps: Tap[], size: number, upTo = lecture.length, marked: string[] = []): Moment[] {
  const ranked = topicMoments(lecture, taps, upTo).sort((a, b) => b.peak - a.peak || a.at - b.at)
  const top = ranked.filter((m) => m.peak >= revisitThreshold(size)).slice(0, 3)
  const extra = ranked.filter((m) => marked.includes(m.topic.name) && !top.includes(m))
  return [...top, ...extra]
}

// ---------- One student's view ----------

export interface MyMoment {
  topic: Topic
  minute: number // first tap in that topic
}

export function myMoments(lecture: Lecture, taps: Tap[], anonId: string): MyMoment[] {
  const out = new Map<string, MyMoment>()
  for (const t of [...taps].sort((a, b) => a.minute - b.minute)) {
    if (t.anonId !== anonId) continue
    const topic = topicAt(lecture, t.minute)
    if (!out.has(topic.name)) out.set(topic.name, { topic, minute: t.minute })
  }
  return [...out.values()]
}

export function explanationsFor(explanations: Explanation[], topic: string): Explanation[] {
  return explanations.filter((e) => e.topic === topic).sort((a, b) => b.helped.length - a.helped.length)
}

/** Ask a student to explain the worst moment they were not lost in and have not explained yet. */
export function explainPrompt(
  lecture: Lecture,
  taps: Tap[],
  explanations: Explanation[],
  anonId: string,
  size: number,
  upTo = lecture.length,
): Moment | undefined {
  return revisitList(lecture, taps, size, upTo).find(
    (m) => !m.lost.has(anonId) && !explanations.some((e) => e.anonId === anonId && e.topic === m.topic.name),
  )
}

// ---------- Coming back before the exam ----------

export function reviewDays(lecture: Lecture): number[] {
  const exam = daysBetween(lecture.date, lecture.examDate)
  return [...new Set([3, 21, exam - 2])].filter((d) => d > 0 && d < exam).sort((a, b) => a - b)
}

/** The day this moment should come back next, or null once it is settled. */
export function nextDue(lecture: Lecture, reviews: Review[]): number | null {
  const last = [...reviews].sort((a, b) => a.day - b.day).at(-1)
  const days = reviewDays(lecture)
  if (!last) return days[0] ?? null
  if (last.answer === 'fuzzy') return last.day + 2
  return days.find((d) => d > last.day) ?? null
}

export function isClear(reviews: Review[]): boolean {
  return [...reviews].sort((a, b) => a.day - b.day).at(-1)?.answer === 'yes'
}
