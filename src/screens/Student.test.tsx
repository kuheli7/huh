import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { initialEngine, reduce, studentView, type Command } from '../lib/engine'
import { SCENARIOS } from '../lib/scenarios'
import { useStudentView } from '../lib/store'
import { Moments, Review } from './Student'

vi.mock('../components/ui', () => ({ Art: () => null, Logo: () => null, ThemeToggle: () => null }))
vi.mock('../lib/store', () => ({ myCode: () => 'CALM', routeCode: () => 'CALM', useStudentView: vi.fn() }))
vi.mock('../lib/notes', () => ({ useNote: () => '', useRecall: () => [''] }))

afterEach(() => vi.unstubAllGlobals())

const code = 'CALM'
const anonId = 'visitor'

function visit(...steps: Command[]) {
  const now = 100_000
  const joined = reduce(initialEngine(), { type: 'join', code, anonId }, now)
  const state = steps.reduce((s, cmd) => reduce(s, cmd, now).state, joined.state)
  const view = studentView(state, code, anonId, now)!
  vi.mocked(useStudentView).mockReturnValue(view)
  vi.stubGlobal('localStorage', { getItem: () => null })
  vi.stubGlobal('window', { location: { hash: '#/moments?code=CALM' } })
  return view
}

it('lists earlier classes, and keeps due material back until the student has tried', () => {
  const [due, answered] = visit().earlierMoments
  const list = renderToStaticMarkup(<Moments />)
  for (const label of ['Demo data', 'Earlier classes', due.topic, answered.topic, 'Practice due', 'Answered', 'Verified by teacher', 'New']) {
    expect(list).toContain(label)
  }
  expect(list).not.toContain(due.explanations[0].text)
  window.location.hash += '&topic=' + encodeURIComponent(due.topic)
  const detail = renderToStaticMarkup(<Moments />)
  expect(detail).not.toContain(due.idea)
  expect(detail).not.toContain(due.explanations[0].text)
  expect(detail).toContain('Start practice')
  expect(detail).toContain('Show them now')
  expect(detail).not.toContain(answered.topic)
  window.location.hash = window.location.hash.replace('/moments', '/review')
  const practice = renderToStaticMarkup(<Review />)
  expect(practice).toContain(due.check.question)
  expect(practice).not.toContain(due.explanations[0].text)
  window.location.hash = '#/moments?code=CALM&topic=' + encodeURIComponent(answered.topic)
  expect(renderToStaticMarkup(<Moments />)).toContain(answered.explanations[0].text)
})

it('opens the saved Median reason and keeps the practice feedback hidden until a choice', () => {
  const steps: Command[] = [
    { type: 'tap', code, anonId, id: 'tap' },
    { type: 'reason', code, id: 'tap', anonId, reason: 'example' },
    { type: 'day', code, day: 21 },
    { type: 'check', code, id: 'calm-x1' },
  ]
  const [m] = visit(...steps).moments
  window.location.hash += '&topic=Median'
  const detail = renderToStaticMarkup(<Moments />)
  expect(detail).toContain('You said: the example')
  expect(detail).not.toContain(m.explanations[0].text)
  visit(...steps, { type: 'answer', code, anonId, topic: 'Median', choice: 0 })
  window.location.hash += '&topic=Median'
  expect(renderToStaticMarkup(<Moments />)).toContain(m.explanations[0].text)
  window.location.hash = '#/review?code=CALM&topic=Median'
  const review = renderToStaticMarkup(<Review />)
  expect(review).toContain(m.check!.question)
  expect(review).not.toContain(m.explanations[0].text)
  expect(review).not.toContain(m.topic.slide)
})

it('keeps private recall for topics without a practice question', () => {
  const mode = SCENARIOS.CALM.lecture.topics.find((t) => t.name === 'Mode')!
  visit(
    { type: 'clock', code, action: 'seek', minute: SCENARIOS.CALM.holdAt! },
    { type: 'clock', code, action: 'seek', minute: mode.start },
    { type: 'tap', code, anonId, id: 'tap' },
    { type: 'day', code, day: 21 },
  )
  window.location.hash = '#/review?code=CALM'
  const review = renderToStaticMarkup(<Review />)
  expect(review).toContain('Quick recall')
  expect(review).toContain('<input')
  expect(review).toContain('Show the key idea')
  expect(review).not.toContain(mode.slide)
})
