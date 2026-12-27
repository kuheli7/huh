// Run with node scripts/clips.mjs against Vite on port 5199.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, unlink } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const base = 'http://127.0.0.1:5199/#/'
const dir = 'shots/motion'
const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const press = (scope, name) => button(scope, name).click({ delay: 110 })
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
})

async function capture(name, viewport, colorScheme, path, action) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) return
  const context = await browser.newContext({
    viewport, colorScheme, reducedMotion: 'no-preference',
    recordVideo: { dir, size: viewport },
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const video = page.video()
  // Skip the idle lecture minutes with Date only. Timers, network delays,
  // animation timelines and the video recorder all run at their normal speed.
  const start = Date.now()
  const minute = m => page.clock.setFixedTime(new Date(start + (m - 19) * 5000))
  let mark
  const begin = async () => {
    await pause(400)
    mark = performance.now()
    await pause(950)
  }
  let duration
  try {
    await minute(19)
    await page.goto(base + path)
    await page.locator('#root > *').first().waitFor()
    for (const frame of page.frames()) {
      await frame.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.images].map(img => img.decode()))
      })
    }
    await action(page, begin, minute)
    await pause(950)
    duration = (performance.now() - mark) / 1000
    assert.deepEqual(errors, [])
    for (const frame of page.frames()) {
      assert.ok(await frame.evaluate(() => document.documentElement.scrollWidth <= innerWidth), frame.url())
    }
  } finally {
    await context.close()
  }
  const raw = await video.path()
  const output = `${dir}/${name}.mp4`
  execFileSync('ffmpeg', [
    // Playwright pads the tail with the final frame for about a second.
    '-v', 'error', '-y', '-sseof', String(-duration - 1), '-i', raw, '-t', String(duration), '-an',
    '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output,
  ])
  await unlink(raw)
  console.log(output, duration.toFixed(1), 'seconds')
}

async function join(page, minute) {
  await press(page, 'Join class')
  await page.locator('.in-class').waitFor()
  await minute(23)
  await page.getByText('Demo paused here until you tap.').waitFor()
  await pause(600)
}

// Recheck the gallery and motion fallbacks without overwriting the recordings.
async function verify() {
  const page = await browser.newPage({ viewport: mobile, reducedMotion: 'reduce', colorScheme: 'dark' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(10000)
  const still = async () => {
    assert.deepEqual(await page.evaluate(() => document.getAnimations().map(a => a.id)), [])
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.goto(base)
  await press(page, "I'm lost")
  await page.locator('.hero-count').getByText('9 of 32 lost').waitFor()
  await still()
  await page.getByRole('link', { name: 'Join a class' }).click()
  await press(page, 'Use the demo code')
  await press(page, 'Join class')
  await press(page, "I'm lost")
  await page.locator('.saved-band').waitFor()
  await still()
  await press(page, 'Skip')
  await page.getByRole('link', { name: 'My moments' }).click()
  await page.locator('.moment').waitFor()
  await still()
  await page.goto(base + 'teacher?code=DB4K')
  await page.locator('.code-chip').click()
  await page.getByRole('dialog').waitFor()
  await still()
  await page.keyboard.press('Escape')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => Object.defineProperty(document, 'startViewTransition', { value: undefined }))
  await page.goto(base + 'class')
  await page.locator('.in-class').waitFor()
  await page.getByRole('link', { name: 'Explain' }).click()
  await page.getByText('Explaining opens after class').waitFor()
  await page.goto(pathToFileURL(`${dir}/index.html`).href)
  // Chrome can suspend autoplay for clips below the mobile viewport.
  const clips = await page.locator('video').all()
  assert.equal(clips.length, 5)
  for (const clip of clips) {
    await clip.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await page.waitForFunction(el => el.currentTime > 0 && !el.paused, await clip.elementHandle())
  }
  await button(page, 'Pause all').click()
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('video')].every(clip => clip.paused)))
  assert.deepEqual(errors, [])
  await page.close()
  console.log('Reduced motion, fallback navigation and all five videos passed.')
}

try {
  await mkdir(dir, { recursive: true })
  await capture('demo', desktop, 'light', 'demo?code=DB4K', async (page, begin, minute) => {
    const phone = page.frameLocator('.phone iframe')
    const teacher = page.frameLocator('.laptop iframe')
    await button(phone, 'Join class').waitFor()
    await teacher.locator('.big-count').waitFor()
    await page.locator('.frames').evaluate(el => window.scrollTo(0, el.offsetTop - 24))
    await begin()
    await press(phone, 'Join class')
    await phone.locator('.in-class').waitFor()
    await pause(850)
    await minute(22)
    await teacher.locator('.big-count .hot').waitFor()
    await pause(1050)
    await minute(23)
    await teacher.locator('.big-count .hot').filter({ hasText: /^8$/ }).waitFor()
    await pause(1000)
    await press(phone, "I'm lost")
    await page.waitForFunction(() => document.querySelector('.message-dot').getAnimations().length > 0)
    await teacher.locator('.big-count .hot').filter({ hasText: /^9$/ }).waitFor()
    await page.locator('.demo-entries').getByText(/student .*tap at minute/).waitFor()
    await pause(700)
  })
  await capture('phone', mobile, 'light', 'join?code=DB4K', async (page, begin, minute) => {
    await join(page, minute)
    await begin()
    await press(page, "I'm lost")
    await page.locator('.saved-band').waitFor()
    await pause(1150)
    await press(page, 'The example')
    await pause(850)
    await press(page, 'Done')
    await page.getByText(/Counted\. Tap again/).waitFor()
  })
  await capture('review', mobile, 'dark', 'join?code=DB4K', async (page, begin, minute) => {
    await join(page, minute)
    await press(page, "I'm lost")
    await press(page, 'Skip')
    await press(page, 'Controls')
    await press(page, 'Jump 3 weeks')
    await page.getByText('Class is over', { exact: true }).waitFor()
    await press(page, 'Hide controls')
    await page.getByRole('link', { name: /My moments/ }).click()
    await page.locator('.moment.next-check').waitFor()
    await pause(550)
    await begin()
    await page.getByRole('link', { name: 'Check now' }).click({ delay: 100 })
    await page.locator('.review').waitFor()
    await pause(1200)
    await press(page, 'Show the explanation')
    await button(page, 'Still fuzzy').waitFor()
  })
  await capture('landing', desktop, 'light', '', async (page, begin) => {
    await page.locator('.hero-count').getByText('8 of 32 lost').waitFor()
    await begin()
    await press(page, "I'm lost")
    await page.locator('.hero-count').getByText('9 of 32 lost').waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('huh:v2')), null)
  })
  await capture('projector', desktop, 'dark', 'teacher?code=DB4K', async (page, begin) => {
    await page.locator('.code-chip').waitFor()
    await begin()
    await page.locator('.code-chip').click({ delay: 120 })
    await page.getByRole('dialog').waitFor()
    assert.ok(await page.locator('.pj-code').evaluate(el => el.getAnimations().length > 0))
  })
  if (process.argv.includes('--check') || process.argv.length === 2) await verify()
} finally {
  await browser.close()
}
