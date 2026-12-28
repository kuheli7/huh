import { on, once } from 'node:events'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import type { Command, StudentView, TeacherView } from '../src/lib/engine'
import { SCENARIOS } from '../src/lib/scenarios'

// The lab starts at zero lost, so one tap moves the teacher's count from 0 to "a few".
const code = 'LAB7'
import { startServer } from './index'

let server: ReturnType<typeof startServer>
beforeEach(() => {
  server = startServer(0)
})
afterEach(async () => {
  vi.restoreAllMocks()
  await server.close()
})

type Message =
  | { kind: 'teacher'; code: string; view: TeacherView | null }
  | { kind: 'student'; code: string; anonId: string; view: StudentView | null }
  | { kind: 'result'; ref: number; ok: boolean; note: string; correct?: boolean }

async function connect() {
  const socket = new WebSocket(`ws://localhost:${server.port}`)
  await once(socket, 'open')
  // Queue every frame, including pushes that arrive before the test awaits them.
  const frames = on(socket, 'message', { close: ['close'] })
  const seen: Message[] = []
  let ref = 0
  const send = (msg: unknown) => socket.send(JSON.stringify(msg))
  async function next<K extends Message['kind']>(kind: K) {
    for (;;) {
      const frame = await frames.next()
      if (frame.done) throw new Error('Socket closed')
      const msg = JSON.parse(frame.value[0].toString()) as Message
      seen.push(msg)
      if (msg.kind === kind) return msg as Extract<Message, { kind: K }>
    }
  }
  async function command(cmd: Command) {
    send({ kind: 'command', ref: ++ref, cmd })
    const result = await next('result')
    expect(result.ref).toBe(ref)
    return result
  }
  return { socket, send, next, command, seen }
}

async function student(anonId: string) {
  const client = await connect()
  client.send({ kind: 'watch', role: 'student', code, anonId })
  expect((await client.next('student')).view?.me).toBe(anonId)
  expect((await client.command({ type: 'join', code, anonId })).ok).toBe(true)
  return client
}

it('keeps every student identity out of the entire teacher stream', async () => {
  const teacher = await connect()
  teacher.send({ kind: 'watch', role: 'teacher', code })
  await teacher.next('teacher')
  const ids = ['private-student-a', 'private-student-b', 'private-student-c']
  for (const anonId of ids) {
    const s = await student(anonId)
    expect((await s.command({ type: 'tap', code, anonId, id: 'tap-' + anonId })).ok).toBe(true)
  }
  // A reply on the teacher's socket is ordered after all preceding views.
  expect((await teacher.command({ type: 'clock', code, action: 'pause' })).ok).toBe(true)
  const stream = JSON.stringify(teacher.seen)
  for (const id of ids) expect(stream).not.toContain(id)
  expect(stream).not.toContain('anonId')
  expect(teacher.seen).toContainEqual(expect.objectContaining({ kind: 'teacher', view: expect.objectContaining({ joined: ids.length }) }))
})

it('binds role, room and student identity even after another watch request', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const s = await student('original')
  s.send({ kind: 'watch', role: 'teacher', code })
  s.send({ kind: 'watch', role: 'student', code, anonId: 'someone-else' })
  expect((await s.command({ type: 'restart', code })).ok).toBe(false)
  expect((await s.command({ type: 'join', code, anonId: 'someone-else' })).ok).toBe(false)
  expect((await s.command({ type: 'join', code: 'DB4K', anonId: 'original' })).ok).toBe(false)
  expect((await s.command({ type: 'tap', code, anonId: 'original', id: 'my-tap' })).ok).toBe(true)
  expect(log).toHaveBeenCalledTimes(5)
  const tags = log.mock.calls.map((line) => line.at(-1))
  expect(tags[0]).toMatch(/^#[a-f0-9]{10}$/)
  expect(new Set(tags).size).toBe(1)
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/original|someone-else/)
})

