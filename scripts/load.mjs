// A whole class tapping at once: node scripts/load.mjs [students] [server]
// Makes its own test class, so no other class on the server is touched. Every student is synthetic.
import { randomUUID } from 'node:crypto'
import { WebSocket } from 'ws'

const students = Number(process.argv[2] ?? 60)
const url = process.argv[3] ?? `ws://localhost:${process.env.PORT ?? 8787}`
// A hosted server only answers pages from its own site.
const origin = process.env.HUH_ORIGIN ?? 'https://kuheli7.github.io'
const BURST_MS = 3000

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const word = (n) => Array.from({ length: n }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('')
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
const share = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b)
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))])
}

function open(onView = () => {}) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, { origin })
    const waiting = new Map()
    let ref = 0
    socket.on('error', reject)
    socket.on('message', (data) => {
      const message = JSON.parse(data)
      if (message.kind !== 'result') return onView(message)
      waiting.get(message.ref)?.(message)
      waiting.delete(message.ref)
    })
    socket.on('open', () => resolve({
      watch: (request) => socket.send(JSON.stringify({ kind: 'watch', ...request })),
      send: (cmd, key) => new Promise((done) => {
        waiting.set(++ref, done)
        socket.send(JSON.stringify({ kind: 'command', ref, cmd, key }))
      }),
      close: () => socket.close(),
    }))
  })
}

const code = 'Z' + word(3)
const key = word(8)
let counted = 0
const teacher = await open(({ view }) => { if (view) counted = view.lost })
const lecture = {
  code, course: 'Load test', title: 'Synthetic', room: '', startHour: 9, length: 50, date: day(0), examDate: day(25),
  topics: [{ name: 'One', start: 0, end: 25, slide: '' }, { name: 'Two', start: 25, end: 50, slide: '' }],
}
const made = await teacher.send({ type: 'create', code, lecture, simulate: false, students }, key)
if (!made.ok) throw new Error('Could not make the class: ' + made.note)
teacher.watch({ role: 'teacher', code, key })
await teacher.send({ type: 'clock', code, action: 'play' }, key)

const room = []
while (room.length < students) {
  room.push(...await Promise.all(Array.from({ length: Math.min(20, students - room.length) }, async () => {
    const student = { id: randomUUID(), ...await open() }
    student.watch({ role: 'student', code, anonId: student.id })
    await student.send({ type: 'join', code, anonId: student.id })
    return student
  })))
}
await sleep(1500)

let refused = 0
const waits = await Promise.all(room.map(async (student) => {
  await sleep(Math.random() * BURST_MS)
  const start = performance.now()
  const result = await student.send({ type: 'tap', code, anonId: student.id, id: randomUUID() })
  if (!result.ok) refused++
  return performance.now() - start
}))
await sleep(1500)

console.log(`${students} students tapped within ${BURST_MS / 1000} s. Refused: ${refused}. The teacher's count: ${counted}.`)
console.log(`Confirmed: median ${share(waits, 0.5)} ms, 95% within ${share(waits, 0.95)} ms, slowest ${share(waits, 1)} ms.`)
await teacher.send({ type: 'clock', code, action: 'end' }, key)
for (const socket of [...room, teacher]) socket.close()
