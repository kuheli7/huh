import { describe, expect, it, vi } from 'vitest'
import {
  freshRoom,
  initialEngine,
  reduce,
  studentView,
  teacherView,
  type Command,
  type EngineState,
} from './engine'
import { alertMinutes, clockLabel, isClear, lostIn, nextDue, questionsFor, topicMoments, type Review } from './lecture'
import { QUIET_CODE, SCENARIOS } from './scenarios'

const ME = 'v-me1'
const T0 = 1_000_000
const DB = SCENARIOS.DB4K
const MS = DB.msPerMinute

function run(cmds: [Command, number][], s: EngineState = initialEngine()): EngineState {
  for (const [c, t] of cmds) s = reduce(s, c, t).state
  return s
}

/** The visitor taps as soon as they join at 10:23. */
function demoWithTap(): { s: EngineState; now: number } {
  const now = T0
  const s = run([
    [{ type: 'join', code: 'DB4K', anonId: ME }, T0],
    [{ type: 'tap', code: 'DB4K', anonId: ME, id: 't-1' }, now],
  ])
  return { s, now }
}

describe('the live count', () => {
  it('starts the demo lecture when the first student joins, then waits at 10:23 for their tap', () => {
    const s = run([[{ type: 'join', code: 'DB4K', anonId: ME }, T0]])
    const v = teacherView(s, 'DB4K', T0 + 100 * MS)!
    expect(clockLabel(v.lecture, v.minute)).toBe('10:23')
    expect(v.holding).toBe(true)
    expect(v.lost).toBe(7)
  })

  it('releases the hold on an immediate tap and counts two lecture minutes of cooldown', () => {
    const { s, now } = demoWithTap()
    expect(studentView(s, 'DB4K', ME, now)).toMatchObject({ minute: 23, coolingDown: true, holding: false })
    const resume = now + 60_000
    expect(teacherView(s, 'DB4K', resume + MS - 1)).toMatchObject({ minute: 23, alert: true })
    expect(studentView(s, 'DB4K', ME, resume + MS)).toMatchObject({ minute: 24, coolingDown: true })
    expect(studentView(s, 'DB4K', ME, resume + 2 * MS)).toMatchObject({ minute: 25, coolingDown: false, running: true })
  })

  it('shows 8 of 32 once the visitor taps, with the alert on', () => {
    const { s, now } = demoWithTap()
    const v = teacherView(s, 'DB4K', now)!
    expect([v.lost, v.size, v.alert]).toEqual([8, 32, true])
    expect(v.reasons).toEqual({ example: 4, fast: 1, word: 1, track: 0, none: 1 })
    expect(v.suggestion).toBe('Try a different example.')
    expect(v.holding).toBe(false)
  })

  it('counts a student once per 2-minute window and rejects a second tap', () => {
    const { s, now } = demoWithTap()
    const r = reduce(s, { type: 'tap', code: 'DB4K', anonId: ME, id: 't-2' }, now + 1000)
    expect(r.ok).toBe(false)
    expect(studentView(r.state, 'DB4K', ME, now)!.coolingDown).toBe(true)
  })

  it('lowers the count when a tap is undone', () => {
    const { s, now } = demoWithTap()
    const after = reduce(s, { type: 'undo', code: 'DB4K', anonId: ME, id: 't-1' }, now).state
    expect(teacherView(after, 'DB4K', now)).toMatchObject({ lost: 7, alert: false })
  })

  it('does not alert on the background noise before the spike', () => {
    const v = teacherView(initialEngine(), 'DB4K', T0)!
    expect(v.minute).toBe(23)
    expect(v.alert).toBe(false)
    expect(v.bars.some((b) => b.hot)).toBe(false)
  })

  it('never sends a teacher anyone\'s id', () => {
    const { s, now } = demoWithTap()
    const v = teacherView(s, 'DB4K', now)!
    const json = JSON.stringify(v)
    expect(json).not.toContain(ME)
    expect(json).not.toMatch(/"s\d\d"/)
  })

  it('shows "a few" instead of 1 or 2, in the count and in the timeline', () => {
    const s = run([[{ type: 'join', code: 'LAB7', anonId: ME }, T0]])
    const v = teacherView(s, 'LAB7', T0)!
    expect(v.size).toBe(12)
    expect(v.bars.some((b) => b.count === 1 || b.count === 2)).toBe(false)
    expect(v.bars.some((b) => b.count === 'few')).toBe(true)
    const code = 'ZERO'
    const quiet = run([
      [{ type: 'create', code, lecture: DB.lecture, simulate: false, students: 12 }, T0],
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'one' }, T0],
    ])
    expect(teacherView(quiet, code, T0)).toMatchObject({ lostLabel: 'A few', bars: [{ count: 'few' }] })
  })
})

