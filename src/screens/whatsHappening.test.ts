import { expect, it } from 'vitest'
import { initialEngine, reduce, studentView, teacherView, type Command } from '../lib/engine'
import { QUIET_CODE, SCENARIOS } from '../lib/scenarios'
import { whatsHappening } from './whatsHappening'

function room(code = 'DB4K', setup: Command[] = []) {
  let state = setup.reduce((s, cmd) => reduce(s, cmd, 0).state, initialEngine())
  const anonId = 'visitor'
  const now = 100_000
  function send(cmd: Command) {
    const result = reduce(state, cmd, now)
    expect(result.ok).toBe(true)
    state = result.state
  }
  return {
    send,
    join: () => send({ type: 'join', code, anonId }),
    tap: () => send({ type: 'tap', code, anonId, id: 'visitor-tap' }),
    story: (path = '/class') => whatsHappening(studentView(state, code, anonId, now), teacherView(state, code, now), path),
    teacher: () => teacherView(state, code, now)!,
  }
}

it('explains joining, the held minute, the alert and the recovery poll', () => {
  const { story, send, join, tap, teacher } = room()
  const code = 'DB4K'
  expect(story()).toEqual({ student: 'Class code DB4K is ready.', teacher: '31 in class.' })
  join()
  send({ type: 'clock', action: 'seek', code, minute: 23 })
  expect(story().student).toContain('I’m lost')
  expect(story().teacher).toBe('7 of 32 lost. No alert.')
  tap()
  expect(story()).toEqual({
    student: 'Saved at 10:23, Partial dependency.',
    teacher: '8 of 32 lost. Alert: try a different example.',
  })
  send({ type: 'ack', code })
  expect(story().student).toContain('going over it again')
  expect(story().teacher).toContain(teacher().recovery!.askedLabel)
  send({ type: 'clock', action: 'seek', code, minute: 24 })
  expect(story().student).toBe('Better now?')
  send({ type: 'better', code, anonId: 'visitor', answer: 'yes' })
  expect(story()).toEqual({ student: 'The class continues.', teacher: '3 clearer, 5 still lost.' })
})

it('uses the actual question results and the student’s own exam count', () => {
  const { story, send, join, tap, teacher } = room()
  const code = 'DB4K'
  join()
  tap()
  send({ type: 'clock', code, action: 'end' })
  expect(story()).toEqual({ student: '1 saved moment in My moments.', teacher: '3 topics to revisit.' })
  send({ type: 'day', code, day: 21 })
  expect(story('/moments').student).toBe('Practice question due in My moments.')
  const row = teacher().revisit[0]
  expect(story('/review')).toEqual({
    student: 'Practice question on Partial dependency.',
    teacher: `Right first time: ${row.firstCorrectLabel} of the ${row.answeredLabel} who answered.`,
  })
  send({ type: 'day', code, day: 25 })
  expect(story().student).toBe('Exam day, 1 still fuzzy.')
})

it('keeps small counts private, and the quiet moment still comes back as a question', () => {
  const { story, send, join, tap } = room(QUIET_CODE)
  join()
  tap()
  expect(story().teacher).toBe('A few lost. No alert.')
  send({ type: 'day', code: QUIET_CODE, day: 21 })
  send({ type: 'check', code: QUIET_CODE, id: 'calm-x1' })
  expect(story('/review')).toEqual({ student: 'Practice question on Median.', teacher: 'No alert, but a classmate explained Median.' })
})

it('describes recall without inventing a quiz when a topic has no question', () => {
  const code = 'RCAL'
  const lecture = { ...SCENARIOS.DB4K.lecture, topics: SCENARIOS.DB4K.lecture.topics.map((t) => ({ ...t, check: undefined })) }
  const { story, send, join, tap } = room(code, [{ type: 'create', code, lecture, simulate: false, students: 30 }])
  join()
  tap()
  send({ type: 'day', code, day: 21 })
  expect(story('/review').student).toBe('Quick recall on Why normalise.')
})

it('shows the live topic when the visitor has no saved tap', () => {
  const { story, send, join, tap } = room()
  join()
  tap()
  send({ type: 'undo', code: 'DB4K', anonId: 'visitor', id: 'visitor-tap' })
  send({ type: 'clock', code: 'DB4K', action: 'seek', minute: 30 })
  expect(story().student).toBe('Now learning Transitive dependency.')
})
