import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { initialEngine, reduce, teacherView, type Command } from '../lib/engine'
import { useTeacherView } from '../lib/store'
import DemoBar from './DemoBar'

vi.mock('../lib/store', () => ({ myCode: () => 'CALM', useTeacherView: vi.fn(), dispatch: vi.fn(), go: vi.fn(), useEngine: vi.fn() }))

const code = 'CALM'
const now = 100_000

function bar(...steps: Command[]) {
  const state = steps.reduce((s, cmd) => reduce(s, cmd, now).state, initialEngine())
  const view = teacherView(state, code, now)!
  vi.mocked(useTeacherView).mockReturnValue(view)
  return { view, html: renderToStaticMarkup(<DemoBar />) }
}

const join = { type: 'join', code, anonId: 'visitor' } as const
const end = { type: 'clock', code, action: 'end' } as const

it('always says how long the demo runs and offers one step onward', () => {
  expect(bar().html).not.toContain('Skip')
  expect(bar(join).html).toMatch(/Demo ends in \d+:\d\d.*Skip to the end/)
  expect(bar(join, end).html).toMatch(/Class is over.*Skip 3 weeks/)
  expect(bar(join, end, { type: 'day', code, day: 21 }).html).toMatch(/3 weeks later.*Start again/)
})

it('never appears in a real class', () => {
  const { view } = bar(join)
  vi.mocked(useTeacherView).mockReturnValue({ ...view, demo: false })
  expect(renderToStaticMarkup(<DemoBar />)).toBe('')
})
