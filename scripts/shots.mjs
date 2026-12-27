// Run with node scripts/shots.mjs, or pass the local Vite preview URL.
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://127.0.0.1:5199/'
const output = 'shots/qa'
const viewports = [{ width: 390, height: 844 }, { width: 1440, height: 900 }]
const button = (root, name) => root.getByRole('button', { name, exact: true })
const link = (root, name) => root.getByRole('link', { name, exact: true })

// Check the screen and both embedded screens, even when Chrome hides scrollbars.
function layoutIssues(expectedTheme) {
  const issues = []
  if (document.documentElement.dataset.theme !== expectedTheme) issues.push('wrong theme')
  if (document.documentElement.scrollWidth > innerWidth) issues.push('page overflows horizontally')
  const singleScreen = document.querySelector('.student') || (innerWidth >= 1200 && document.querySelector('.teacher'))
  if (singleScreen && document.documentElement.scrollHeight > innerHeight) issues.push('unexpected vertical scroll')
  for (const el of document.querySelectorAll('.t-scroll, .timeline, .ticks, .topics')) {
    if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight) issues.push(el.className + ' overflows')
  }
  const labels = [...document.querySelectorAll('.ticks span')].filter(el => el.offsetWidth)
  for (const [i, el] of labels.entries()) {
    const tick = el.getBoundingClientRect()
    const axis = el.parentElement.getBoundingClientRect()
    if (tick.left < axis.left - 1 || tick.right > axis.right + 1) issues.push(el.textContent + ' outside axis')
    const prev = labels[i - 1]?.getBoundingClientRect()
    if (prev && prev.right > tick.left && prev.bottom > tick.top && prev.top < tick.bottom) issues.push('ticks overlap')
  }
  for (const chip of document.querySelectorAll('.topics span')) {
    if (chip.title !== chip.textContent) issues.push('missing topic title')
  }
  return issues
}

async function capture(viewport, theme, demo) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
  page.on('pageerror', error => {
    console.error(error)
    process.exitCode = 1
  })
  await page.addInitScript(value => {
    if (window === window.top) {
      localStorage.clear()
      localStorage.setItem('huh:theme', value)
    }
  }, theme)

  async function visit(path, selector) {
    await page.goto(base + '#/' + path)
    await page.locator(selector).first().waitFor()
  }

  async function shot(name) {
    const file = `${name}-${viewport.width}-${theme}.png`
    await page.mouse.move(0, 0)
    await page.evaluate(() => window.scrollTo(0, 0))
    for (const frame of page.frames()) {
      await frame.evaluate(async () => {
        await Promise.all([...document.images].map(img => img.decode()))
        await document.fonts.ready
      })
      const issues = await frame.evaluate(layoutIssues, theme)
      if (issues.length) {
        console.error(file, frame.url(), issues)
        process.exitCode = 1
      }
    }
    await page.screenshot({ path: output + '/' + file, fullPage: true, animations: 'disabled' })
    console.log(file)
  }

  try {
    if (demo) {
      await visit('demo?code=DB4K', '.frames')
      const phone = page.frameLocator('.phone iframe')
      const teacher = page.frameLocator('.laptop iframe')
      await button(phone, 'Join class').click()
      await phone.getByText('Demo paused here until you tap.').waitFor({ timeout: 45000 })
      await button(phone, "I'm lost").click()
      await phone.getByText('Saved at 10:23').waitFor()
      await teacher.locator('.big-count .hot').filter({ hasText: /^9$/ }).waitFor()
      await page.locator('.demo-entries').getByText(/student .*tap at minute/).waitFor()
      await shot('demo')
      return
    }

    for (const [name, path, selector] of [
      ['landing', '', '.landing'],
      ['how', 'how', '.how-page'],
      ['evaluation', 'evaluation', '.evaluation'],
      ['setup', 'teacher/new', '.setup-form'],
    ]) {
      await visit(path, selector)
      await shot(name)
    }

    for (const code of ['LAB7', 'ECO1']) {
      await visit('join?code=' + code, '.code')
      await button(page, 'Join class').click()
      await page.locator('.in-class').waitFor()
      await visit('teacher?code=' + code, '.teacher')
      await shot('teacher-' + code.toLowerCase())
    }

    await visit('join', '.code')
    await button(page, 'Use the demo code').click()
    await shot('join')
    await button(page, 'Join class').click()
    await page.getByText('Demo paused here until you tap.').waitFor({ timeout: 45000 })
    await shot('class')
    await button(page, "I'm lost").click()
    await page.getByText('Saved at 10:23').waitFor()
    await shot('saved')
    await button(page, 'The example').click()
    await button(page, 'Done').click()
    await page.getByText(/Counted\. Tap again/).waitFor()
    await shot('class-counted')
    await visit('teacher?code=DB4K', '.big-count .hot')
    await shot('teacher-db4k')
    await button(page, 'Controls').click()
    await button(page, 'End class').click()
    await page.getByText('Lecture over').waitFor()
    await button(page, 'Hide controls').click()
    await link(page, 'See what to revisit').click()
    await button(page, 'Explanations for Partial dependency').click()
    await shot('summary')
    await visit('explain', '#explanation')
    await shot('explain')
    await link(page, 'My moments').click()
    await page.locator('.moment').waitFor()
    await shot('moments')
    await button(page, 'Controls').click()
    await button(page, 'Jump 3 weeks').click()
    await link(page, 'Check now').waitFor()
    await button(page, 'Hide controls').click()
    await link(page, 'Check now').click()
    await button(page, 'Show the explanation').waitFor()
    await shot('review')
    await button(page, 'Show the explanation').click()
    await button(page, 'Still fuzzy').waitFor()
    await shot('review-revealed')
  } finally {
    await page.close()
  }
}

await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
})
try {
  await Promise.all(viewports.flatMap(viewport => ['light', 'dark'].flatMap(theme =>
    [false, true].map(demo => capture(viewport, theme, demo)),
  )))
} finally {
  await browser.close()
}
