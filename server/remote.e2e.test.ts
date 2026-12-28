import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SCENARIOS } from '../src/lib/scenarios'

import { startServer } from './index'

const code = 'LAB7'
// Read the actual client snapshots without mounting a React tree in Node.
vi.mock('react', () => ({
  useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) => snapshot(),
}))

const anonId = 'private-student'
let server: ReturnType<typeof startServer>
let remote: typeof import('../src/lib/remote').remote

beforeEach(async () => {
  server = startServer(0)
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) })
  vi.stubGlobal('window', { location: { search: `?server=ws://127.0.0.1:${server.port}` } })
  vi.resetModules()
  remote = (await import('../src/lib/remote')).remote
})

afterEach(async () => {
  remote.close()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  await server.close()
})

it('queues join behind its watch and keeps teacher access on a separate socket', async () => {
  const sends = vi.spyOn(WebSocket.prototype, 'send')
  const { useStudent: student, useTeacher: teacher } = remote
  expect(remote.enabled).toBe(true)
  // The join form dispatches before mounting the class screen.
  const joined = remote.send({ type: 'join', code, anonId })
  expect(teacher(code)).toBeNull()
  expect((await joined).ok).toBe(true)
  await expect.poll(() => student(code, anonId)?.isJoined).toBe(true)
  // Skip the run-up to the moment the demo waits for a tap.
  expect((await remote.send({ type: 'clock', action: 'seek', code, minute: SCENARIOS[code].holdAt! })).ok).toBe(true)
  expect((await remote.send({ type: 'clock', action: 'pause', code })).ok).toBe(true)
  await expect.poll(() => teacher(code)?.running).toBe(false)
  const before = teacher(code)!.lost
  expect(before).toBe(3)
  expect((await remote.send({ type: 'tap', code, anonId, id: 'tap-one' })).ok).toBe(true)
  await expect.poll(() => teacher(code)?.lost).toBe(before + 1)
  expect(teacher(code)?.alert).toBe(true)
  expect(JSON.stringify(teacher(code))).not.toContain('anonId')
  expect(JSON.stringify(teacher(code))).not.toContain(anonId)
  await expect.poll(() => student(code, anonId)?.lastTap?.id).toBe('tap-one')

  // Bypass the client's role routing and send on the actual socket used for join.
  const joinIndex = sends.mock.calls.findIndex(([line]) => JSON.parse(String(line)).cmd?.type === 'join')
  const socket = sends.mock.contexts[joinIndex]
  if (!(socket instanceof WebSocket)) throw new Error('Missing student socket')
  const reply = new Promise<unknown>((resolve) => {
    socket.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data))
      if (msg.kind === 'result' && msg.ref === -1) resolve(msg)
    })
  })
  socket.send(JSON.stringify({ kind: 'command', ref: -1, cmd: { type: 'restart', code } }))
  expect(await reply).toMatchObject({ ok: false, note: 'not allowed for this watch' })
})

it('returns correctness to the student for each accepted check answer over the socket', async () => {
  expect((await remote.send({ type: 'join', code, anonId })).ok).toBe(true)
  expect((await remote.send({ type: 'tap', code, anonId, id: 'tap-check' })).ok).toBe(true)
  const answer = { type: 'answer', code, anonId, topic: "Banker's algorithm" } as const
  const refused = await remote.send({ ...answer, choice: 3 })
  expect(refused).toMatchObject({ ok: false, note: 'choose a listed option' })
  expect(refused).not.toHaveProperty('correct')
  expect(await remote.send({ ...answer, choice: 0 })).toMatchObject({ ok: true, correct: false })
  expect(await remote.send({ ...answer, choice: 1 })).toMatchObject({ ok: true, correct: true })
})

