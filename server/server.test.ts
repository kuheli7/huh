import { on, once } from 'node:events'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import type { Command, StudentView, TeacherView } from '../src/lib/engine'
import * as engine from '../src/lib/engine'
import { OFFICE_TYPES } from '../src/lib/lecture'
import { SCENARIOS } from '../src/lib/scenarios'

import { startServer } from './index'

const code = 'LAB7'
const key = 'AX23YZ89'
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
  | { kind: 'student'; code: string; anonId: string; view: StudentView | null; keepsake?: engine.Keepsake | null }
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
  async function command(cmd: Command, teacherKey?: string) {
    send({ kind: 'command', ref: ++ref, cmd, key: teacherKey })
    const result = await next('result')
    expect(result.ref).toBe(ref)
    return result
  }
  return { socket, send, next, command, seen }
}

async function student(anonId: string, code = 'LAB7') {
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
  // Whoever acts gets a fresh view straight after the reply, with everything that happened before it.
  expect((await teacher.command({ type: 'clock', code, action: 'pause' })).ok).toBe(true)
  await teacher.next('teacher')
  const impatient = await student('private-student-d')
  expect(await impatient.command({ type: 'clock', code, action: 'end' })).toMatchObject({ ok: false, note: 'not allowed for this watch' })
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
  const now = Date.now()
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
  const anonId = 'asked-student'
  const asked = await student(anonId)
  const other = await student('other-student')
  const teacher = await connect()
  teacher.send({ kind: 'watch', role: 'teacher', code })
  expect((await asked.command({ type: 'tap', code, anonId, id: 'tap-feedback' })).ok).toBe(true)
  expect((await teacher.command({ type: 'ack', code })).ok).toBe(true)
  const feedback = { type: 'better', code, anonId, answer: 'no' } as const
  expect((await asked.command(feedback)).ok).toBe(false)
  clock.mockReturnValue(now + SCENARIOS[code].msPerMinute)
  expect(await other.command(feedback)).toMatchObject({ ok: false, note: 'not allowed for this watch' })
  expect((await asked.command(feedback)).ok).toBe(true)
})