it('refuses better from a different student socket without consuming the open question', async () => {
  const anonId = 'asked-student'
  const asked = await student(anonId)
  const other = await student('other-student')
  const teacher = await connect()
  teacher.send({ kind: 'watch', role: 'teacher', code })
  expect((await asked.command({ type: 'tap', code, anonId, id: 'tap-feedback' })).ok).toBe(true)
  expect((await teacher.command({ type: 'ack', code })).ok).toBe(true)
  const feedback = { type: 'better', code, anonId, answer: 'no' } as const
  expect(await other.command(feedback)).toMatchObject({ ok: false, note: 'not allowed for this watch' })
  expect((await asked.command(feedback)).ok).toBe(true)
})

it('rejects malformed feedback and check answers before running the reducer', async () => {
  const anonId = 'test-student'
  const s = await student(anonId)
  const answer = { type: 'answer', topic: "Banker's algorithm", choice: 0 }
  for (const cmd of [
    { type: 'better', answer: 'fuzzy' },
    { ...answer, topic: 42 },
    { ...answer, choice: -1 },
    { ...answer, choice: 0.5 },
    { ...answer, correct: true },
  ]) {
    s.send({ kind: 'command', ref: 10, cmd: { ...cmd, code, anonId } })
    expect(await s.next('result')).toMatchObject({ ref: 10, ok: false, note: 'invalid command' })
  }
})

it('raises the teacher count when a student taps and relays reducer refusals', async () => {
  const anonId = 'test-student'
  const s = await student(anonId)
  const teacher = await connect()
  teacher.send({ kind: 'watch', role: 'teacher', code })
  const before = (await teacher.next('teacher')).view!
  expect((await s.command({ type: 'tap', code, anonId, id: 'tap-one' })).ok).toBe(true)
  let after = (await teacher.next('teacher')).view!
  while (after.lost === before.lost) after = (await teacher.next('teacher')).view!
  expect(after.lost).toBe(before.lost + 1)
  expect(after.lostLabel).toBe('A few')
  expect(await s.command({ type: 'tap', code, anonId, id: 'tap-two' })).toMatchObject({
    ok: false, note: 'already counted in this 2-minute window',
  })
})

it('pushes another view while the clock is running without further commands', async () => {
  const teacher = await connect()
  teacher.send({ kind: 'watch', role: 'teacher', code })
  expect((await teacher.next('teacher')).view?.running).toBe(false)
  expect((await teacher.command({ type: 'clock', action: 'play', code })).ok).toBe(true)
  expect((await teacher.next('teacher')).view?.running).toBe(true)
  expect((await teacher.next('teacher')).view?.running).toBe(true)
})

it('refuses to advance an ended lecture and keeps the connection usable', async () => {
  const teacher = await connect()
  teacher.send({ kind: 'watch', role: 'teacher', code })
  expect((await teacher.command({ type: 'clock', code, action: 'end' })).ok).toBe(true)
  expect(await teacher.command({ type: 'nextTopic', code })).toMatchObject({ ok: false, note: 'the lecture is over' })
  expect((await teacher.command({ type: 'restart', code })).ok).toBe(true)
})

it('ignores garbage and validates nested lecture data before creating a room', async () => {
  const client = await connect()
  client.socket.send('{')
  client.send(null)
  client.send({ kind: 'watch', role: 'student', code, anonId: 10 })
  expect((await client.command({ type: 'restart', code })).ok).toBe(false)
  const lecture = { ...SCENARIOS[code].lecture, code: 'TEST' }
  const create = { type: 'create', code: lecture.code, lecture, simulate: false, students: 10 } as const
  client.send({ kind: 'command', ref: 10, cmd: { ...create, lecture: { ...lecture, topics: [null] } } })
  expect(await client.next('result')).toMatchObject({ ref: 10, ok: false })
  client.send({ kind: 'watch', role: 'teacher', code: lecture.code })
  expect((await client.next('teacher')).view).toBeNull()
  expect((await client.command(create)).ok).toBe(true)
  expect((await client.next('teacher')).view?.lecture).toEqual(lecture)
})

it('limits messages per socket and rejects frames above 4 KiB', async () => {
  const spam = await connect()
  const large = await connect()
  const spamClosed = once(spam.socket, 'close')
  const largeClosed = once(large.socket, 'close')
  for (let i = 0; i < 21; i++) spam.send(null)
  large.socket.send('x'.repeat(4097))
  expect((await spamClosed)[0]).toBe(1008)
  expect((await largeClosed)[0]).toBe(1009)
  await student('still-works')
})