it('creates a room from the same tab and watches it before joining on an open student socket', async () => {
  const { useStudent: student, useTeacher: teacher } = remote
  expect((await remote.send({ type: 'join', code, anonId })).ok).toBe(true)
  const lecture = { ...SCENARIOS[code].lecture, code: 'TEST' }
  const create = { type: 'create', code: lecture.code, lecture, simulate: false, students: 10 } as const
  expect((await remote.send(create)).ok).toBe(true)
  expect(await remote.send(create)).toMatchObject({ ok: false, note: 'code already in use' })
  expect((await remote.send({ type: 'join', code: lecture.code, anonId })).ok).toBe(true)
  await expect.poll(() => student(lecture.code, anonId)?.isJoined).toBe(true)
  await expect.poll(() => teacher(lecture.code)?.joined).toBe(1)
  expect(student(code, anonId)?.code).toBe(code)
})

it('fails pending commands on disconnect and restores the student watch without replaying commands', async () => {
  const { useStudent: student } = remote
  const joined = remote.send({ type: 'join', code, anonId })
  const tapped = remote.send({ type: 'tap', code, anonId, id: 'tap-queued' })
  expect((await joined).ok).toBe(true)
  expect((await tapped).ok).toBe(true)
  await expect.poll(() => student(code, anonId)?.lastTap?.id).toBe('tap-queued')

  // A frame over the server's 4 KiB limit closes only the student connection.
  const oversized = remote.send({ type: 'explain', code, anonId, id: 'exp', topic: 'test', text: 'x'.repeat(4096) })
  const undo = remote.send({ type: 'undo', code, anonId, id: 'tap-queued' })
  for (const result of await Promise.all([oversized, undo])) {
    expect(result).toMatchObject({ ok: false, note: 'connection lost' })
  }
  expect((await remote.send({ type: 'ack', code })).ok).toBe(true)
  await expect.poll(() => student(code, anonId)?.acked, { timeout: 3000 }).toBe(true)
  expect(student(code, anonId)?.lastTap?.id).toBe('tap-queued')
  expect((await remote.send({ type: 'undo', code, anonId, id: 'tap-queued' })).ok).toBe(true)
})

it('creates a live class and shows private counts as students join and tap on separate sockets', async () => {
  await server.close()
  server = startServer(0, { hosted: true })
  vi.stubEnv('VITE_LIVE_SERVER', 'ws://127.0.0.1:' + server.port)
  vi.stubGlobal('window', { location: { search: '?live' } })
  vi.resetModules()
  const client = await import('../src/lib/remote')
  remote = client.remote
  expect(client.live && client.liveAvailable).toBe(true)
  const code = 'AB12'
  const lecture = { ...SCENARIOS.LAB7.lecture, code }
  const sends = vi.spyOn(WebSocket.prototype, 'send')
  expect((await remote.send({ type: 'create', lecture, code, simulate: false, students: 10 })).ok).toBe(true)
  const key = localStorage.getItem('huh:key:' + code)
  expect(key).toMatch(/^[A-HJKMNP-Z2-9]{8}$/)
  const teacher = () => remote.useTeacher(code)
  await expect.poll(() => teacher()?.lost).toBe(0)
  expect((await remote.send({ type: 'clock', code, action: 'play' })).ok).toBe(true)
  for (let i = 1; i <= 3; i++) {
    const anonId = 'visitor-' + i
    expect((await remote.send({ type: 'join', code, anonId })).ok).toBe(true)
    expect((await remote.send({ type: 'tap', code, anonId, id: 'tap-' + i })).ok).toBe(true)
    await expect.poll(() => remote.useStudent(code, anonId)?.lastTap?.id).toBe('tap-' + i)
    await expect.poll(() => teacher()?.joined).toBe(i)
    await expect.poll(() => teacher()?.lostLabel).toBe(i < 3 ? 'A few' : '3')
    expect(teacher()?.alert).toBe(false)
    expect(JSON.stringify(teacher())).not.toContain('visitor-')
    expect(JSON.stringify(teacher())).not.toContain(key)
  }
  expect(new Set(sends.mock.contexts).size).toBe(4)
  for (const [line] of sends.mock.calls) {
    const msg = JSON.parse(String(line))
    expect(msg.cmd ?? {}).not.toHaveProperty('key')
    if (msg.anonId || msg.cmd?.anonId) expect(msg).not.toHaveProperty('key')
  }
  expect(await remote.send({ type: 'join', code: 'NONE', anonId: 'visitor-1' })).toMatchObject({
    ok: false, note: 'No class has the code NONE.',
  })
})

