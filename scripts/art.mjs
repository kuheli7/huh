// Turn the PNG artwork in design/art-src into small WebP files for the page.
import { readdirSync } from 'node:fs'
import sharp from 'sharp'

const src = 'design/art-src'
const dir = 'public/art'
const widths = { hero: 1400, 'mascot-bell-book': 900, 'badge-saved': 320 }
for (const f of readdirSync(src).filter((f) => f.endsWith('.png'))) {
  const name = f.replace(/\.png$/, '')
  const out = `${dir}/${name}.webp`
  const info = await sharp(`${src}/${f}`).resize({ width: widths[name] ?? 640, withoutEnlargement: true }).webp({ quality: 82, alphaQuality: 90 }).toFile(out)
  console.log(out, `${info.width}x${info.height}`, `${Math.round(info.size / 1024)} KB`)
}