describe('the teacher payload', () => {
  it('never carries a count of 2, at any minute of any class', () => {
    for (const sc of Object.values(SCENARIOS)) {
      for (let m = 0; m < sc.lecture.length; m++) {
        const room = freshRoom(sc)
        const s: EngineState = { ...initialEngine(), rooms: { [sc.code]: { ...room, clock: { ...room.clock, startMinute: m, holdAt: null } } } }
        const v = teacherView(s, sc.code, T0)!
        expect(v.lost).not.toBe(2)
        for (const n of Object.values(v.reasons ?? {})) expect(n).not.toBe(2)
      }
    }
  })
})

describe('the three use cases', () => {
  it.each([
    ['DB4K', 'Partial dependency', 32, 8],
    ['LAB7', "Banker's algorithm", 12, 4],
    ['ECO1', 'Cross-price elasticity', 180, 9],
  ] as const)('%s waits one tap below its first alert', (code, topic, size, threshold) => {
    const sc = SCENARIOS[code]
    const now = T0 + 100 * sc.msPerMinute
    const s = run([[{ type: 'join', code, anonId: ME }, T0]])
    const before = teacherView(s, code, now)!
    expect(teacherView(s, code, T0)).toEqual(before)
    expect(before).toMatchObject({ size, minute: sc.holdAt, holding: true, threshold, lost: threshold - 1, alert: false })
    expect(before.bars.some((bar) => bar.hot)).toBe(false)
    const tap = reduce(s, { type: 'tap', code, anonId: ME, id: 't-1' }, now)
    expect(tap.ok).toBe(true)
    expect(teacherView(tap.state, code, now)).toMatchObject({
      topic: { name: topic }, size, threshold, lost: threshold, alert: true, holding: false,
    })
  })

  it('big hall: the detector finds cross-price elasticity, where a fixed 20% rule would stay silent', () => {
    const sc = SCENARIOS.ECO1
    const moments = topicMoments(sc.lecture, sc.seedTaps, sc.sim.length + 1)
    const cross = moments.find((m) => m.topic.name === 'Cross-price elasticity')!
    expect(cross.alerted).toBe(true)
    expect(alertMinutes(sc.seedTaps, cross.topic.end - 1, 180).slice(sc.holdAt! + 1).some(Boolean)).toBe(true)
    expect(cross.peak).toBeLessThan(Math.ceil(0.2 * 180))
    const quiet = moments.filter((m) => !['Cross-price elasticity', 'Tax incidence', 'The elasticity formula'].includes(m.topic.name))
    expect(quiet.every((m) => !m.alerted)).toBe(true)
  })
})

