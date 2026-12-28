import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { initialEngine, reduce, teacherView } from '../lib/engine'
import { QUIET_CODE } from '../lib/scenarios'
import { myCode, useTeacherView } from '../lib/store'

vi.mock('../lib/store', () => ({ myCode: vi.fn(), useTeacherView: vi.fn() }))
vi.mock('../components/ui', async (original) => ({
  ...await original<typeof import('../components/ui')>(),
  ThemeToggle: () => null,
}))

beforeAll(() => {
  vi.stubGlobal('window', { location: { search: '' }, addEventListener: vi.fn() })
})
afterAll(() => vi.unstubAllGlobals())

async function renderTeacher(code: string, state = initialEngine()) {
  const { TeacherLive } = await import('./Teacher')
  vi.mocked(myCode).mockReturnValue(code)
  vi.mocked(useTeacherView).mockReturnValue(teacherView(state, code, 100_000))
  return renderToStaticMarkup(<TeacherLive />)
}

it('shows the full quiet lecture, current topic and withheld reasons before an alert', async () => {
  const html = await renderTeacher(QUIET_CODE)
  expect(html).toContain('11:00 to 11:30')
  expect(html).toContain('Alert · 4 in 2 min')
  expect(html).toContain('class="t-future"')
  expect(html).toContain('aria-label="Fit whole lecture" aria-pressed="true"')
  expect(html).toContain('Mean<span>Done')
  expect(html).toContain('Median<span>Now')
  expect(html).toContain('Mode<span>Next')
  expect(html.match(/<strong>—<\/strong>/g)).toHaveLength(5)
})

it('plots the same rolling count that sets off the alert', async () => {
  const code = 'DB4K'
  const anonId = 'visitor'
  const joined = reduce(initialEngine(), { type: 'join', code, anonId }, 100_000)
  const tapped = reduce(joined.state, { type: 'tap', code, anonId, id: 'tap' }, 100_000)
  const html = await renderTeacher(code, tapped.state)
  expect(html).toContain('class="bar hot now"')
  expect(html).toContain('aria-label="10:23, 8 lost"')
  expect(html).toContain('Alert · 8 in 2 min')
  expect(html).not.toContain('<strong>—</strong>')
})

it('opens the after-class page on the top topic, with one button that verifies the explanation and its question', async () => {
  const { TeacherSummary } = await import('./Teacher')
  const code = 'DB4K'
  const anonId = 'visitor'
  let state = initialEngine()
  const render = (...steps: Parameters<typeof reduce>[1][]) => {
    state = steps.reduce((s, cmd) => reduce(s, cmd, 100_000).state, state)
    vi.mocked(myCode).mockReturnValue(code)
    vi.mocked(useTeacherView).mockReturnValue(teacherView(state, code, 100_000))
    return renderToStaticMarkup(<TeacherSummary />)
  }
  const html = render(
    { type: 'join', code, anonId }, { type: 'tap', code, anonId, id: 'tap' }, { type: 'clock', code, action: 'end' },
  )
  expect(html.match(/aria-controls="after-detail"/g)).toHaveLength(1)
  expect(html).toMatch(/aria-expanded="true" aria-controls="after-detail"><strong>Partial dependency/)
  expect(html).toContain('8 of 32 lost at 10:23')
  expect(html).toContain('Best explanation')
  expect(html).toContain('student name only needs roll no')
  expect(html).toContain('product_name<strong> (right answer)')
  expect(html).toContain('Verify both')
  expect(html).toContain('Nobody has explained these yet')
  expect(html).not.toContain('Right first time')
  const later = render({ type: 'check', code, id: 'db-x2' }, { type: 'day', code, day: 21 })
  expect(later).toContain('aria-pressed="true"')
  expect(later).toContain('> Verified</button>')
  expect(later).toContain('Right first time')
})
