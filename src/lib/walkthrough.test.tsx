import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { initialEngine, reduce, studentView, teacherView, type Command } from './engine'
import { QUIET_CODE, SCENARIOS } from './scenarios'
import { myCode, useStudentView } from './store'

// Render the screens in Node with the same snapshots the demo would subscribe to.
vi.mock('./store', () => ({ myCode: vi.fn(), routeCode: () => null, useStudentView: vi.fn() }))
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) => snapshot(),
}))

beforeAll(() => {
  vi.stubGlobal('window', { location: { search: '' }, addEventListener: vi.fn() })
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('localStorage', { getItem: () => null })
})
afterAll(() => vi.unstubAllGlobals())

const anonId = 'visitor'
const now = 100_000

function walkthrough(code: string) {
  let state = initialEngine()
  function send(cmd: Command) {
    const result = reduce(state, cmd, now)
    expect(result.ok).toBe(true)
    state = result.state
  }
  send({ type: 'join', code, anonId })
  send({ type: 'tap', code, anonId, id: 'tap' })
  return {
    send,
    student: () => studentView(state, code, anonId, now)!,
    teacher: (time = now) => teacherView(state, code, time)!,
  }
}

it('shows who was polled and guides the visitor through the retry and self-rating', async () => {
  const { DemoGuide, TeacherResponse } = await import('../screens/Teacher')
  const code = 'DB4K'
  const { send, student, teacher } = walkthrough(code)
  const guide = (phonePath: string, revealed = false) =>
    renderToStaticMarkup(<DemoGuide student={student()} teacher={teacher()} phonePath={phonePath} revealed={revealed} />)
  send({ type: 'ack', code })
  const poll = teacher(now + 2 * SCENARIOS[code].msPerMinute)
  const result = renderToStaticMarkup(<TeacherResponse v={poll} />).replace(/<[^>]*>/g, '')
  expect(result).toContain('Asked the 11 who tapped in the last 6 minutes: 5 clearer, 5 still lost')
  send({ type: 'clock', code, action: 'pause' })
  expect(guide('/class')).toBe('Press Play to continue')
  send({ type: 'clock', code, action: 'end' })
  expect(guide('/class')).toBe('Press Verify both on the roll no explanation')
  // Skipping Verify must not leave the guide stuck once practice is due: the demo's teacher has done it by then.
  send({ type: 'day', code, day: 21 })
  expect(guide('/class')).toBe('Open My moments on the phone')
  expect(guide('/moments')).toBe('Tap Check now on the phone')
  send({ type: 'day', code, day: 0 })
  expect(guide('/moments')).toBe('Press Next: 3 weeks later')
  expect(student().moments[0].explanations[0].text).toContain('roll no')
  send({ type: 'day', code, day: 21 })
  const topic = 'Partial dependency'
  send({ type: 'answer', code, anonId, topic, choice: 0 })
  expect(guide('/review', true)).toBe('Read why, then Try again')
  expect(guide('/review')).toBe('Answer the question on the phone')
  send({ type: 'answer', code, anonId, topic, choice: 1 })
  expect(guide('/review', true)).toBe('Answer Makes sense now?')
  send({ type: 'review', code, anonId, topic, answer: 'yes' })
  expect(guide('/review')).toBe('See Right first time in the teacher summary')
})

it('names each available Next step through the quiet class and exam', async () => {
  const { DemoGuide } = await import('../screens/Teacher')
  const code = QUIET_CODE
  const { send, student, teacher } = walkthrough(code)
  const guide = () => renderToStaticMarkup(<DemoGuide student={student()} teacher={teacher()} phonePath="/moments" />)
  expect(guide()).toBe('Press Next: Mode')
  send({ type: 'clock', code, action: 'seek', minute: 20 })
  expect(guide()).toBe('Press Next: End class')
  send({ type: 'clock', code, action: 'end' })
  expect(guide()).toBe('Press Verify both to approve the explanation and its question')
  send({ type: 'check', code, id: 'calm-x1' })
  expect(guide()).toBe('Press Next: 3 weeks later')
  send({ type: 'day', code, day: 21 })
  expect(guide()).toBe('Tap Check now on the phone')
  send({ type: 'day', code, day: student().examDay })
  expect(guide()).toBe('Press Restart the demo to play again')
})

it('shows the saved reason and starts recall without giving away the key idea', async () => {
  const { Moments, Review } = await import('../screens/Student')
  // A lecture whose topics have no practice questions: the moment comes back as recall.
  const code = 'RCAL'
  const lecture = { ...SCENARIOS.DB4K.lecture, topics: SCENARIOS.DB4K.lecture.topics.map((t) => ({ ...t, check: undefined })) }
  let state = reduce(initialEngine(), { type: 'create', code, lecture, simulate: false, students: 30 }, now).state
  const send = (cmd: Command) => {
    const result = reduce(state, cmd, now)
    expect(result.ok).toBe(true)
    state = result.state
  }
  const student = () => studentView(state, code, anonId, now)!
  send({ type: 'join', code, anonId })
  send({ type: 'tap', code, anonId, id: 'tap' })
  send({ type: 'reason', code, id: 'tap', anonId, reason: 'example' })
  send({ type: 'day', code, day: 21 })
  const view = student()
  vi.mocked(myCode).mockReturnValue(code)
  vi.mocked(useStudentView).mockReturnValue(view)
  expect(renderToStaticMarkup(<Moments />)).toContain('Why normalise')
  // The reason shows in the moment's details.
  window.location.hash = '#/moments?topic=Why+normalise'
  expect(renderToStaticMarkup(<Moments />)).toContain('You said: the example')
  window.location.hash = ''
  const review = renderToStaticMarkup(<Review />)
  expect(review).toContain('Before you look: in one line, what was this about?')
  expect(review).toContain('<input')
  expect(review).toContain('Show the key idea')
  expect(review).not.toContain(view.moments[0].topic.slide)
  expect(review).not.toContain('Makes sense now?')
})

it('gives a student a next step when a teacher creates a lecture with no materials', async () => {
  const { Moments, Review } = await import('../screens/Student')
  const code = 'NONE'
  const lecture = {
    ...SCENARIOS[QUIET_CODE].lecture, code,
    topics: [{ name: 'Averages', start: 0, end: 30, slide: '' }],
  }
  const commands: Command[] = [
    { type: 'create', code, lecture, simulate: false, students: 30 },
    { type: 'join', code, anonId },
    { type: 'tap', code, anonId, id: 'one' },
    { type: 'day', code, day: 21 },
  ]
  const state = commands.reduce((s, cmd) => reduce(s, cmd, now).state, initialEngine())
  vi.mocked(myCode).mockReturnValue(code)
  vi.mocked(useStudentView).mockReturnValue(studentView(state, code, anonId, now))
  expect(renderToStaticMarkup(<Moments />)).toContain('No key idea or explanation yet. Ask your teacher')
  const review = renderToStaticMarkup(<Review />)
  expect(review).toContain('>Next</button>')
  expect(review).not.toContain('Show the key idea')
  const rating = reduce(state, { type: 'review', code, anonId, topic: 'Averages', answer: 'yes' }, now)
  expect(studentView(rating.state, code, anonId, now)?.moments[0]).toMatchObject({ clear: true, due: false })
})