describe('after class', () => {
  function ended() {
    const { s, now } = demoWithTap()
    return { s: reduce(s, { type: 'clock', code: 'DB4K', action: 'end' }, now).state, now }
  }

  it('ranks the moments to revisit, worst first', () => {
    const { s, now } = ended()
    const v = teacherView(s, 'DB4K', now)!
    expect(v.revisit.map((m) => [m.topic.name, m.peakLabel, clockLabel(v.lecture, m.at)])).toEqual([
      ['Partial dependency', '8', '10:23'],
      ['BCNF', '6', '10:45'],
      ['Transitive dependency', '4', '10:34'],
    ])
    expect(v.revisit.map((m) => m.explanations.length)).toEqual([3, 2, 1])
  })

  it('adds a moment the teacher marked, even a small one', () => {
    const { s, now } = ended()
    const marked = reduce(s, { type: 'mark', code: 'DB4K', topic: '1NF' }, now).state
    expect(teacherView(marked, 'DB4K', now)!.revisit.map((m) => m.topic.name).at(-1)).toBe('1NF')
  })

  it('asks a student to explain only a moment they were not lost in', () => {
    const { s, now } = ended()
    expect(studentView(s, 'DB4K', ME, now)!.prompt?.topic.name).toBe('BCNF')
    const wrong = reduce(s, { type: 'explain', code: 'DB4K', anonId: ME, id: 'x-me', topic: 'Partial dependency', text: 'Something' }, now)
    expect(wrong.ok).toBe(false)
    const right = reduce(s, { type: 'explain', code: 'DB4K', anonId: ME, id: 'x-me', topic: 'BCNF', text: '  Every   decider is a key. ' }, now)
    expect(right.ok).toBe(true)
    const v = teacherView(right.state, 'DB4K', now)!
    expect(v.revisit.find((m) => m.topic.name === 'BCNF')!.explanations.some((e) => e.text === 'Every decider is a key.')).toBe(true)
  })

  it('keeps explanations closed until class is over', () => {
    const { s, now } = demoWithTap()
    const r = reduce(s, { type: 'explain', code: 'DB4K', anonId: 'v-other', id: 'x-1', topic: 'BCNF', text: 'Too early' }, now)
    expect(r.ok).toBe(false)
    expect(studentView(s, 'DB4K', ME, now)!.moments[0].explanations).toEqual([])
  })

  it('hides an explanation the teacher hid, and shows the teacher tick', () => {
    let { s, now } = ended()
    s = reduce(s, { type: 'hide', code: 'DB4K', id: 'db-x1' }, now).state
    s = reduce(s, { type: 'check', code: 'DB4K', id: 'db-x2' }, now).state
    const mine = studentView(s, 'DB4K', ME, now)!.moments[0]
    expect(mine.explanations.map((e) => e.id)).toEqual(['db-x2', 'db-x3'])
    expect(mine.explanations[0].checked).toBe(true)
  })

  it('puts checked explanations first in both views and ranks each group by helpful votes', () => {
    const { s, now } = ended()
    const checked = run([
      [{ type: 'check', code: 'DB4K', id: 'db-x3' }, now],
      [{ type: 'check', code: 'DB4K', id: 'db-x2' }, now],
    ], s)
    const student = studentView(checked, 'DB4K', ME, now)!.moments[0]
    const teacher = teacherView(checked, 'DB4K', now)!.revisit[0]
    for (const row of [student, teacher]) {
      expect(row.explanations.map((e) => [e.id, e.checked])).toEqual([['db-x2', true], ['db-x3', true], ['db-x1', false]])
    }
  })

  it('counts "this helped" once per student and never for your own', () => {
    let { s, now } = ended()
    s = reduce(s, { type: 'helped', code: 'DB4K', anonId: ME, id: 'db-x1' }, now).state
    expect(studentView(s, 'DB4K', ME, now)!.moments[0].explanations[0]).toMatchObject({ helped: 6, helpedByMe: true })
    s = reduce(s, { type: 'helped', code: 'DB4K', anonId: ME, id: 'db-x1' }, now).state
    expect(studentView(s, 'DB4K', ME, now)!.moments[0].explanations[0].helped).toBe(5)
  })

  it('sends the recap to students once the teacher shares it', () => {
    let { s, now } = ended()
    expect(studentView(s, 'DB4K', ME, now)!.recap).toBeNull()
    s = reduce(s, { type: 'recap', code: 'DB4K' }, now).state
    expect(studentView(s, 'DB4K', ME, now)!.recap).toEqual(['Partial dependency', 'BCNF', 'Transitive dependency'])
  })
})

