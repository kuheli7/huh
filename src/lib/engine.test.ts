import { describe, expect, it } from 'vitest'
import {
  freshRoom,
  initialEngine,
  reduce,
  studentView,
  teacherView,
  type Command,
  type EngineState,
} from './engine'
import { clockLabel, isClear, lostIn, nextDue, topicMoments, type Review } from './lecture'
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
    expect(v.lost).toBe(8)
  })

  it('shows 9 of 32 once the visitor taps, with the alert on', () => {
    const { s, now } = demoWithTap()
    const v = teacherView(s, 'DB4K', now)!
    expect([v.lost, v.size, v.alert]).toEqual([9, 32, true])
    expect(v.reasons).toEqual({ example: 4, fast: 3, word: 1, track: 0, none: 1 })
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
    expect(teacherView(after, 'DB4K', now)!.lost).toBe(8)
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
  it('small lab: the alert fires at 5 of 12 during the banker\'s algorithm', () => {
    let s = run([[{ type: 'join', code: 'LAB7', anonId: ME }, T0]])
    const now = T0 + 10 * SCENARIOS.LAB7.msPerMinute
    s = reduce(s, { type: 'tap', code: 'LAB7', anonId: ME, id: 't-1' }, now).state
    const v = teacherView(s, 'LAB7', now)!
    expect(v.topic.name).toBe("Banker's algorithm")
    expect([v.lost, v.alert]).toEqual([5, true])
  })

  it('big hall: the detector finds cross-price elasticity, where a fixed 20% rule would stay silent', () => {
    const sc = SCENARIOS.ECO1
    const moments = topicMoments(sc.lecture, sc.seedTaps, sc.sim.length + 1)
    const cross = moments.find((m) => m.topic.name === 'Cross-price elasticity')!
    expect(cross.alerted).toBe(true)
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
      ['Partial dependency', '9', '10:23'],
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

describe('coming back before the exam', () => {
  const r = (day: number, answer: Review['answer']): Review => ({ anonId: ME, topic: 'BCNF', day, answer })
  const lecture = DB.lecture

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
    expect(lostIn(DB.seedTaps, 23).size).toBe(8)
  })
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
