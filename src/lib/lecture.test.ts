import { describe, expect, it } from 'vitest'
import {
  LECTURE,
  SEED_EXPLANATIONS,
  SEED_TAPS,
  alertThreshold,
  clockLabel,
  explainPrompt,
  explanationsFor,
  isClear,
  lostIn,
  myMoments,
  nextDue,
  reasonsIn,
  revisitList,
  topicAt,
  topicMoments,
  type Review,
} from './lecture'
import {
  addTap,
  allExplanations,
  allTaps,
  classSize,
  currentMinute,
  initialState,
  join,
  pause,
  play,
  setReason,
  toggleHelped,
  toggleMark,
  undoTap,
} from './state'

const ME = 'v-me'

function withMyTap(minute = 23) {
  let s = join(initialState(), ME)
  s = addTap(s, { id: 't1', anonId: ME, minute })
  return s
}

describe('counting lost students', () => {
  it('counts distinct students in the last two minutes', () => {
    expect(lostIn(SEED_TAPS, 23).size).toBe(8)
    const s = withMyTap()
    expect(lostIn(allTaps(s), 23).size).toBe(9)
    expect(classSize(s)).toBe(32)
  })

  it('does not double count a student who taps twice', () => {
    let s = withMyTap(22)
    s = addTap(s, { id: 't2', anonId: ME, minute: 23 })
    expect(lostIn(allTaps(s), 23).size).toBe(9)
  })

  it('lowers the count when a tap is undone', () => {
    const s = undoTap(withMyTap(), 't1')
    expect(lostIn(allTaps(s), 23).size).toBe(8)
  })

  it('raises the alert at the planted spike and not before', () => {
    const s = withMyTap()
    const size = classSize(s)
    expect(lostIn(allTaps(s), 23).size).toBeGreaterThanOrEqual(alertThreshold(size))
    expect(lostIn(allTaps(s), 19).size).toBeLessThan(alertThreshold(size))
    expect(lostIn(allTaps(s), 13).size).toBeLessThan(alertThreshold(size))
  })

  it('gives one reason per lost student, none until they pick one', () => {
    let s = withMyTap()
    expect(reasonsIn(allTaps(s), 23)).toEqual({ example: 4, fast: 3, word: 1, track: 0, none: 1 })
    s = setReason(s, 't1', 'fast')
    expect(reasonsIn(allTaps(s), 23)).toEqual({ example: 4, fast: 4, word: 1, track: 0, none: 0 })
  })
})

describe('after class', () => {
  it('ranks the three moments to revisit, worst first', () => {
    const s = withMyTap()
    const list = revisitList(LECTURE, allTaps(s), classSize(s))
    expect(list.map((m) => [m.topic.name, m.peak, clockLabel(LECTURE, m.at)])).toEqual([
      ['Partial dependency', 9, '10:23'],
      ['BCNF', 6, '10:45'],
      ['Transitive dependency', 4, '10:34'],
    ])
  })

  it('adds a moment the teacher marked for the recap, even a small one', () => {
    const s = toggleMark(withMyTap(), '1NF')
    const list = revisitList(LECTURE, allTaps(s), classSize(s), LECTURE.length, s.marks)
    expect(list.map((m) => m.topic.name)).toEqual(['Partial dependency', 'BCNF', 'Transitive dependency', '1NF'])
    expect(toggleMark(s, '1NF').marks).toEqual([])
  })

  it('never asks a lost student to explain the moment they were lost in', () => {
    const s = withMyTap()
    const taps = allTaps(s)
    const exps = allExplanations(s)
    expect(explainPrompt(LECTURE, taps, exps, ME, classSize(s))?.topic.name).toBe('BCNF')
    expect(explainPrompt(LECTURE, taps, exps, 's01', classSize(s))?.topic.name).toBe('BCNF')
    expect(explainPrompt(LECTURE, taps, exps, 's07', classSize(s))?.topic.name).toBe('Partial dependency')
  })

  it("lists a student's own lost moments once per topic", () => {
    let s = withMyTap(22)
    s = addTap(s, { id: 't2', anonId: ME, minute: 23 })
    s = addTap(s, { id: 't3', anonId: ME, minute: 34 })
    expect(myMoments(LECTURE, allTaps(s), ME).map((m) => m.topic.name)).toEqual([
      'Partial dependency',
      'Transitive dependency',
    ])
  })

  it('counts a "this helped" mark once per student', () => {
    let s = toggleHelped(withMyTap(), 'x1', ME)
    expect(explanationsFor(allExplanations(s), 'Partial dependency')[0].helped).toHaveLength(6)
    s = toggleHelped(s, 'x1', ME)
    expect(explanationsFor(allExplanations(s), 'Partial dependency')[0].helped).toHaveLength(5)
  })
})

describe('the simulated class is consistent', () => {
  const moments = topicMoments(LECTURE, SEED_TAPS)
  const lostBy = new Map(moments.map((m) => [m.topic.name, m.lost]))

  it('only students who were lost there mark an explanation as helpful', () => {
    for (const e of SEED_EXPLANATIONS) for (const id of e.helped) expect(lostBy.get(e.topic)?.has(id)).toBe(true)
  })

  it('explanations come from students who were not lost there', () => {
    for (const e of SEED_EXPLANATIONS) expect(lostBy.get(e.topic)?.has(e.anonId)).toBe(false)
  })

  it('puts every seed tap inside the lecture', () => {
    for (const t of SEED_TAPS) expect(topicAt(LECTURE, t.minute).start).toBeLessThanOrEqual(t.minute)
  })
})

describe('coming back before the exam', () => {
  const r = (day: number, answer: Review['answer']): Review => ({ anonId: ME, topic: 'BCNF', day, answer })

  it('returns three days after, three weeks after, and two days before the exam', () => {
    expect(nextDue(LECTURE, [])).toBe(3)
    expect(nextDue(LECTURE, [r(3, 'yes')])).toBe(21)
    expect(nextDue(LECTURE, [r(3, 'yes'), r(21, 'yes')])).toBe(23)
    expect(nextDue(LECTURE, [r(3, 'yes'), r(21, 'yes'), r(23, 'yes')])).toBeNull()
  })

  it('brings a fuzzy moment back two days later', () => {
    expect(nextDue(LECTURE, [r(21, 'fuzzy')])).toBe(23)
    expect(isClear([r(21, 'fuzzy')])).toBe(false)
    expect(isClear([r(21, 'fuzzy'), r(23, 'yes')])).toBe(true)
  })
})

describe('the lecture clock', () => {
  it('runs, pauses and stops at the end of the lecture', () => {
    let s = initialState()
    expect(currentMinute(s.clock, 0)).toBe(19)
    s = play(s, 1000)
    expect(currentMinute(s.clock, 1000 + 4 * s.clock.msPerMinute)).toBe(23)
    s = pause(s, 1000 + 4 * s.clock.msPerMinute)
    expect(currentMinute(s.clock, 10 ** 9)).toBe(23)
    s = play(s, 0)
    expect(currentMinute(s.clock, 10 ** 9)).toBe(LECTURE.length)
  })
})
