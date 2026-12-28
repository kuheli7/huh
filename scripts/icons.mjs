// Draws the home-screen icons in public/icons from the mascot. Run: node scripts/icons.mjs
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const art = 'data:image/webp;base64,' + readFileSync(new URL('../public/art/mascot-peek.webp', import.meta.url)).toString('base64')
const browser = await chromium.launch({ channel: 'chrome' })
// A maskable icon may be cropped to a circle, so its mascot is smaller.
for (const [name, size, width] of [['192', 192, 1.5], ['512', 512, 1.5], ['apple-touch', 180, 1.5], ['maskable-512', 512, 1.24]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  const w = size * width
  await page.setContent(`<body style="margin:0;overflow:hidden;background:#bcdaf0"><img src="${art}"
    style="position:absolute;width:${w}px;left:${size / 2 - w * 0.51}px;top:${size * (width > 1.4 ? 0.11 : 0.24)}px">`)
  await page.locator('img').evaluate((img) => img.decode())
  await page.screenshot({ path: `public/icons/${name}.png` })
  await page.close()
}
await browser.close()
