import { afterEach, expect, it, vi } from 'vitest'
import { fromKeepsake, initialEngine, keepsakeFor, reduce, studentView, type Command } from './engine'
import { practiceCalendar, remainingDays } from './calendar'
import type { Lecture } from './lecture'

const code = 'AB12'
const anonId = 'visitor'
const other = 'foreign-student'
const check = { question: 'Which is even?', options: ['3', '4'], answer: 1, why: ['Odd.', 'Divides by two.'] }
const lecture: Lecture = {
  code, course: 'Maths', title: 'Numbers', room: 'A', length: 30, startHour: 10,
  date: '2026-12-20', examDate: '2027-01-31',
  topics: [
    { name: 'Parity', start: 0, end: 10, slide: 'Pairs', check: [check, { ...check, question: 'Which makes pairs?' }] },
    { name: 'Odds', start: 10, end: 20, slide: 'Odd numbers' },
    { name: 'Unrelated', start: 20, end: 30, slide: 'Other slide', check: { ...check, question: 'Other question' } },
  ],
}
const now = Date.parse(lecture.date)
const later = now + 21 * 86_400_000

function room() {
  let state = initialEngine()
  function send(cmd: Command) {
    const r = reduce(state, cmd, now)
    expect(r.ok, r.note).toBe(true)
    state = r.state
  }
  send({ type: 'create', lecture, code, simulate: false, students: 10 })
  send({ type: 'join', code, anonId })
  send({ type: 'tap', code, anonId, id: 'mine', private: true })
  send({ type: 'clock', code, action: 'seek', minute: 10 })
  send({ type: 'tap', code, anonId, id: 'shared' })
  send({ type: 'join', code, anonId: other })
  send({ type: 'clock', code, action: 'seek', minute: 20 })
  send({ type: 'tap', code, anonId: other, id: 'theirs' })
  // Saved from the first tap: a student may leave before the class ends.
  expect(keepsakeFor(state, code, anonId)?.taps).toMatchObject([{ id: 'mine' }, { id: 'shared' }])
  send({ type: 'clock', code, action: 'end' })
  send({ type: 'explain', code, anonId: other, topic: 'Odds', id: 'good', text: 'One left over', check })
  send({ type: 'check', code, id: 'good' })
  send({ type: 'helped', code, id: 'good', anonId })
  send({ type: 'teach', code, id: 'hidden', topic: 'Odds', text: 'Secret explanation' })
  send({ type: 'hide', code, id: 'hidden' })
  send({ type: 'teach', code, id: 'teacher-note', topic: 'Odds', text: 'Count in pairs' })
  send({ type: 'teach', code, id: 'other-note', topic: 'Unrelated', text: 'Other text' })
  send({ type: 'answer', code, anonId: other, topic: 'Unrelated', choice: 0 })
  send({ type: 'review', code, anonId: other, topic: 'Odds', answer: 'fuzzy' })
  send({ type: 'review', code, anonId, topic: 'Unrelated', answer: 'yes' })
  send({ type: 'review', code, anonId, topic: 'Parity', answer: 'yes' })
  send({ type: 'answer', code, anonId, topic: 'Odds', choice: 1 })
  return state
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('keeps only personal topics, practice and visible replies, without author ids or votes', () => {
  const state = room()
  const k = keepsakeFor(state, code, anonId)!
  expect(k.lecture.topics.map((t) => t.name)).toEqual(['Parity', 'Odds'])
  expect(k.taps).toMatchObject([{ id: 'mine', private: true }, { id: 'shared' }])
  expect(k.explanations).toMatchObject([
    { id: 'teacher-note', teacher: true },
    { id: 'good', checked: true, check },
  ])
  expect(k.reviews).toHaveLength(1)
  expect(k.attempts).toMatchObject([{ choice: 1, source: 'good' }])
  expect(JSON.stringify(k)).not.toMatch(/foreign-student|theirs|Unrelated|Other |hidden|Secret|helped|peak|joined/)
  expect(keepsakeFor(state, code, other)?.explanations).toHaveLength(1)
  expect(keepsakeFor(state, code, 'nobody')).toBeUndefined()
  expect(keepsakeFor(state, 'CALM', anonId)).toBeUndefined()
})

it('restores the same practice, including a verified source, multiple checks and real days', () => {
  const state = room()
  const copy = fromKeepsake(JSON.parse(JSON.stringify(keepsakeFor(state, code, anonId))))
  const view = studentView(copy, code, anonId, later)!
  expect(view).toMatchObject({ isJoined: true, over: true, day: 21, demo: false })
  expect(view.moments.map((m) => m.check)).toEqual(studentView(state, code, anonId, later)!.moments.map((m) => m.check))
  expect(view.moments[0].check?.question).toBe('Which makes pairs?')
  expect(view.moments[1].check).not.toHaveProperty('answer')
  expect(studentView(copy, code, anonId, now)?.moments[1].check).toEqual(check)
  const answer = reduce(copy, { type: 'answer', code, topic: 'Odds', choice: 0, anonId }, later)
  expect(answer.correct).toBe(false)
  expect(answer.state.rooms[code].attempts?.at(-1)).toMatchObject({ source: 'good', attempt: 2, day: 21 })
  const reviewed = reduce(answer.state, { type: 'review', code, topic: 'Odds', answer: 'fuzzy', anonId }, later)
  expect(studentView(reviewed.state, code, anonId, later)?.moments[1].nextDue).toBe(23)
  const hidden = reduce(state, { type: 'hide', code, id: 'good' }, now)
  const kept = keepsakeFor(hidden.state, code, anonId)!
  expect(kept.explanations).toHaveLength(1)
  expect(studentView(fromKeepsake(kept), code, anonId, later)?.moments[1].check).toBeNull()
})

it.each(['blocked', 'full'])('keeps practising in memory when storage is %s', async (mode) => {
  const fail = () => { throw new Error(mode) }
  vi.stubGlobal('localStorage', { getItem: mode === 'blocked' ? fail : () => null, setItem: fail })
  const phone = await import('./kept')
  const k = keepsakeFor(room(), code, anonId)!
  phone.keep(k)
  expect(phone.isStored(code, lecture.date)).toBe(false)
  expect(phone.practise(k, { type: 'answer', code, topic: 'Odds', choice: 1, anonId }, later)).toBe(true)
  expect(phone.keptView(phone.findKept(code)!, later).moments[1].lastCorrect).toBe(true)
})

it('opens the other classes when one saved class is damaged', async () => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k), setItem: (k: string, s: string) => data.set(k, s) })
  const k = keepsakeFor(room(), code, anonId)!
  data.set('huh:kept', JSON.stringify([{ ...k, taps: [null] }, { ...k, lecture: { ...k.lecture, code: 'GOOD' } }]))
  const phone = await import('./kept')
  expect(phone.findKept(code)).toBeUndefined()
  expect(phone.keptView(phone.findKept('GOOD')!, later).moments.length).toBeGreaterThan(0)
})

