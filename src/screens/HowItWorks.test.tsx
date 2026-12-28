import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { reducedMotion } from '../lib/motion'
import HowItWorks from './HowItWorks'

vi.mock('../components/ui', () => ({ Art: () => null }))
vi.mock('../lib/motion', () => ({ reducedMotion: vi.fn() }))

it('starts with the phone and offers four story steps', () => {
  vi.mocked(reducedMotion).mockReturnValue(false)
  const html = renderToStaticMarkup(<HowItWorks />)
  expect(html.match(/class="story-step"/g)).toHaveLength(4)
  expect(html).toMatch(/aria-label="Tap when lost"[^>]*aria-current="step"/)
  expect(html).toContain('aria-label="Pause the story"')
  expect(html).toContain('class="story-track"')
})

it('shows the saved confirmation without a playback clock for reduced motion', () => {
  vi.mocked(reducedMotion).mockReturnValue(true)
  const html = renderToStaticMarkup(<HowItWorks />)
  expect(html).toContain('data-motion="false"')
  expect(html).toContain('Saved at 10:23')
  expect(html).not.toContain('story-track')
  expect(html).not.toContain('Pause the story')
})
