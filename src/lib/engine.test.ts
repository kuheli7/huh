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
import { alertMinutes, clockLabel, isClear, lostIn, nextDue, topicMoments, type Review } from './lecture'
import { SCENARIOS } from './scenarios'

const ME = 'v-me1'
const T0 = 1_000_000
const DB = SCENARIOS.DB4K
const MS = DB.msPerMinute

function run(cmds: [Command, number][], s: EngineState = initialEngine()): EngineState {
  for (const [c, t] of cmds) s = reduce(s, c, t).state
  return s
}

/** The DBMS demo: the visitor joins at 10:19 and taps once the clock waits at 10:23. */
function demoWithTap(): { s: EngineState; now: number } {
  const now = T0 + 10 * MS // the clock has reached the hold at 10:23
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

  it('releases the hold even if the visitor taps a minute early', () => {
    const now = T0 + 3.5 * MS
    const s = run([
      [{ type: 'join', code: 'DB4K', anonId: ME }, T0],
      [{ type: 'tap', code: 'DB4K', anonId: ME, id: 'early' }, now],
    ])
    expect(studentView(s, 'DB4K', ME, now + MS - 1)?.minute).toBe(22)
    expect(studentView(s, 'DB4K', ME, now + MS)).toMatchObject({ minute: 23, coolingDown: true, holding: false })
    expect(studentView(s, 'DB4K', ME, now + 2 * MS)).toMatchObject({ minute: 24, coolingDown: false, running: true })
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
    expect(v.minute).toBe(19)
    expect(v.alert).toBe(false)
    expect(v.bars.slice(0, 20).some((b) => b.hot)).toBe(false)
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
    const early = teacherView(s, 'LAB7', T0 + 0)!
    expect(['A few', '0']).toContain(early.lostLabel)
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

  it('asks only prior tappers and accepts one reply per ack, even with two acks in the same minute', () => {
    const { s, now } = demoWithTap()
    expect(teacherView(s, code, now)?.recovery).toBeNull()
    expect(reduce(s, reply, now).ok).toBe(false)
    const other = 'v-other'
    const asked = run([[{ type: 'join', code, anonId: other }, now], [ack, now]], s)
    expect(studentView(asked, code, ME, now)?.askBetter).toBe(true)
    expect(studentView(asked, code, other, now)?.askBetter).toBe(false)
    expect(reduce(asked, { ...reply, anonId: other }, now).ok).toBe(false)
    const late = reduce(asked, { type: 'tap', code, anonId: other, id: 'late' }, now).state
    expect(reduce(late, { ...reply, anonId: other }, now).ok).toBe(false)
    const answered = reduce(late, reply, now)
    expect(answered.ok).toBe(true)
    expect(studentView(answered.state, code, ME, now)?.askBetter).toBe(false)
    expect(reduce(answered.state, { ...reply, answer: 'no' }, now).ok).toBe(false)
    const again = reduce(answered.state, ack, now).state
    expect(studentView(again, code, other, now)?.askBetter).toBe(true)
    expect(reduce(again, { ...reply, answer: 'no' }, now).ok).toBe(true)
  })

  it('includes taps up to five minutes before the latest ack', () => {
    const { s, now } = demoWithTap()
    const first = reduce(s, ack, now + 5 * MS).state
    expect(studentView(first, code, ME, now + 5 * MS)?.askBetter).toBe(true)
    const next = reduce(first, ack, now + 6 * MS).state
    expect(studentView(next, code, ME, now + 6 * MS)?.askBetter).toBe(false)
    expect(reduce(next, reply, now + 6 * MS).ok).toBe(false)
  })

  it('combines real and seeded replies on the lecture clock without sending student ids', () => {
    const { s, now } = demoWithTap()
    const asked = reduce(s, ack, now).state
    expect(teacherView(asked, code, now)?.recovery).toEqual({ askedLabel: '11', betterLabel: '0', stillLabel: '0' })
    const answered = reduce(asked, reply, now).state
    const view = (minutes: number) => teacherView(answered, code, now + minutes * MS)!
    expect(view(0).recovery).toEqual({ askedLabel: '11', betterLabel: 'A few', stillLabel: '0' })
    expect(view(1).recovery).toEqual({ askedLabel: '11', betterLabel: '3', stillLabel: '5' })
    expect(view(2).recovery).toEqual({ askedLabel: '11', betterLabel: '6', stillLabel: '5' })
    expect(view(5).recovery).toEqual(view(2).recovery)
    expect(JSON.stringify(view(2))).not.toMatch(/"anonId"|"v-me1"|"s\d\d"/)
    const paused = reduce(answered, { type: 'clock', code, action: 'pause' }, now).state
    expect(teacherView(paused, code, now + 5 * MS)?.recovery).toEqual(view(0).recovery)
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
    const topics = Object.values(SCENARIOS).flatMap((sc) => sc.lecture.topics).filter((t) => t.check)
    expect(topics.map((t) => [t.name, t.check!.options[t.check!.answer]])).toEqual([
      [topic, 'Only student_id'],
      ['Transitive dependency', 'Through the department'],
      ['BCNF', 'X is a superkey'],
      ["Banker's algorithm", 'Make the process wait'],
      ['Cross-price elasticity', 'Positive'],
      ['Tax incidence', 'Buyers'],
    ])
    for (const { check } of topics) {
      expect(check!.options).toHaveLength(3)
      expect(check!.why).toHaveLength(3)
      expect(check!.why.every((line) => line.trim())).toBe(true)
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
    expect(teacher.revisit[0]).toMatchObject({ answeredLabel: 'A few', correctLabel: 'A few' })
    expect(JSON.stringify(teacher)).not.toMatch(/"anonId"|"v-me1"|"v-other"/)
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
    expect(teacherView(state, code, now)?.revisit[0]).toMatchObject({ answeredLabel: '3', correctLabel: 'A few' })
  })
})

describe('coming back before the exam', () => {
  const r = (day: number, answer: Review['answer']): Review => ({ anonId: ME, topic: 'BCNF', day, answer })
  const lecture = DB.lecture

  it('uses calendar days for due dates and review history while keeping a later demo jump', () => {
    const { s, now } = demoWithTap()
    const code = 'DB4K'
    const ended = reduce(s, { type: 'clock', code, action: 'end' }, now).state
    const day = (d: number) => Date.parse(lecture.date) + 86_400_000 * d
    expect(studentView(ended, code, ME, day(2))?.moments[0].due).toBe(false)
    expect(studentView(ended, code, ME, day(3))?.moments[0].due).toBe(true)
    const reviewed = reduce(ended, { type: 'review', code, anonId: ME, topic: 'Partial dependency', answer: 'fuzzy' }, day(3)).state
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