it('keeps 40 newest dates, replaces the same lecture and removes just one', async () => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k), setItem: (k: string, s: string) => data.set(k, s) })
  const phone = await import('./kept')
  const k = keepsakeFor(room(), code, anonId)!
  for (let i = 40; i >= 0; i--) {
    const date = new Date(now + i * 86_400_000).toISOString().slice(0, 10)
    phone.keep({ ...k, lecture: { ...k.lecture, date } })
  }
  expect(phone.findKept(code, lecture.date)).toBeUndefined()
  const latest = phone.findKept(code)!
  expect(latest.lecture.date).toBe('2027-01-29')
  phone.keep({ ...latest, explanations: [] })
  expect(JSON.parse(data.get('huh:kept')!)).toHaveLength(40)
  expect(phone.findKept(code)?.explanations).toEqual([])
  phone.removeKept(latest)
  phone.keep(latest)
  expect(phone.findKept(code)?.lecture.date).toBe('2027-01-28')
})

it('accepts a moderation refresh after a local retry without dropping or duplicating practice', async () => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k), setItem: (k: string, s: string) => data.set(k, s) })
  const phone = await import('./kept')
  const k = keepsakeFor(room(), code, anonId)!
  phone.keep(k)
  const answer = { type: 'answer', code, anonId, topic: 'Odds' } as const
  phone.practise(k, { ...answer, choice: 0 }, later)
  phone.practise(k, { ...answer, choice: 1 }, later)
  phone.practise(k, { type: 'review', code, anonId, topic: 'Odds', answer: 'yes' }, later)
  const update = { ...k, explanations: k.explanations.filter((e) => !e.teacher) }
  phone.keep(update)
  phone.keep(update)
  vi.resetModules()
  const saved = (await import('./kept')).findKept(code)!
  const m = studentView(fromKeepsake(saved), code, anonId, later)!.moments[1]
  expect(m.explanations).toHaveLength(1)
  expect(m).toMatchObject({ attempts: 2, lastCorrect: true, checks: 1, due: false, nextDue: 40 })
})

it('exports remaining all-day dates, stable ids, UTC stamps and escaped, folded CRLF lines', () => {
  expect(remainingDays(lecture, 0, 3)).toEqual([3, 21, 40])
  expect(remainingDays(lecture, 21, 23)).toEqual([23, 40])
  expect(remainingDays(lecture, 41, 3)).toEqual([])
  expect(remainingDays(lecture, 0, null)).toEqual([])
  const days = remainingDays(lecture, 21, 3)
  const topic = 'A, B; C\\D\r\n' + 'é'.repeat(60)
  const link = 'https://example.org/?live#/moments?code=AB12&date=2026-12-20&topic=Pairs'
  const build = (time: number) => practiceCalendar(lecture, topic, days, link, new Date(time))
  const raw = build(now)
  expect(raw.endsWith('END:VCALENDAR\r\n')).toBe(true)
  expect(raw.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
  for (const line of raw.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  const text = raw.replaceAll('\r\n ', '')
  expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2)
  expect(text).toContain('DTSTAMP:20261220T000000Z')
  expect(text).toContain('DTSTART;VALUE=DATE:20270110\r\nDTEND;VALUE=DATE:20270111')
  expect(text).toContain('DTSTART;VALUE=DATE:20270129')
  expect(text).toContain('SUMMARY:Huh: practise A\\, B\\; C\\\\D\\n' + 'é'.repeat(60))
  expect(text).toContain('DESCRIPTION:' + link)
  expect(text).not.toMatch(/Which|visitor|Odd numbers/)
  const ids = (s: string) => s.replaceAll('\r\n ', '').match(/^UID:.+$/gm)
  expect(new Set(ids(raw)).size).toBe(2)
  expect(ids(raw)).toEqual(ids(build(later)))
})