describe('in class, the teacher can respond', () => {
  const code = 'DB4K'
  const ack = { type: 'ack', code } as const
  const reply = { type: 'better', code, anonId: ME, answer: 'yes' } as const

  it('masks the number asked as well as the replies for a small poll', () => {
    const code = 'POLL'
    const state = run([
      [{ type: 'create', code, lecture: DB.lecture, simulate: false, students: 30 }, T0],
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'clock', code, action: 'play' }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'one' }, T0],
      [{ ...ack, code }, T0],
      [{ ...reply, code }, T0 + 60_000],
    ])
    expect(teacherView(state, code, T0 + 60_000)?.recovery).toEqual({
      askedLabel: 'A few', betterLabel: 'A few', stillLabel: '0',
    })
  })

  it('waits one lecture minute, asks only prior tappers and accepts one reply per ack', () => {
    const { s, now } = demoWithTap()
    expect(teacherView(s, code, now)?.recovery).toBeNull()
    expect(reduce(s, reply, now).ok).toBe(false)
    const other = 'v-other'
    const asked = run([[{ type: 'join', code, anonId: other }, now], [ack, now]], s)
    expect(studentView(asked, code, ME, now + MS - 1)).toMatchObject({ acked: true, askBetter: false })
    expect(reduce(asked, reply, now + MS - 1).ok).toBe(false)
    expect(studentView(asked, code, ME, now + MS)?.askBetter).toBe(true)
    expect(studentView(asked, code, other, now + MS)?.askBetter).toBe(false)
    const late = reduce(asked, { type: 'tap', code, anonId: other, id: 'late' }, now).state
    expect(reduce(late, { ...reply, anonId: other }, now + MS).ok).toBe(false)
    const sameMinute = reduce(late, ack, now).state
    expect(studentView(sameMinute, code, other, now + MS)?.askBetter).toBe(true)
    const answered = reduce(late, reply, now + MS)
    expect(answered.ok).toBe(true)
    expect(studentView(answered.state, code, ME, now + MS)?.askBetter).toBe(false)
    expect(reduce(answered.state, { ...reply, answer: 'no' }, now + MS).ok).toBe(false)
    const again = reduce(answered.state, ack, now + MS).state
    expect(reduce(again, { ...reply, answer: 'no' }, now + 2 * MS).ok).toBe(true)
  })

  it('keeps a paused clock paused and honours old polls without a minute', () => {
    const { s, now } = demoWithTap()
    const paused = run([[{ type: 'clock', action: 'pause', code }, now], [ack, now]], s)
    expect(studentView(paused, code, ME, now + 10 * MS)).toMatchObject({ running: false, askBetter: false })
    delete paused.rooms[code].recovery!.minute
    expect(studentView(paused, code, ME, now)?.askBetter).toBe(true)
    expect(reduce(paused, reply, now).ok).toBe(true)
  })

  it('includes taps up to five minutes before the latest ack', () => {
    const { s, now } = demoWithTap()
    const running = reduce(s, ack, now).state
    const first = reduce(running, ack, now + 5 * MS).state
    expect(studentView(first, code, ME, now + 6 * MS)?.askBetter).toBe(true)
    const next = reduce(first, ack, now + 6 * MS).state
    expect(studentView(next, code, ME, now + 7 * MS)?.askBetter).toBe(false)
    expect(reduce(next, reply, now + 7 * MS).ok).toBe(false)
  })

  it('combines real and seeded replies on the lecture clock without sending student ids', () => {
    const { s, now } = demoWithTap()
    const asked = reduce(s, ack, now).state
    expect(teacherView(asked, code, now)?.recovery).toEqual({ askedLabel: '11', betterLabel: '0', stillLabel: '0' })
    expect(teacherView(asked, code, now + MS)?.recovery?.betterLabel).toBe('A few')
    const answered = reduce(asked, reply, now + MS).state
    const view = (minutes: number) => teacherView(answered, code, now + minutes * MS)!
    expect(view(1).recovery).toEqual({ askedLabel: '11', betterLabel: '3', stillLabel: '5' })
    expect(view(2).recovery).toEqual({ askedLabel: '11', betterLabel: '6', stillLabel: '5' })
    expect(view(5).recovery).toEqual(view(2).recovery)
    expect(JSON.stringify(view(2))).not.toMatch(/"anonId"|"v-me1"|"s\d\d"/)
    const paused = reduce(answered, { type: 'clock', code, action: 'pause' }, now + MS).state
    expect(teacherView(paused, code, now + 5 * MS)?.recovery).toEqual(view(1).recovery)
  })

  it('tells the students who tapped that the teacher is going over it again', () => {
    const { s, now } = demoWithTap()
    expect(studentView(s, 'DB4K', ME, now)!.acked).toBe(false)
    const acked = reduce(s, { type: 'ack', code: 'DB4K' }, now).state
    expect(studentView(acked, 'DB4K', ME, now)!.acked).toBe(true)
  })

  it('moves to the next topic early and re-labels the minutes after it', () => {
    const { s, now } = demoWithTap()
    const moved = reduce(s, { type: 'nextTopic', code: 'DB4K' }, now + MS).state
    const v = teacherView(moved, 'DB4K', now + MS)!
    expect(v.topic.name).toBe('Transitive dependency')
  })
})

