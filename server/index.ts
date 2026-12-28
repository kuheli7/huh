import { createHmac, randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import {
  currentMinute,
  initialEngine,
  reduce,
  scenarioFor,
  studentView,
  teacherView,
  TEACHER_COMMANDS,
  type Command,
  type Result,
  MAX_LIMIT,
} from '../src/lib/engine'
import { PRIVACY_FLOOR, REASONS, validCheck, validMedia, validSlide } from '../src/lib/lecture'

type Watch = { role: 'teacher'; code: string } | { role: 'student'; code: string; anonId: string }
type Fields = Record<string, unknown>
const object = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v)
const string = (v: unknown): v is string => typeof v === 'string'
const id = (v: unknown): v is string => string(v) && /^[a-z0-9-]{3,40}$/i.test(v)
const code = (v: unknown): v is string => string(v) && /^[a-z0-9]{4}$/i.test(v)
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

// Reject extra fields too. In particular, the engine forwards lecture and topic objects to viewers.
function only(fields: Fields, ...keys: string[]) {
  return Object.keys(fields).every((key) => keys.includes(key))
}

function validLecture(v: unknown) {
  if (!object(v) || !only(v, 'code', 'course', 'title', 'room', 'startHour', 'startMin', 'length', 'date', 'examDate', 'topics')) return false
  if (!code(v.code) || !string(v.course) || !string(v.title) || !string(v.room)) return false
  if (!integer(v.startHour, 0, 23) || (v.startMin !== undefined && !integer(v.startMin, 0, 59))) return false
  if (!string(v.date) || !string(v.examDate) || !(Date.parse(v.date) <= Date.parse(v.examDate))) return false
  if (!integer(v.length, 5, 240) || !Array.isArray(v.topics)) return false
  let end = 0
  for (const t of v.topics) {
    if (!object(t) || !only(t, 'name', 'slide', 'start', 'end', 'check') || !string(t.name) || !validSlide(t.slide)) return false
    if (t.check !== undefined && !validCheck(t.check)) return false
    // The engine uses topic names as keys in plain objects.
    if (Object.hasOwn(Object.prototype, t.name) || t.start !== end || !integer(t.end, end + 1, v.length)) return false
    end = t.end
  }
  return end === v.length
}

function validCommand(c: unknown): c is Command {
  if (!object(c) || !code(c.code)) return false
  const fields = (...keys: string[]) => only(c, 'type', 'code', ...keys)
  const student = (...keys: string[]) => id(c.anonId) && fields('anonId', ...keys)
  switch (c.type) {
    case 'join':
      return student()
    case 'tap':
      return student('id', 'private') && id(c.id) && (c.private === undefined || c.private === true)
    case 'undo':
    case 'helped':
      return student('id') && id(c.id)
    case 'private':
      return student('id', 'on') && id(c.id) && typeof c.on === 'boolean'
    case 'reason':
      return student('id', 'reason') && id(c.id) && REASONS.some((r) => r === c.reason)
    case 'explain':
      return student('id', 'topic', 'text', 'media', 'check') && id(c.id) && string(c.topic) && string(c.text) &&
        (c.media === undefined || validMedia(c.media)) &&
        (c.check === undefined || (!Array.isArray(c.check) && validCheck(c.check)))
    case 'better':
      return student('answer') && (c.answer === 'yes' || c.answer === 'no')
    case 'answer':
      return student('topic', 'choice') && string(c.topic) && integer(c.choice, 0, Number.MAX_SAFE_INTEGER)
    case 'review':
      return student('topic', 'answer') && string(c.topic) && (c.answer === 'yes' || c.answer === 'fuzzy')
    case 'clock':
      if (c.action === 'seek') return fields('action', 'minute') && integer(c.minute, 0, 240)
      if (c.action === 'speed') return fields('action', 'msPerMinute') && integer(c.msPerMinute, 500, 10000)
      return fields('action') && (c.action === 'play' || c.action === 'pause' || c.action === 'end')
    case 'day':
      return fields('day') && Number.isFinite(c.day)
    case 'mark':
      return fields('topic') && string(c.topic)
    case 'check':
    case 'hide':
      return fields('id') && id(c.id)
    case 'limit':
      return fields('students') && (c.students === null || integer(c.students, PRIVACY_FLOOR, MAX_LIMIT))
    case 'teach':
      return fields('id', 'topic', 'text') && id(c.id) && string(c.topic) && string(c.text)
    case 'restart':
    case 'recap':
    case 'ack':
    case 'nextTopic':
      return fields()
    case 'create':
      return fields('lecture', 'simulate', 'students') && validLecture(c.lecture) &&
        typeof c.simulate === 'boolean' && Number.isFinite(c.students)
    default:
      return false
  }
}

function parseWatch(msg: Fields): Watch | undefined {
  if (!code(msg.code)) return
  if (msg.role === 'teacher' && only(msg, 'kind', 'role', 'code')) return { role: 'teacher', code: msg.code }
  if (msg.role === 'student' && id(msg.anonId) && only(msg, 'kind', 'role', 'code', 'anonId')) {
    return { role: 'student', code: msg.code, anonId: msg.anonId }
  }
}

function authorized(cmd: Command, watch: Watch | undefined, identity: Watch | undefined) {
  // Creation precedes the first watch of a new room and is outside TEACHER_COMMANDS.
  if (cmd.type === 'create') return identity?.role !== 'student'
  if (TEACHER_COMMANDS.has(cmd.type)) return watch?.role === 'teacher'
  return watch?.role === 'student' && 'anonId' in cmd && cmd.anonId === watch.anonId
}

