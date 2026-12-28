import type { Keepsake } from './engine'
import { NAME_LIMIT, REASONS, questionsFor, validCheck, validSlide, type Check } from './lecture'
import { keptView } from './kept'

// Safari deletes a site's storage after seven days without a visit, and an app on an iPhone's home screen can't read what
// Safari saved. So a calendar reminder carries the moment itself, in the part of its link that is never sent to a server.

const MAX_PACKED = 6000
const MAX_JSON = 40_000
const MAX_EXPLANATIONS = 3

async function through(bytes: Uint8Array<ArrayBuffer>, transform: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer())
}

/** One topic of a saved class, without the student's ID. */
function onlyTopic(k: Keepsake, name: string): Keepsake {
  const mine = <T extends { topic?: string; anonId: string }>(list: T[]) =>
    list.filter((entry) => entry.topic === name).map((entry) => ({ ...entry, anonId: '' }))
  const topic = k.lecture.topics.find((t) => t.name === name)!
  const taps = k.taps.filter((t) => t.topic ? t.topic === name : t.minute >= topic.start && t.minute < topic.end)
  return {
    me: '',
    lecture: { ...k.lecture, topics: [topic] },
    taps: taps.map((t) => ({ ...t, anonId: '', topic: name })),
    // The first ones rank highest. A classmate's question comes with its explanation, so that one always stays.
    explanations: k.explanations.filter((e) => e.topic === name).filter((e, i) => i < MAX_EXPLANATIONS || e.check),
    reviews: mine(k.reviews),
    attempts: mine(k.attempts),
  }
}

export async function pack(k: Keepsake, topic: string): Promise<string> {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(onlyTopic(k, topic)))
    const packed = await through(bytes, new CompressionStream('deflate-raw'))
    const text = btoa(String.fromCharCode(...packed)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
    return text.length <= MAX_PACKED ? text : ''
  } catch {
    // An older browser still gets a reminder, with a link that needs this phone's copy.
    return ''
  }
}

function need(ok: unknown): asserts ok {
  if (!ok) throw new Error('Not a saved moment')
}
function text(value: unknown, max: number, optional = false) {
  need(typeof value === 'string' && value.length <= max && (optional || value.trim()))
  return value
}
function whole(value: unknown, max: number) {
  need(Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max)
  return value as number
}
function date(value: unknown) {
  need(typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)))
  return value
}
function check(value: unknown): Check | Check[] | undefined {
  need(value === undefined || validCheck(value))
  return value
}
function few<T, R>(value: T[], max: number, copy: (item: T) => R): R[] {
  need(Array.isArray(value) && value.length <= max)
  return value.map(copy)
}

/** A link can be edited by anyone, so copy only the fields a saved moment has and refuse everything else. */
function clean(raw: Keepsake, me: string): Keepsake {
  const l = raw.lecture
  need(/^[A-Z0-9]{4}$/.test(l.code) && l.topics.length === 1)
  const [t] = l.topics
  const topic = text(t.name, NAME_LIMIT)
  // The engine uses topic names as keys in plain objects.
  need(!Object.hasOwn(Object.prototype, topic))
  const length = whole(l.length, 240)
  need(validSlide(t.slide))
  const questions = check(t.check)
  return {
    me,
    lecture: {
      code: l.code, course: text(l.course, NAME_LIMIT), title: text(l.title, NAME_LIMIT), room: text(l.room, NAME_LIMIT, true), length,
      date: date(l.date), examDate: date(l.examDate), startHour: whole(l.startHour, 23), startMin: whole(l.startMin ?? 0, 59),
      ...(l.utcOffset !== undefined && { utcOffset: whole(l.utcOffset + 720, 1560) - 720 }),
      topics: [{ name: topic, start: whole(t.start, length), end: whole(t.end, length), slide: t.slide, ...(questions && { check: questions }) }],
    },
    taps: few(raw.taps, 50, (tap) => {
      need(tap.reason === undefined || REASONS.includes(tap.reason))
      return {
        id: text(tap.id, 100), anonId: me, minute: whole(tap.minute, length), topic,
        ...(tap.reason && { reason: tap.reason }), ...(tap.private === true && { private: true as const }),
      }
    }),
    explanations: few(raw.explanations, MAX_EXPLANATIONS + 1, (e) => {
      const question = check(e.check)
      return {
        id: text(e.id, 100), topic, text: text(e.text, 1000), checked: e.checked === true,
        ...(e.teacher === true && { teacher: true as const }), ...(question && { check: questionsFor(question)[0] }),
      }
    }),
    reviews: few(raw.reviews, 50, (r) => {
      need(r.answer === 'yes' || r.answer === 'fuzzy')
      return { anonId: me, topic, day: whole(r.day, 3660), answer: r.answer }
    }),
    attempts: few(raw.attempts, 200, (a) => ({
      anonId: me, topic, choice: whole(a.choice, 10), correct: a.correct === true,
      ...(a.attempt !== undefined && { attempt: whole(a.attempt, 1000) }), ...(a.day !== undefined && { day: whole(a.day, 3660) }),
      ...(a.questionIndex !== undefined && { questionIndex: whole(a.questionIndex, 10) }),
      ...(a.source !== undefined && { source: text(a.source, 100) }),
    })),
  }
}

export async function unpack(packed: string, me: string): Promise<Keepsake | undefined> {
  try {
    need(packed.length <= MAX_PACKED)
    const bytes = Uint8Array.from(atob(packed.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
    const json = await through(bytes, new DecompressionStream('deflate-raw'))
    need(json.length <= MAX_JSON)
    const k = clean(JSON.parse(new TextDecoder().decode(json)), me)
    // It must also open: the screens have no way to recover from a class that doesn't.
    need(keptView(k, Date.now()).moments.length === 1)
    return k
  } catch {
    return undefined
  }
}