it('restores practice on day 21 after hosted expiry, without sending offline answers', async () => {
  await server.close()
  server = startServer(0, { hosted: true })
  vi.stubGlobal('window', { location: { search: `?server=ws://127.0.0.1:${server.port}` } })
  vi.resetModules()
  remote = (await import('../src/lib/remote')).remote
  const phone = await import('../src/lib/kept')
  const code = 'SAVE'
  const topic = 'Parity'
  const check = { question: 'Even?', options: ['1', '2'], answer: 1, why: ['Odd', 'A pair'] }
  const lecture = {
    ...SCENARIOS.LAB7.lecture, code, date: '2026-12-01', examDate: '2027-01-10',
    topics: [{ name: topic, start: 0, end: SCENARIOS.LAB7.lecture.length, slide: '', check }],
  }
  const now = Date.parse(lecture.date)
  const later = now + 21 * 86_400_000
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
  await remote.send({ type: 'create', code, lecture, simulate: false, students: 5 })
  await remote.send({ type: 'join', code, anonId })
  await remote.send({ type: 'tap', code, anonId, id: 'tap' })
  await expect.poll(() => phone.findKept(code)?.me).toBe(anonId)
  await remote.send({ type: 'undo', code, anonId, id: 'tap' })
  await expect.poll(() => phone.findKept(code)).toBeUndefined()
  await remote.send({ type: 'tap', code, anonId, id: 'tap-again' })
  await expect.poll(() => phone.findKept(code)?.taps).toMatchObject([{ id: 'tap-again' }])
  await remote.send({ type: 'clock', code, action: 'end' })
  const answer = { type: 'answer', topic, code, anonId } as const
  await remote.send({ ...answer, choice: 1 })
  await remote.send({ type: 'review', topic, code, anonId, answer: 'yes' })
  await expect.poll(() => phone.findKept(code)?.reviews.length).toBe(1)
  expect(phone.findKept(code)?.attempts).toHaveLength(1)
  remote.close()
  clock.mockReturnValue(later)
  vi.resetModules()
  remote = (await import('../src/lib/remote')).remote
  await expect.poll(() => remote.useStatus(code, anonId)).toBe('No class has the code SAVE.')
  const sends = vi.spyOn(WebSocket.prototype, 'send')
  const reloaded = await import('../src/lib/kept')
  const saved = reloaded.findKept(code)!
  const moment = () => reloaded.keptView(reloaded.findKept(code)!, later).moments[0]
  expect(moment()).toMatchObject({ due: true, attempts: 0 })
  expect(moment().check).not.toHaveProperty('answer')
  reloaded.practise(saved, { ...answer, choice: 0 }, later)
  expect(moment()).toMatchObject({ attempts: 1, lastCorrect: false, check })
  reloaded.practise(saved, { ...answer, choice: 1 }, later)
  expect(moment()).toMatchObject({ attempts: 2, lastCorrect: true })
  reloaded.practise(saved, { type: 'review', topic, code, anonId, answer: 'fuzzy' }, later)
  expect(moment()).toMatchObject({ due: false, nextDue: 23 })
  expect(sends).not.toHaveBeenCalled()
})

it('keeps saved teacher keys bound to the original server when a link changes the endpoint', async () => {
  const code = 'AB12'
  const lecture = { ...SCENARIOS.LAB7.lecture, code }
  expect((await remote.send({ type: 'create', code, lecture, simulate: false, students: 10 })).ok).toBe(true)
  remote.close()
  vi.stubGlobal('window', { location: { search: `?server=ws://127.0.0.1:${server.port}/other` } })
  vi.resetModules()
  remote = (await import('../src/lib/remote')).remote
  const sends = vi.spyOn(WebSocket.prototype, 'send')
  await expect.poll(() => remote.useStatus(code)).toBe('Enter the correct teacher key.')
  expect(JSON.parse(String(sends.mock.calls[0][0]))).not.toHaveProperty('key')
})