describe('revision questions', () => {
  const code = 'DB4K'
  const topic = 'Partial dependency'
  const answer = { type: 'answer', code, anonId: ME, topic, choice: 1 } as const

  it('keeps private questions out of lecture templates sent to create a room', () => {
    for (const sc of Object.values(SCENARIOS)) {
      expect(JSON.stringify(sc.lecture)).not.toContain('"check"')
    }
  })

  it('provides three options and feedback for each option on all six topics', () => {
    const questions = Object.values(SCENARIOS).flatMap((sc) => sc.lecture.topics)
      .flatMap((t) => questionsFor(t.check).map((check) => ({ name: t.name, check })))
    expect(questions.map(({ name, check }) => [name, check.options[check.answer]])).toEqual([
      [topic, 'product_name'],
      [topic, 'course_title'],
      ['Transitive dependency', 'Depot address'],
      ['BCNF', 'Room determines capacity'],
      ["Banker's algorithm", 'Grant both to A'],
      ['Cross-price elasticity', '−0.5'],
      ['Tax incidence', 'Buyers'],
    ])
    for (const { check } of questions) {
      expect(check.options).toHaveLength(3)
      expect(check.why).toHaveLength(3)
      expect(check.why!.every((line) => line.trim())).toBe(true)
    }
  })

  it('withholds answers and explanations throughout the payload until that student attempts the question', () => {
    const { s, now } = demoWithTap()
    const other = 'v-other'
    const ended = run([
      [{ type: 'join', code, anonId: other }, now],
      [{ type: 'tap', code, anonId: other, id: 'other' }, now],
      [{ type: 'clock', code, action: 'end' }, now],
    ], s)
    const before = studentView(ended, code, ME, now)!
    expect(before.moments[0].check?.question).toBe('An order_items table has the key (order_id, product_id). It also stores product_name and quantity. Which column depends on only part of the key?')
    expect(before.moments[0]).toMatchObject({ attempts: 0, lastCorrect: null, check: { options: expect.any(Array) } })
    expect(JSON.stringify(before)).not.toMatch(/"answer"|"why"/)
    for (const choice of [-1, 0.5, 3]) expect(reduce(ended, { ...answer, choice }, now).ok).toBe(false)
    expect(reduce(ended, { ...answer, topic: '1NF' }, now).ok).toBe(false)
    const wrong = reduce(ended, { ...answer, choice: 0 }, now)
    expect(wrong).toMatchObject({ ok: true, correct: false })
    expect(studentView(wrong.state, code, ME, now)?.moments[0]).toMatchObject({
      attempts: 1, lastCorrect: false, check: { answer: 1, why: expect.any(Array) },
    })
    expect(teacherView(wrong.state, code, now)?.revisit[0]).toMatchObject({ answeredLabel: 'A few', correctLabel: '0' })
    const right = reduce(wrong.state, answer, now)
    expect(right).toMatchObject({ ok: true, correct: true })
    expect(studentView(right.state, code, ME, now)?.moments[0]).toMatchObject({
      attempts: 2, lastCorrect: true, checks: 0, clear: false,
    })
    expect(JSON.stringify(studentView(right.state, code, other, now))).not.toMatch(/"answer"|"why"/)
    const teacher = teacherView(right.state, code, now)!
    expect(teacher.revisit[0]).toMatchObject({ answeredLabel: 'A few', firstCorrectLabel: '0', correctLabel: 'A few' })
    const firstTry = reduce(ended, answer, now).state
    expect(teacherView(firstTry, code, now)?.revisit[0]).toMatchObject({ answeredLabel: 'A few', firstCorrectLabel: 'A few' })
    expect(JSON.stringify(teacher)).not.toMatch(/"anonId"|"v-me1"|"v-other"/)
  })

  it('adds demo classmates on check days and counts first tries separately from retries', () => {
    const { s, now } = demoWithTap()
    const jump = (day: number) => reduce(s, { type: 'day', code, day }, now).state
    const summary = (state: EngineState) => teacherView(state, code, now)!.revisit[0]
    expect(summary(jump(2)).answeredLabel).toBe('0')
    expect(summary(jump(3)).answeredLabel).toBe('10')
    const later = jump(21)
    expect(summary(later)).toMatchObject({ answeredLabel: '13', firstCorrectLabel: '9', correctLabel: '10' })
    const right = reduce(later, answer, now).state
    expect(summary(right)).toMatchObject({ answeredLabel: '14', firstCorrectLabel: '10', correctLabel: '11' })
    const retry = run([[{ ...answer, choice: 0 }, now], [answer, now]], later)
    expect(retry.rooms[code].attempts?.map((a) => a.attempt)).toEqual([1, 2])
    expect(summary(retry)).toMatchObject({ answeredLabel: '14', firstCorrectLabel: '9', correctLabel: '11' })
    for (const a of retry.rooms[code].attempts!) delete a.attempt
    expect(summary(retry)).toMatchObject({ answeredLabel: '14', firstCorrectLabel: '9', correctLabel: '11' })
  })

  it('moves to a fresh question on day 21 and counts first tries per question', () => {
    const { s, now } = demoWithTap()
    const day3 = reduce(s, { type: 'day', code, day: 3 }, now).state
    const moment = (state: EngineState) => studentView(state, code, ME, now)!.moments[0]
    expect(moment(day3).check?.question).toContain('order_items')
    const reviewed = run([
      [{ ...answer, choice: 0 }, now], [answer, now],
      [{ type: 'review', code, anonId: ME, topic, answer: 'yes' }, now],
    ], day3)
    expect(moment(reviewed)).toMatchObject({ nextDue: 21, attempts: 2, lastCorrect: true })
    const later = reduce(reviewed, { type: 'day', code, day: 21 }, now).state
    expect(moment(later)).toMatchObject({ due: true, attempts: 0, lastCorrect: null })
    expect(moment(later).check?.question).toContain('course_enrolments')
    expect(JSON.stringify(studentView(later, code, ME, now))).not.toMatch(/"answer"|"why"/)
    const right = reduce(later, { ...answer, choice: 0 }, now)
    expect(right.correct).toBe(true)
    expect(moment(right.state).check?.why).toHaveLength(3)
    expect(right.state.rooms[code].attempts?.map((a) => a.attempt)).toEqual([1, 2, 1])
    expect(teacherView(right.state, code, now)!.revisit[0].questionResults).toMatchObject([
      { answeredLabel: '14', firstCorrectLabel: '9' },
      { answeredLabel: 'A few', firstCorrectLabel: 'A few' },
    ])
    // An older room only dates the self-rating, not the attempts.
    for (const a of reviewed.rooms[code].attempts!) {
      delete a.day
      delete a.questionIndex
    }
    expect(moment(reduce(reviewed, { type: 'day', code, day: 21 }, now).state)).toEqual(moment(later))
  })

  it('counts distinct students by their latest answer and keeps the self-rating separate', () => {
    const { s, now } = demoWithTap()
    let state = s
    for (const anonId of ['v-two', 'v-three']) {
      state = run([
        [{ type: 'join', code, anonId }, now],
        [{ type: 'tap', code, anonId, id: anonId }, now],
        [{ ...answer, anonId }, now],
      ], state)
    }
    state = run([[answer, now], [answer, now], [{ type: 'review', code, anonId: ME, topic, answer: 'fuzzy' }, now]], state)
    expect(teacherView(state, code, now)?.revisit[0]).toMatchObject({ answeredLabel: '3', correctLabel: '3', fuzzyLabel: 'A few' })
    state = reduce(state, { ...answer, choice: 0 }, now).state
    expect(teacherView(state, code, now)?.revisit[0]).toMatchObject({ answeredLabel: '3', firstCorrectLabel: '3', correctLabel: 'A few' })
  })
})

