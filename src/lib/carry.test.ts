import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fromKeepsake, initialEngine, keepsakeFor, reduce, type Command, type Keepsake } from './engine'
import type { Lecture } from './lecture'

const code = 'AB12'
const me = 'v-private-id'
const check = { question: 'Which is even?', options: ['3', '4'], answer: 1, why: ['Odd.', 'Divides by two.'] }
const lecture: Lecture = {
  code, course: 'Maths', title: 'Numbers — १२३', room: '', length: 20, startHour: 10,
  date: '2026-12-20', examDate: '2027-01-31',
  topics: [{ name: 'Parity', start: 0, end: 10, slide: 'Pairs', check }, { name: 'Odds', start: 10, end: 20, slide: 'Odd numbers' }],
}
const now = Date.parse(lecture.date)
const later = now + 21 * 86_400_000

function saved(): Keepsake {
  let state = initialEngine()
  const send = (cmd: Command) => {
    const r = reduce(state, cmd, now)
    expect(r.ok, r.note).toBe(true)
    state = r.state
  }
  send({ type: 'create', lecture, code, simulate: false, students: 10 })
  send({ type: 'join', code, anonId: me })
  send({ type: 'tap', code, anonId: me, id: 'one' })
  send({ type: 'reason', code, anonId: me, id: 'one', reason: 'track' })
  send({ type: 'clock', code, action: 'seek', minute: 10 })
  send({ type: 'tap', code, anonId: me, id: 'two' })
  send({ type: 'clock', code, action: 'end' })
  send({ type: 'teach', code, id: 'note', topic: 'Parity', text: 'Count in pairs' })
  return keepsakeFor(state, code, me)!
}

// Each load is a browser that has just opened, with only what `store` still holds.
let store: Map<string, string>
async function open() {
  vi.resetModules()
  return { ...await import('./kept'), ...await import('./carry') }
}
beforeEach(() => {
  store = new Map()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function read(packed: string) {
  const bytes = Uint8Array.from(atob(packed.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
}
async function write(value: unknown) {
  const bytes = await new Response(new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

it('brings one moment back after the browser cleared its storage', async () => {
  let app = await open()
  const k = saved()
  const link = await app.pack({ ...k, lecture: { ...k.lecture, utcOffset: -210 } }, 'Parity')
  expect(link).toMatch(/^[\w-]+$/)
  const inside = await read(link)
  expect(inside).not.toContain(me)
  expect(inside).not.toContain('Odds')

  store.clear()
  app = await open()
  expect(app.hasKept()).toBe(false)
  app.restoreKept((await app.unpack(link, 'v-new-id'))!)
  app = await open()
  expect(app.findKept(code)!.lecture.utcOffset).toBe(-210)
  const [moment, ...rest] = app.keptView(app.findKept(code, lecture.date)!, later).moments
  expect(rest).toEqual([])
  expect(moment).toMatchObject({ due: true, reason: 'track', topic: { name: 'Parity', slide: 'Pairs' }, explanations: [{ text: 'Count in pairs' }] })
  expect(app.practise(app.findKept(code)!, { type: 'answer', code, anonId: 'v-new-id', topic: 'Parity', choice: 1 }, later)).toBe(true)
})

it('adds a second topic to the same class, and never replaces practice already on the phone', async () => {
  const app = await open()
  const [first, second] = [await app.pack(saved(), 'Parity'), await app.pack(saved(), 'Odds')]
  app.restoreKept((await app.unpack(first, 'v-a'))!)
  app.practise(app.findKept(code)!, { type: 'answer', code, anonId: 'v-a', topic: 'Parity', choice: 0 }, later)
  app.restoreKept((await app.unpack(second, 'v-b'))!)
  app.restoreKept((await app.unpack(first, 'v-c'))!)
  const kept = app.findKept(code)!
  expect(kept.lecture.topics.map((t) => t.name)).toEqual(['Parity', 'Odds'])
  expect(new Set([kept.me, ...kept.taps.map((t) => t.anonId)])).toEqual(new Set(['v-a']))
  expect(kept.attempts).toHaveLength(1)
  expect(app.keptView(kept, later).moments).toHaveLength(2)
  expect(fromKeepsake(kept).rooms[code].taps).toHaveLength(2)
})

it('refuses a link that was cut short or edited into something else', async () => {
  const { pack, unpack } = await open()
  const link = await pack(saved(), 'Parity')
  const good = JSON.parse(await read(link)) as Keepsake
  expect(await unpack(await write(good), me)).toBeDefined()
  expect(await unpack(link.slice(0, -20), me)).toBeUndefined()
  for (const bad of [
    null, [], {},
    { ...good, taps: [] },
    { ...good, lecture: { ...good.lecture, code: 'nope!' } },
    { ...good, lecture: { ...good.lecture, date: 'soon' } },
    { ...good, lecture: { ...good.lecture, topics: [{ ...good.lecture.topics[0], name: '__proto__' }] } },
    { ...good, lecture: { ...good.lecture, topics: [{ ...good.lecture.topics[0], check: { ...check, answer: 9 } }] } },
    { ...good, explanations: [{ ...good.explanations[0], text: 'x'.repeat(5000) }] },
  ]) expect(await unpack(await write(bad), me)).toBeUndefined()
  // Extra fields don't get through either.
  const extra = await unpack(await write({ ...good, explanations: [{ ...good.explanations[0], media: [{ id: 'x' }], url: 'https://example.com' }] }), me)
  expect(Object.keys(extra!.explanations[0]).sort()).toEqual(['checked', 'id', 'teacher', 'text', 'topic'])
})