const MESSAGE_LIMIT = 4096

// Only validated key ideas and checks get extra space beyond the ordinary frame limit.
function fitsWithTopicContent(msg: unknown, bytes: number) {
  if (!object(msg) || msg.kind !== 'command' || !validCommand(msg.cmd) || msg.cmd.type !== 'create') return false
  for (const topic of msg.cmd.lecture.topics) {
    bytes -= Buffer.byteLength(JSON.stringify(topic.slide))
    if (topic.check) bytes -= Buffer.byteLength(JSON.stringify(topic.check))
  }
  return bytes <= MESSAGE_LIMIT
}

export function startServer(port: number) {
  const server = new WebSocketServer({ port, maxPayload: 64 * 1024 })
  const watches = new Map<WebSocket, Map<string, Watch>>()
  const logKey = randomBytes(32)
  let state = initialEngine()

  function apply(cmd: Command, now: number): Result {
    // At the end of class there is no current topic for the reducer to advance from.
    if (cmd.type === 'nextTopic' && teacherView(state, cmd.code, now)?.over) {
      return { state, ok: false, note: 'the lecture is over' }
    }
    return reduce(state, cmd, now)
  }

  function log(now: number, cmd: Command | undefined, identity: Watch | undefined, ok: boolean, note: string) {
    const anonId = identity?.role === 'student' ? identity.anonId : cmd && 'anonId' in cmd ? cmd.anonId : undefined
    const who = anonId ? '#' + createHmac('sha256', logKey).update(anonId).digest('hex').slice(0, 10) : 'teacher'
    console.log(new Date(now).toISOString(), cmd?.code ?? '-', cmd?.type ?? 'invalid', ok ? 'ok' : 'refused', JSON.stringify(note), who)
  }

  function push(socket: WebSocket, watch: Watch, now: number) {
    if (socket.readyState !== WebSocket.OPEN) return
    const { code } = watch
    const msg = watch.role === 'teacher'
      ? { kind: 'teacher', code, view: teacherView(state, code, now) }
      : { kind: 'student', code, anonId: watch.anonId, view: studentView(state, code, watch.anonId, now) }
    socket.send(JSON.stringify(msg))
  }

  // Send the final "over" view even when the last running clock reaches its end between ticks.
  let ticking = false
  function broadcast(now: number) {
    for (const [socket, rooms] of watches) {
      for (const watch of rooms.values()) push(socket, watch, now)
    }
    ticking = Object.entries(state.rooms).some(([key, { clock }]) => {
      if (!clock.running) return false
      const length = scenarioFor(state, key)!.lecture.length
      return currentMinute(clock, now, length) < length
    })
  }
  const timer = setInterval(() => {
    if (ticking) broadcast(Date.now())
  }, 1000)

  server.on('connection', (socket) => {
    const rooms = new Map<string, Watch>()
    watches.set(socket, rooms)
    let identity: Watch | undefined
    const arrivals: number[] = []
    socket.on('close', () => watches.delete(socket))
    // ws closes oversized or invalid frames with the appropriate protocol close code.
    socket.on('error', () => watches.delete(socket))
    socket.on('message', (data, binary) => {
      if (socket.readyState !== WebSocket.OPEN) return
      const now = Date.now()
      while (arrivals.length && arrivals[0] <= now - 1000) arrivals.shift()
      if (arrivals.length >= 20) {
        socket.close(1008, 'Too many messages')
        return
      }
      arrivals.push(now)
      const bytes = Array.isArray(data) ? data.reduce((sum, part) => sum + part.length, 0) : data.byteLength
      const large = bytes > MESSAGE_LIMIT
      if (binary) {
        if (large) socket.close(1009)
        return
      }
      let msg: unknown
      try {
        msg = JSON.parse(data.toString())
      } catch {
        if (large) socket.close(1009)
        return
      }
      if (large && !fitsWithTopicContent(msg, bytes)) {
        socket.close(1009)
        return
      }
      if (!object(msg)) return
      if (msg.kind === 'watch') {
        const watch = parseWatch(msg)
        if (!watch) return
        // Repeated watches may add rooms, but cannot switch role or anonymous identity.
        if (identity && identity.role !== watch.role) return
        if (identity?.role === 'student' && watch.role === 'student' && identity.anonId !== watch.anonId) return
        identity = watch
        rooms.set(watch.code.toUpperCase(), watch)
        push(socket, watch, now)
        return
      }
      if (msg.kind !== 'command' || !Number.isSafeInteger(msg.ref) || !only(msg, 'kind', 'ref', 'cmd')) return
      const { ref, cmd } = msg
      if (!validCommand(cmd)) {
        log(now, undefined, identity, false, 'invalid command')
        socket.send(JSON.stringify({ kind: 'result', ref, ok: false, note: 'invalid command' }))
        return
      }

      const watch = rooms.get(cmd.code.toUpperCase())
      const result: Result = authorized(cmd, watch, identity)
        ? apply(cmd, now)
        : { state, ok: false, note: 'not allowed for this watch' }
      const { ok, note, correct } = result
      log(now, cmd, identity, ok, note)
      socket.send(JSON.stringify({ kind: 'result', ref, ok, note, correct }))
      if (state !== result.state) {
        state = result.state
        broadcast(now)
      }
    })
  })

  return {
    get port() {
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Server is not listening')
      return address.port
    },
    close() {
      clearInterval(timer)
      for (const socket of server.clients) socket.terminate()
      return new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = startServer(Number(process.env.PORT ?? 8787))
  console.log(`Listening on ws://localhost:${server.port}`)
}
