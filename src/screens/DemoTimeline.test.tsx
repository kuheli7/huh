import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { initialEngine, reduce, studentView, teacherView, type Command } from '../lib/engine'
import { QUIET_CODE } from '../lib/scenarios'
import DemoTimeline from './DemoTimeline'
import { backTarget, demoSteps } from './demoSteps'

vi.mock('./useDemoCommand', () => ({ useDemoCommand: () => ({ pending: false, note: '', send: vi.fn() }) }))

const now = 100_000
const anonId = 'visitor'

function player(code: string) {
  let state = initialEngine()
  function send(cmd: Command) {
    const r = reduce(state, cmd, now)
    expect(r.ok).toBe(true)
    state = r.state
  }
  const view = () => teacherView(state, code, now)!
  const markup = () => renderToStaticMarkup(
    <DemoTimeline teacher={view()} student={studentView(state, code, anonId, now)} onRestart={vi.fn()} />,
  )
  send({ type: 'join', code, anonId })
  return { send, markup, view }
}

it.each([
  ['DB4K', ['Transitive dependency', 'BCNF', 'Recap']],
  ['LAB7', ['Recovery']],
  ['ECO1', ['Tax incidence']],
  [QUIET_CODE, ['Mode']],
] as const)('steps through %s in lecture order and stops at the exam', (code, topics) => {
  const { view, send, markup } = player(code)
  expect(demoSteps(view()).next?.label).toBe('Your turn')
  send(demoSteps(view()).next!.command)
  expect(markup()).toContain('Waiting for your tap')
  // Nothing is locked while the demo waits: Next and Play both go on without the tap.
  expect(markup()).not.toMatch(/class="demo-next" disabled/)
  expect(markup()).toContain('aria-label="Go on without tapping"')
  send({ type: 'tap', code, anonId, id: 'tap' })
  for (const label of [...topics, 'End class', '3 weeks later', 'Exam']) {
    const { next } = demoSteps(view())
    expect(next?.label).toBe(label)
    expect(markup()).toContain(`Next: ${label}`)
    send(next!.command)
  }
  expect(demoSteps(view()).next).toBeUndefined()
  expect(demoSteps(view()).tail.every((step) => step.reached)).toBe(true)
  expect(view().day).toBe(25)
})

it('labels each event, including coincident taps and acknowledgements', () => {
  const code = 'DB4K'
  const { send, markup } = player(code)
  send({ type: 'tap', code, anonId, id: 'tap' })
  send({ type: 'ack', code })
  const live = markup()
  expect(live).toContain('Lecture timeline, 10:23 of 10:50')
  // Events in the same minute share one marker. The alert fires at the eighth student, the visitor's tap.
  expect(live).toContain('aria-label="You tapped, Alert, Going over it again at 10:23"')
  expect(live).not.toContain('Better now?')
  send({ type: 'clock', code, action: 'seek', minute: 24 })
  expect(markup()).toContain('aria-label="Better now? at 10:24"')
})

it('goes back to the start of the topic, or the one before when it has just begun', () => {
  const { view, send } = player('DB4K')
  const topics = view().lecture.topics
  const mid = topics[2].start + 3
  send({ type: 'clock', code: 'DB4K', action: 'seek', minute: mid })
  expect(backTarget(view())).toBe(topics[2].start)
  send({ type: 'clock', code: 'DB4K', action: 'seek', minute: topics[2].start })
  expect(backTarget(view())).toBe(topics[1].start)
  send({ type: 'clock', code: 'DB4K', action: 'seek', minute: 0 })
  expect(backTarget(view())).toBeNull()
})