describe('coming back before the exam', () => {
  it('keeps a private reason and a due recall moment even without an alert, check or classmates’ explanations', () => {
    const code = QUIET_CODE
    const saved = run([
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'tap' }, T0],
      [{ type: 'reason', code, anonId: ME, id: 'tap', reason: 'example' }, T0],
    ])
    expect(teacherView(saved, code, T0)).toMatchObject({ size: 30, alert: false, reasons: null, lostLabel: 'A few' })
    const later = reduce(saved, { type: 'day', code, day: 21 }, T0).state
    expect(teacherView(later, code, T0)?.revisit).toEqual([])
    const [moment] = studentView(later, code, ME, T0)!.moments
    expect(moment).toMatchObject({ due: true, check: null, reason: 'example', explanations: [] })
    expect(moment.topic.slide).toContain('middle')
    const rated = reduce(later, { type: 'review', code, anonId: ME, topic: moment.topic.name, answer: 'fuzzy' }, T0)
    expect(studentView(rated.state, code, ME, T0)?.moments[0]).toMatchObject({ due: false, nextDue: 23 })
    expect(rated.state.rooms[code].attempts).toBeUndefined()
  })

  const r = (day: number, answer: Review['answer']): Review => ({ anonId: ME, topic: 'BCNF', day, answer })
  const lecture = DB.lecture

  it('keeps a fresh demo on day zero even on 15 January 2027', () => {
    const code = 'DB4K'
    const now = Date.parse('2027-01-15')
    expect(teacherView(initialEngine(), code, now)?.day).toBe(0)
    const ended = run([
      [{ type: 'join', code, anonId: ME }, now],
      [{ type: 'tap', code, anonId: ME, id: 'one' }, now],
      [{ type: 'clock', code, action: 'end' }, now],
    ])
    expect(studentView(ended, code, ME, now)).toMatchObject({ day: 0, moments: [{ due: false, nextDue: 3 }] })
  })

  it('uses calendar days for a teacher-created lecture while keeping a later jump', () => {
    const code = 'REAL'
    const day = (d: number) => Date.parse(lecture.date) + 86_400_000 * d
    const ended = run([
      [{ type: 'create', code, lecture, simulate: false, students: 32 }, day(0)],
      [{ type: 'join', code, anonId: ME }, day(0)],
      [{ type: 'tap', code, anonId: ME, id: 'one' }, day(0)],
      [{ type: 'clock', code, action: 'end' }, day(0)],
    ])
    expect(studentView(ended, code, ME, day(2))?.moments[0].due).toBe(false)
    expect(studentView(ended, code, ME, day(3))?.moments[0].due).toBe(true)
    const reviewed = reduce(ended, { type: 'review', code, anonId: ME, topic: 'Why normalise', answer: 'fuzzy' }, day(3)).state
    expect(studentView(reviewed, code, ME, day(4))?.moments[0]).toMatchObject({ due: false, nextDue: 5 })
    expect(studentView(reviewed, code, ME, day(5))?.moments[0].due).toBe(true)
    const jumped = reduce(reviewed, { type: 'day', code, day: 21 }, day(5)).state
    expect(teacherView(jumped, code, day(5))?.day).toBe(21)
    expect(studentView(jumped, code, ME, day(22))?.day).toBe(22)
  })

  it('returns 3 days after, 3 weeks after and 2 days before the exam', () => {
    expect(nextDue(lecture, [])).toBe(3)
    expect(nextDue(lecture, [r(3, 'yes')])).toBe(21)
    expect(nextDue(lecture, [r(3, 'yes'), r(21, 'yes')])).toBe(23)
    expect(nextDue(lecture, [r(3, 'yes'), r(21, 'yes'), r(23, 'yes')])).toBeNull()
  })

  it('brings a fuzzy moment back two days later, never on or after the exam', () => {
    expect(nextDue(lecture, [r(21, 'fuzzy')])).toBe(23)
    expect(nextDue(lecture, [r(23, 'fuzzy')])).toBe(24)
    expect(nextDue(lecture, [r(24, 'fuzzy')])).toBeNull()
    expect(isClear([r(21, 'fuzzy'), r(23, 'yes')])).toBe(true)
  })

  it('shows a student their moments as due after jumping three weeks', () => {
    let { s, now } = demoWithTap()
    s = reduce(s, { type: 'day', code: 'DB4K', day: 21 }, now).state
    const v = studentView(s, 'DB4K', ME, now)!
    expect(v.over).toBe(true)
    expect(v.moments.map((m) => [m.topic.name, m.due])).toEqual([['Partial dependency', true]])
    s = reduce(s, { type: 'review', code: 'DB4K', anonId: ME, topic: 'Partial dependency', answer: 'fuzzy' }, now).state
    expect(teacherView(s, 'DB4K', now)!.revisit[0].fuzzyLabel).toBe('A few')
  })
})

