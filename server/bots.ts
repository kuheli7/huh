import { randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'
import { WebSocket } from 'ws'
import type { Command, StudentView } from '../src/lib/engine'
import { REASONS } from '../src/lib/lecture'
import { DEFAULT_CODE } from '../src/lib/scenarios'
import { rng } from '../src/lib/sim'

const { values } = parseArgs({
  options: {
    students: { type: 'string', default: '30' },
    code: { type: 'string', default: DEFAULT_CODE },
    seconds: { type: 'string', default: '10' },
  },
})
const count = Number(values.students)
const seconds = Number(values.seconds)
const code = values.code.toUpperCase()
if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(seconds) || seconds <= 0 || !/^[A-Z0-9]{4}$/.test(code)) {
  throw new Error('Use --students 30 --code DB4K --seconds 10')
}

const url = `ws://localhost:${process.env.PORT ?? 8787}`
const samples: number[] = []
const sockets = new Set<WebSocket>()
let joined = 0
let taps = 0
let refused = 0
let running = true

type Message =
  | { kind: 'student'; view: StudentView | null }
  | { kind: 'result'; ref: number; ok: boolean; note: string }

function connectStudent(index: number) {
  const socket = new WebSocket(url)
  sockets.add(socket)
  const anonId = randomUUID()
  const random = rng(20261228 + index)
  const pending = new Map<number, { start: number; cmd: Command }>()
  let ref = 0
  let lastMinute = -1

  function send(cmd: Command) {
    const line = JSON.stringify({ kind: 'command', ref: ++ref, cmd })
    pending.set(ref, { start: performance.now(), cmd })
    socket.send(line)
  }

  socket.on('open', () => {
    socket.send(JSON.stringify({ kind: 'watch', role: 'student', code, anonId }))
    send({ type: 'join', code, anonId })
  })
  socket.on('message', (data) => {
    const msg = JSON.parse(data.toString()) as Message
    if (msg.kind === 'student') {
      const v = msg.view
      // One independent draw per lecture minute, regardless of how many other students tap.
      if (!running || !v?.isJoined || v.over || lastMinute === v.minute) return
      lastMinute = v.minute
      if (!v.coolingDown && random() < 0.2) send({ type: 'tap', code, anonId, id: randomUUID() })
      return
    }

    const request = pending.get(msg.ref)
    if (!request) return
    pending.delete(msg.ref)
    samples.push(performance.now() - request.start)
    const { cmd } = request
    if (!msg.ok) {
      if (++refused === 1) console.warn(msg.note)
    } else if (cmd.type === 'join') {
      joined++
    } else if (cmd.type === 'tap') {
      taps++
      const reason = REASONS[Math.floor(random() * REASONS.length)]
      send({ type: 'reason', code, anonId, id: cmd.id, reason })
    }
    if (!running && !pending.size) socket.close()
  })
  socket.on('error', (error) => {
    if (!process.exitCode) console.error(`Could not reach ${url}. ${error.message}`)
    process.exitCode = 1
  })
  socket.on('close', () => {
    sockets.delete(socket)
    if (running || pending.size) process.exitCode = 1
    if (!sockets.size) report()
  })
  return () => {
    if (!pending.size && socket.readyState === WebSocket.OPEN) socket.close()
  }
}

function report() {
  clearTimeout(timer)
  if (joined !== count || refused) process.exitCode = 1
  console.log(`Demo ${code} · ${joined}/${count} joined · ${taps} taps · ${refused} refused`)
  const n = samples.length
  if (!n) return
  samples.sort((a, b) => a - b)
  const median = (samples[Math.floor((n - 1) / 2)] + samples[Math.floor(n / 2)]) / 2
  const p95 = samples[Math.ceil(n * 0.95) - 1]
  console.log(`${n} round trips · median ${median.toFixed(2)} ms · p95 ${p95.toFixed(2)} ms`)
}

const finish = Array.from({ length: count }, (_, i) => connectStudent(i))
function stop() {
  running = false
  for (const drain of finish) drain()
  setTimeout(() => {
    for (const socket of sockets) socket.terminate()
  }, 3000).unref()
}
const timer = setTimeout(stop, seconds * 1000)
process.once('SIGINT', stop)
