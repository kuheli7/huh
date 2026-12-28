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