describe('the simulated classes are consistent', () => {
  for (const sc of Object.values(SCENARIOS)) {
    it(`${sc.code}: only classmates with a saved tap in the topic answer its check`, () => {
      const moments = topicMoments(sc.lecture, sc.seedTaps, sc.sim.length + 1)
      for (const attempt of sc.seedAttempts ?? []) {
        expect(moments.find((m) => m.topic.name === attempt.topic)?.lost.has(attempt.anonId)).toBe(true)
      }
    })

    it(`${sc.code}: helpers were lost there, explainers were not`, () => {
      const lost = new Map(topicMoments(sc.lecture, sc.seedTaps, sc.sim.length + 1).map((m) => [m.topic.name, m.lost]))
      for (const e of sc.seedExplanations) {
        expect(lost.get(e.topic)?.has(e.anonId)).toBe(false)
        for (const id of e.helped) expect(lost.get(e.topic)?.has(id)).toBe(true)
      }
    })
  }

  it('every seed tap is inside its lecture', () => {
    for (const sc of Object.values(SCENARIOS)) for (const t of sc.seedTaps) expect(t.minute).toBeLessThan(sc.lecture.length)
  })

  it('the 2-minute count matches the tap list', () => {
    expect(lostIn(DB.seedTaps, 23).size).toBe(7)
  })
})