it('validates seek and speed payloads and applies them only for a teacher', async () => {
  const teacher = await connect()
  teacher.send({ kind: 'watch', role: 'teacher', code })
  await teacher.next('teacher')
  for (const fields of [
    { action: 'seek' }, { action: 'seek', minute: '30' }, { action: 'seek', minute: 23.5 },
    { action: 'seek', minute: 241 }, { action: 'seek', minute: 30, msPerMinute: 2000 },
    { action: 'speed' }, { action: 'speed', msPerMinute: 499 }, { action: 'speed', msPerMinute: 10001 },
    { action: 'speed', msPerMinute: '2000' }, { action: 'speed', msPerMinute: 2000, minute: 30 },
  ]) {
    teacher.send({ kind: 'command', ref: 42, cmd: { type: 'clock', code, ...fields } })
    expect(await teacher.next('result')).toMatchObject({ ok: false, note: 'invalid command' })
  }
  const anonId = 'visitor'
  const visitor = await student(anonId)
  await visitor.command({ type: 'tap', code, anonId, id: 'tap' })
  const jump = { type: 'clock', code, action: 'seek', minute: 30 } as const
  expect((await visitor.command(jump)).ok).toBe(false)
  expect((await teacher.command({ ...jump, minute: 41 })).ok).toBe(false)
  expect((await teacher.command({ type: 'clock', code, action: 'speed', msPerMinute: 8000 })).ok).toBe(true)
  expect((await teacher.command(jump)).ok).toBe(true)
  expect((await teacher.next('teacher')).view).toMatchObject({ minute: 30, msPerMinute: 8000 })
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

it('rejects invalid attachment metadata on the wire and sends only approved media to classmates', async () => {
  const code = 'DB4K'
  const anonId = 'author'
  const author = await student(anonId, code)
  const reader = await student('reader', code)
  await reader.command({ type: 'tap', code, id: 'tap', anonId: 'reader' })
  const teacher = await connect()
  teacher.send({ kind: 'watch', role: 'teacher', code })
  await teacher.command({ type: 'clock', action: 'end', code })
  const cmd = { type: 'explain', id: 'x-media', code, anonId, topic: 'Partial dependency', text: 'See' } as const
  const file = { kind: 'file', name: 'notes.txt', bytes: 10, mime: 'text/plain', id: 'notes-1' } as const
  for (const media of [
    [file, file, file, file], [{ ...file, kind: 'other' }], [{ ...file, bytes: 6 * 1024 ** 2 }],
    [{ ...file, src: 'https://example.org' }], [{ ...file, blob: {} }], [{ ...file, mime: 'text/html' }],
    [{ ...file, id: '../notes' }], [{ ...file, name: '<script>' }], [{ ...file, kind: 'audio', mime: 'audio/mpeg', seconds: 61 }],
    [{ ...file, name: 'notes.pptx', mime: OFFICE_TYPES.docx }],
  ]) {
    author.send({ kind: 'command', ref: 42, cmd: { ...cmd, media } })
    expect(await author.next('result')).toMatchObject({ ok: false, note: 'invalid command' })
  }
  expect((await author.command({ ...cmd, media: [file] })).ok).toBe(true)
  const row = async () => {
    for (;;) {
      const view = (await reader.next('student')).view!
      const match = view.moments[0]?.explanations.find((e) => e.id === cmd.id)
      if (match) return match
    }
  }
  expect(await row()).toMatchObject({ text: 'See', mediaPending: true })
  expect(JSON.stringify(reader.seen)).not.toContain(file.name)
  expect((await teacher.command({ type: 'check', code, id: cmd.id })).ok).toBe(true)
  expect((await row()).media).toEqual([file])
})

it('refuses a malformed suggested question on the wire, and accepts every demo speed and a jump back to the start', async () => {
  const code = 'DB4K'
  const anonId = 'suggester'
  const author = await student(anonId, code)
  const teacher = await connect()
  teacher.send({ kind: 'watch', role: 'teacher', code })
  await teacher.next('teacher')
  for (const msPerMinute of [500, 1000, 2000, 5000]) {
    expect((await teacher.command({ type: 'clock', action: 'speed', msPerMinute, code })).ok).toBe(true)
  }
  expect((await teacher.command({ type: 'clock', action: 'seek', minute: 0, code })).ok).toBe(true)
  author.send({ kind: 'command', ref: 44, cmd: { type: 'private', code, anonId, id: 'tap', on: 'yes' } })
  expect(await author.next('result')).toMatchObject({ ok: false, note: 'invalid command' })
  const check = { question: 'Which one?', options: ['This', 'That'], answer: 0 }
  const cmd = { type: 'explain', id: 'x-check', code, anonId, topic: 'Partial dependency', text: 'Only part of the key' } as const
  for (const bad of [[check], { ...check, answer: 2 }, { ...check, options: ['This', 'This'] }, { ...check, question: '' }]) {
    author.send({ kind: 'command', ref: 43, cmd: { ...cmd, check: bad } })
    expect(await author.next('result')).toMatchObject({ ok: false, note: 'invalid command' })
  }
})

it('raises the teacher count when a student taps and relays reducer refusals', async () => {
  const code = 'ZERO'
  const teacher = await connect()
  const lecture = { ...SCENARIOS.LAB7.lecture, code }
  expect((await teacher.command({ type: 'create', code, lecture, simulate: false, students: 12 }, key)).ok).toBe(true)
  const anonId = 'test-student'
  const s = await student(anonId, code)
  teacher.send({ kind: 'watch', role: 'teacher', code, key })
  const before = (await teacher.next('teacher')).view!
  expect(before).toMatchObject({ minute: 0, lost: 0 })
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
  expect((await client.command(create, key)).ok).toBe(true)
  client.send({ kind: 'watch', role: 'teacher', code: lecture.code, key })
  expect((await client.next('teacher')).view?.lecture).toEqual(lecture)
})

it('validates teacher questions on the wire and keeps the answer key out of public topics', async () => {
  const teacher = await connect()
  const code = 'TEST'
  const check = { question: 'Which is even?', options: ['3', '4'], answer: 1 }
  const topic = { name: 'Numbers', start: 0, end: 40, slide: '', check }
  const lecture = { ...SCENARIOS.LAB7.lecture, code, topics: [topic] }
  const create = { type: 'create', code, lecture, simulate: false, students: 10 } as const
  for (const invalid of [null, { answer: [0, 1] }, { options: ['3'] }, { options: ['<b>3</b>', '4'] },
    { why: ['', 4] }, { question: 'x'.repeat(241) }, { extra: 'unexpected' }]) {
    const bad = { ...topic, check: invalid && { ...check, ...invalid } }
    teacher.send({ kind: 'command', ref: 5, cmd: { ...create, lecture: { ...lecture, topics: [bad] } } })
    expect(await teacher.next('result')).toMatchObject({ ok: false, note: 'invalid command' })
  }
  expect((await teacher.command(create, key)).ok).toBe(true)
  const s = await student('visitor', code)
  await s.next('student')
  expect((await s.command({ type: 'tap', code, anonId: 'visitor', id: 'one' })).ok).toBe(true)
  const before = (await s.next('student')).view!
  expect(before.lecture.topics[0]).not.toHaveProperty('check')
  expect(before.moments[0].check).toEqual({ question: check.question, options: check.options })
  expect(await s.command({ type: 'answer', code, anonId: 'visitor', topic: topic.name, choice: 1 })).toMatchObject({ correct: true })
})

it('validates key ideas and each question in a list before accepting a lecture', async () => {
  const teacher = await connect()
  const code = 'IDEA'
  const check = { question: 'Which is even?', options: ['3', '4'], answer: 1 }
  const topic = { name: 'Numbers', start: 0, end: 40, slide: 'Even numbers divide by two.', check: [check, check, check] }
  const lecture = { ...SCENARIOS.LAB7.lecture, code, topics: [topic] }
  const create = { type: 'create', code, lecture, simulate: false, students: 10 } as const
  for (const invalid of [
    { slide: 'x'.repeat(161) }, { slide: 'a\nb' }, { slide: '<b>idea</b>' },
    { check: [] }, { check: [...topic.check, check] }, { check: [check, [check]] }, { check: [check, null] },
  ]) {
    const cmd = { ...create, lecture: { ...lecture, topics: [{ ...topic, ...invalid }] } }
    teacher.send({ kind: 'command', ref: 5, cmd })
    expect(await teacher.next('result')).toMatchObject({ ok: false, note: 'invalid command' })
  }
  expect((await teacher.command(create, key)).ok).toBe(true)
})

it('allows a full lecture of questions to exceed 4 KiB', async () => {
  const teacher = await connect()
  const code = 'MANY'
  const topics = Array.from({ length: 12 }, (_, i) => ({
    name: 'Topic ' + i, start: i * 5, end: i * 5 + 5, slide: '',
    check: { question: 'q'.repeat(240), options: ['A', 'B', 'C'], answer: 0, why: ['w'.repeat(160), '', ''] },
  }))
  const lecture = { ...SCENARIOS.LAB7.lecture, code, topics, length: 60 }
  expect((await teacher.command({ type: 'create', code, lecture, simulate: false, students: 10 }, key)).ok).toBe(true)
})

it('limits messages per socket and rejects ordinary frames above 4 KiB', async () => {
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

function createRoom(code: string): Command {
  return { type: 'create', code, lecture: { ...SCENARIOS.LAB7.lecture, code }, simulate: false, students: 12 }
}

it('sends the keepsake from the first tap, and moderation changes, only to the student who tapped', async () => {
  const code = 'SAVE'
  const t = await connect()
  await t.command(createRoom(code), key)
  t.send({ kind: 'watch', role: 'teacher', code, key })
  const s = await student('reader', code)
  const a = await student('writer', code)
  await s.command({ type: 'tap', code, anonId: 'reader', id: 'tap' })
  expect((await s.next('student')).keepsake?.taps).toMatchObject([{ id: 'tap' }])
  await t.command({ type: 'clock', code, action: 'end' }, key)
  const ended = await s.next('student')
  expect(ended.keepsake?.explanations).toEqual([])
  const topic = ended.view!.moments[0].topic.name
  const id = 'response'
  await a.command({ type: 'explain', code, id, anonId: 'writer', topic, text: 'A new explanation' })
  expect((await s.next('student')).keepsake?.explanations).toMatchObject([{ id, checked: false }])
  await t.command({ type: 'check', code, id }, key)
  expect((await s.next('student')).keepsake?.explanations).toMatchObject([{ id, checked: true }])
  await t.command({ type: 'hide', code, id }, key)
  const hidden = await s.next('student')
  expect(hidden.keepsake?.explanations).toEqual([])
  expect(JSON.stringify(hidden)).not.toContain('A new explanation')
  await t.next('teacher')
  await a.next('student')
  expect(JSON.stringify(t.seen)).not.toContain('keepsake')
  expect(JSON.stringify(a.seen)).not.toContain('"keepsake":{')
})

it('keeps teacher keys outside commands, engine state, both views and logs', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const reducer = vi.spyOn(engine, 'reduce')
  const teacher = await connect()
  const code = 'X987'
  const create = createRoom(code)
  const watch = { kind: 'watch', role: 'teacher', code }
  const play = { type: 'clock', code, action: 'play' } as const
  for (const bad of [undefined, '01234567', 'TOOSHORT', 'ABCD']) {
    expect(await teacher.command(create, bad)).toMatchObject({ ok: false, note: expect.stringContaining('teacher key') })
  }
  expect((await teacher.command(create, key)).ok).toBe(true)
  expect(await teacher.command(create, 'ZZZZZZZZ')).toMatchObject({ ok: false, note: 'code already in use' })
  teacher.send({ ...watch, key })
  expect((await teacher.next('teacher')).view?.code).toBe(code)
  expect((await teacher.command(play, key)).ok).toBe(true)
  const s = await student('student-one', code)
  await s.next('student')
  const other = await connect()
  const closed = once(other.socket, 'close')
  for (const bad of [undefined, 'ZZZZZZZZ']) {
    other.send({ ...watch, key: bad })
    expect(await other.next('teacher')).toMatchObject({ view: null, note: expect.stringContaining('teacher key') })
    expect(await other.command(play, bad)).toMatchObject({ ok: false, note: expect.stringContaining('teacher key') })
  }
  other.send({ ...watch, key: 'ZZZZZZZZ' })
  expect((await closed)[0]).toBe(1008)
  expect((await teacher.command(play)).ok).toBe(false)
  expect(JSON.stringify([teacher.seen, s.seen, other.seen, log.mock.calls, reducer.mock.calls, reducer.mock.results])).not.toContain(key)
  expect(reducer).toHaveBeenCalled()
})

it('checks origins on upgrade and serves an ordinary health check', async () => {
  await server.close()
  server = startServer(0, { origins: 'https://first.test, https://allowed.test' })
  const host = '127.0.0.1:' + server.port
  const response = await fetch('http://' + host + '/')
  expect(response.status).toBe(200)
  expect(await response.text()).toBe('Huh server')
  for (const origin of [undefined, 'https://allowed.test.bad']) {
    const socket = new WebSocket('ws://' + host, { origin })
    expect(String((await once(socket, 'error'))[0])).toContain('403')
  }
  const socket = new WebSocket('ws://' + host, { origin: 'https://allowed.test' })
  await once(socket, 'open')
  socket.close()
})

it('keeps every built-in demo off the hosted server', async () => {
  await server.close()
  server = startServer(0, { hosted: true })
  const teacher = await connect()
  const s = await connect()
  for (const code of Object.keys(SCENARIOS)) {
    teacher.send({ kind: 'watch', role: 'teacher', code })
    expect((await teacher.next('teacher')).view).toBeNull()
    s.send({ kind: 'watch', role: 'student', code, anonId: 'test' })
    expect((await s.next('student')).view).toBeNull()
    expect((await s.command({ type: 'join', code, anonId: 'test' })).ok).toBe(false)
    expect(await teacher.command(createRoom(code), key)).toMatchObject({ ok: false, note: 'code already in use' })
  }
})

it('expires the room and its watches a day after the last activity, even when the code is reused', async () => {
  await server.close()
  server = startServer(0, { hosted: true })
  const now = Date.now()
  const hour = 3600000
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
  const t = await connect()
  const code = 'TEST'
  const watch = { kind: 'watch', role: 'teacher', code, key }
  t.send(watch)
  expect((await t.next('teacher')).view).toBeNull()
  expect((await t.command(createRoom(code), key)).ok).toBe(true)
  const play = { type: 'clock', code, action: 'play' } as const
  expect((await t.command(play, key)).ok).toBe(false)
  expect(t.seen.filter((m) => m.kind === 'teacher')).toHaveLength(1)
  await student('visitor', code)
  clock.mockReturnValue(now + 23 * hour)
  t.send(watch)
  expect((await t.next('teacher')).view?.joined).toBe(1)
  clock.mockReturnValue(now + 46 * hour)
  expect((await t.command(play, key)).ok).toBe(true)
  clock.mockReturnValue(now + 70 * hour)
  const replacement = 'ABCDEFGH'
  expect((await t.command(createRoom(code), replacement)).ok).toBe(true)
  expect(t.seen.filter((m) => m.kind === 'teacher').at(-1)?.view).toBeNull()
  expect((await t.command(play, replacement)).ok).toBe(false)
  t.send(watch)
  expect((await t.next('teacher')).view).toBeNull()
  t.send({ ...watch, key: replacement })
  expect((await t.next('teacher')).view).toMatchObject({ joined: 0, running: false })
})

it('caps hosted classes at 200 without masking a duplicate code', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await server.close()
  server = startServer(0, { hosted: true })
  for (let n = 0; n < 200; n += 20) {
    const t = await connect()
    for (let i = 0; i < 20; i++) {
      expect((await t.command(createRoom(String(1000 + n + i)), key)).ok).toBe(true)
    }
    t.socket.close()
  }
  const t = await connect()
  expect(await t.command(createRoom('TEST'), key)).toMatchObject({ ok: false, note: expect.stringContaining('full') })
  expect(await t.command(createRoom('1000'), key)).toMatchObject({ ok: false, note: 'code already in use' })
})