it('keeps the anonymous id and saved moments when a tab closes', async () => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
  vi.stubGlobal('sessionStorage', { getItem: () => ME })
  vi.stubGlobal('window', { addEventListener: vi.fn(), location: { search: '' } })
  vi.stubGlobal('BroadcastChannel', undefined)
  try {
    const { myId } = await import('./store')
    expect(myId()).toBe(ME)
    expect(storage.get('huh:me')).toBe(ME)
    vi.stubGlobal('sessionStorage', { getItem: () => null })
    const { s, now } = demoWithTap()
    expect(studentView(s, 'DB4K', myId(), now)?.moments[0].topic.name).toBe('Partial dependency')
  } finally {
    vi.unstubAllGlobals()
  }
})

describe('creating a lecture', () => {
  const code = 'QUIZ'
  const check = { question: 'Which is even?', options: ['4', '5', '7'], answer: 0, why: ['4 divides by two.', '', ''] }
  const create = (question: typeof check): Command => ({
    type: 'create', code, simulate: false, students: 10,
    lecture: { ...DB.lecture, code, topics: [{ name: 'Numbers', start: 0, end: 50, slide: '', check: question }] },
  })

  it('keeps a teacher’s question private and reveals feedback only after an attempt', () => {
    const created = reduce(initialEngine(), create(check), T0)
    expect(created.ok).toBe(true)
    const state = run([
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'tap' }, T0],
      [{ type: 'day', code, day: 3 }, T0],
    ], JSON.parse(JSON.stringify(created.state)))
    const view = studentView(state, code, ME, T0)!
    expect(view.moments[0].due).toBe(true)
    expect(view.moments[0].check).toEqual({ question: check.question, options: check.options })
    expect(JSON.stringify(view)).not.toMatch(/"answer"|"why"/)
    expect(JSON.stringify(teacherView(state, code, T0))).not.toContain(check.question)
    const result = reduce(state, { type: 'answer', code, anonId: ME, topic: 'Numbers', choice: 0 }, T0)
    expect(result.correct).toBe(true)
    expect(studentView(result.state, code, ME, T0)?.moments[0].check).toEqual(check)
  })

  it('accepts one to three questions and validates every key idea and question', () => {
    const topic = { name: 'Numbers', start: 0, end: 50, slide: 'x'.repeat(160), check: [check, check, check] }
    const submit = (fields: Partial<typeof topic>) => reduce(initialEngine(), {
      type: 'create', code, simulate: false, students: 10,
      lecture: { ...DB.lecture, code, topics: [{ ...topic, ...fields }] },
    }, T0)
    expect(submit({}).ok).toBe(true)
    expect(submit({ check: [check] }).ok).toBe(true)
    for (const slide of ['a\nb', '<b>idea</b>', 'x'.repeat(161)]) expect(submit({ slide }).ok).toBe(false)
    for (const list of [[], [...topic.check, check], [check, { ...check, answer: -1 }]]) {
      expect(submit({ check: list }).ok).toBe(false)
    }
  })

  it('rejects malformed questions without creating a room', () => {
    const state = initialEngine()
    for (const fields of [
      { question: '  ' }, { question: 'x'.repeat(241) }, { question: '<i>Even?</i>' },
      { options: ['4'] }, { options: ['4', '5', '7', '9', '1'] }, { options: ['4', '4 ', '7'] },
      { options: ['4', ' ', '7'] }, { options: ['4', '5', 'x'.repeat(101)] },
      { answer: -1 }, { answer: 0.5 }, { answer: 3 },
      { why: ['One line'] }, { why: ['', 'two\nlines', ''] }, { why: ['x'.repeat(161), '', ''] },
    ]) {
      const result = reduce(state, create({ ...check, ...fields }), T0)
      expect(result.ok).toBe(false)
      expect(result.state).toBe(state)
    }
  })

  it('makes a joinable room from a teacher\'s topic list', () => {
    const lecture = {
      ...DB.lecture,
      code: 'MY12',
      title: 'Joins',
      topics: [
        { name: 'Inner join', start: 0, end: 20, slide: '' },
        { name: 'Outer join', start: 20, end: 40, slide: '' },
      ],
      length: 40,
    }
    let s = reduce(initialEngine(), { type: 'create', code: 'my12', lecture, simulate: true, students: 40 }, T0).state
    expect(reduce(s, { type: 'create', code: 'MY12', lecture, simulate: false, students: 4 }, T0).ok).toBe(false)
    s = reduce(s, { type: 'join', code: 'MY12', anonId: ME }, T0).state
    const v = teacherView(s, 'MY12', T0)!
    expect(v.size).toBe(40)
    expect(v.lecture.title).toBe('Joins')
  })
})
