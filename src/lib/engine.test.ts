import { describe, expect, it, vi } from 'vitest'
import {
  freshRoom,
  fromKeepsake,
  initialEngine,
  keepsakeFor,
  reduce,
  studentView,
  teacherView,
  type Command,
  type EngineState,
} from './engine'
import { EXAMPLE } from './example'
import { ASIDE, OFFICE_TYPES, alertMinutes, clockLabel, isClear, lostIn, nextDue, questionsFor, topicMoments, validCheck, validSlide, type Media, type Review } from './lecture'
import { prepareFile, recordVoice } from './media'
import { QUIET_CODE, SCENARIOS } from './scenarios'

const ME = 'v-me1'
const T0 = 1_000_000
const DB = SCENARIOS.DB4K
const MS = DB.msPerMinute

function run(cmds: [Command, number][], s: EngineState = initialEngine()): EngineState {
  for (const [c, t] of cmds) s = reduce(s, c, t).state
  return s
}

/** The visitor taps as soon as they join at 10:23. */
function demoWithTap(): { s: EngineState; now: number } {
  const now = T0
  const s = run([
    [{ type: 'join', code: 'DB4K', anonId: ME }, T0],
    [{ type: 'tap', code: 'DB4K', anonId: ME, id: 't-1' }, now],
  ])
  return { s, now }
}

describe('demo playback', () => {
  const code = DB.code
  const seek = (minute: number): Command => ({ type: 'clock', code, action: 'seek', minute })
  const speed = (msPerMinute: number): Command => ({ type: 'clock', code, action: 'speed', msPerMinute })

  it('seeks forward while running or paused, including to the very end', () => {
    const { s, now } = demoWithTap()
    const jumped = reduce(s, seek(30), now).state
    expect(teacherView(jumped, code, now + MS)).toMatchObject({ minute: 31, running: true, inGrace: false })
    const paused = run([
      [{ type: 'clock', code, action: 'pause' }, now + MS],
      [seek(42), now + MS],
    ], jumped)
    expect(studentView(paused, code, ME, now + 5 * MS)).toMatchObject({ minute: 42, running: false })
    expect(teacherView(reduce(paused, seek(50), now + MS).state, code, now + MS)?.over).toBe(true)
    for (const minute of [42, 42.5, 51, -1, NaN]) {
      expect(reduce(paused, seek(minute), now + MS)).toMatchObject({ ok: false, state: paused })
    }
  })

  it('goes back in a demo, undoing what came later and waiting for the tap again', () => {
    const { s, now } = demoWithTap()
    const later = run([
      [{ type: 'ack', code }, now + MS],
      [seek(40), now + 2 * MS],
    ], s)
    const back = reduce(later, seek(DB.holdAt! - 2), now + 3 * MS).state
    expect(back.rooms[code]).toMatchObject({ taps: [], acks: [], recovery: undefined })
    expect(teacherView(back, code, now + 3 * MS)).toMatchObject({ minute: DB.holdAt! - 2, alert: false })
    expect(teacherView(back, code, now + 100 * MS)).toMatchObject({ holding: true, minute: DB.holdAt })
    // Back to a minute after the tap keeps it.
    const kept = reduce(later, seek(DB.holdAt! + 1), now + 3 * MS).state
    expect(kept.rooms[code].taps).toHaveLength(1)
  })

  it('leaves the after-class part when going back into the lecture', () => {
    const { s, now } = demoWithTap()
    const after = run([
      [{ type: 'clock', code, action: 'end' }, now + MS],
      [{ type: 'day', code, day: 21 }, now + MS],
    ], s)
    expect(teacherView(after, code, now + MS)).toMatchObject({ over: true })
    const back = reduce(after, seek(30), now + 2 * MS).state
    expect(back.rooms[code]).toMatchObject({ day: 0, attempts: [], explanations: [] })
    expect(teacherView(back, code, now + 2 * MS)).toMatchObject({ over: false, minute: 30, running: false })
  })

  it('starts an ended demo class again when someone joins it', () => {
    const { s, now } = demoWithTap()
    const ended = reduce(s, { type: 'clock', code, action: 'end' }, now + MS).state
    expect(teacherView(ended, code, now + MS)?.over).toBe(true)
    const again = reduce(ended, { type: 'join', code, anonId: ME }, now + 2 * MS).state
    expect(again.rooms[code]).toMatchObject({ taps: [], joined: [ME] })
    expect(teacherView(again, code, now + 2 * MS)).toMatchObject({ over: false, minute: DB.startMinute, running: true })
  })

  it('keeps a tap where it was made after going back to an earlier topic', () => {
    const s = run([[{ type: 'join', code, anonId: ME }, T0], [seek(17), T0]])
    const tapped = reduce(s, { type: 'tap', code, anonId: ME, id: 't-1nf' }, T0).state
    expect(studentView(tapped, code, ME, T0)?.lastTap).toMatchObject({ minute: 17, topic: '1NF' })
    // The demo still waits at its key moment for a tap there.
    expect(teacherView(tapped, code, T0 + 100 * MS)).toMatchObject({ holding: true, minute: DB.holdAt })
  })

  it('never rewinds a real class', () => {
    const real = 'REAL'
    const s = run([
      [{ type: 'create', code: real, lecture: DB.lecture, simulate: false, students: 12 }, T0],
      [{ type: 'join', code: real, anonId: ME }, T0],
      [{ type: 'clock', code: real, action: 'seek', minute: 20 }, T0],
    ])
    expect(reduce(s, { type: 'clock', code: real, action: 'seek', minute: 10 }, T0)).toMatchObject({ ok: false })
  })

  it('keeps a tap on its topic when the teacher moves on in the same minute', () => {
    const { s, now } = demoWithTap()
    const moved = reduce(s, { type: 'nextTopic', code }, now).state
    expect(teacherView(moved, code, now)?.topic.name).toBe('Transitive dependency')
    expect(studentView(moved, code, ME, now)?.lastTap?.topic).toBe('Partial dependency')
  })

  it('jumps exactly where asked: onto the tap point it waits, past it the wait is skipped', () => {
    const room = freshRoom(DB)
    room.clock.startMinute = 10
    const start = { ...initialEngine(), rooms: { [code]: room } }
    const onto = run([[{ type: 'join', code, anonId: ME }, T0], [seek(DB.holdAt!), T0], [speed(2000), T0]], start)
    expect(teacherView(onto, code, T0 + 100 * MS)).toMatchObject({ holding: true, minute: DB.holdAt })
    const past = run([[{ type: 'join', code, anonId: ME }, T0], [seek(42), T0]], start)
    expect(teacherView(past, code, T0)).toMatchObject({ holding: false, minute: 42, holdAt: null })
  })

  it('goes on without the tap when the visitor presses Play or Next while it waits', () => {
    const waiting = run([[{ type: 'join', code, anonId: ME }, T0], [seek(DB.holdAt!), T0]])
    expect(teacherView(waiting, code, T0 + 100 * MS)).toMatchObject({ holding: true, minute: DB.holdAt })
    const played = reduce(waiting, { type: 'clock', code, action: 'play' }, T0 + MS).state
    expect(teacherView(played, code, T0 + 3 * MS)).toMatchObject({ holding: false, minute: DB.holdAt! + 2 })
    const skipped = reduce(waiting, seek(30), T0 + MS).state
    expect(teacherView(skipped, code, T0 + MS)).toMatchObject({ holding: false, minute: 30 })
  })

  it('moves an early tap to the moment the demo was waiting for, so it always counts there', () => {
    const s = run([[{ type: 'join', code, anonId: ME }, T0], [{ type: 'tap', code, anonId: ME, id: 't-early' }, T0 + MS]])
    expect(teacherView(s, code, T0 + MS)).toMatchObject({ minute: DB.holdAt, alert: true })
    expect(studentView(s, code, ME, T0 + MS)?.lastTap?.minute).toBe(DB.holdAt)
  })

  it('changes speed from the current minute and preserves pause and acknowledgement history', () => {
    const { s, now } = demoWithTap()
    const ack = { type: 'ack', code } as const
    const t = now + 2 * MS + 400
    const running = run([[ack, now], [speed(1000), t]], s)
    expect(teacherView(running, code, t + 999)).toMatchObject({ minute: 25, running: true, msPerMinute: 1000 })
    expect(studentView(running, code, ME, t + 1000)).toMatchObject({ minute: 26, msPerMinute: 1000 })
    const paused = run([[ack, t + 1000], [{ type: 'clock', code, action: 'pause' }, t + 1000], [speed(10000), t + 1000]], running)
    expect(teacherView(paused, code, t + 30000)).toMatchObject({ minute: 26, running: false, msPerMinute: 10000, ackMinutes: [23, 26] })
    for (const ms of [499, 10001, 1234.5, NaN, Infinity]) {
      expect(reduce(s, speed(ms), now)).toMatchObject({ ok: false, state: s })
    }
  })
})

describe('the live count', () => {
  it('starts the demo lecture when the first student joins, then waits at 10:23 for their tap', () => {
    const s = run([[{ type: 'join', code: 'DB4K', anonId: ME }, T0]])
    const v = teacherView(s, 'DB4K', T0 + 100 * MS)!
    expect(clockLabel(v.lecture, v.minute)).toBe('10:23')
    expect(v.holding).toBe(true)
    expect(v.lost).toBe(7)
  })

  it('releases the hold on an immediate tap and counts two lecture minutes of cooldown', () => {
    const { s, now } = demoWithTap()
    expect(studentView(s, 'DB4K', ME, now)).toMatchObject({ minute: 23, coolingDown: true, holding: false })
    const resume = now + 60_000
    expect(teacherView(s, 'DB4K', resume + MS - 1)).toMatchObject({ minute: 23, alert: true })
    expect(studentView(s, 'DB4K', ME, resume + MS)).toMatchObject({ minute: 24, coolingDown: true })
    expect(studentView(s, 'DB4K', ME, resume + 2 * MS)).toMatchObject({ minute: 25, coolingDown: false, running: true })
  })

  it('shows 8 of 32 once the visitor taps, with the alert on', () => {
    const { s, now } = demoWithTap()
    const v = teacherView(s, 'DB4K', now)!
    expect([v.lost, v.size, v.alert]).toEqual([8, 32, true])
    expect(v.reasons).toEqual({ example: 4, fast: 1, word: 1, track: 0, none: 1 })
    expect(v.suggestion).toBe('Try a different example.')
    expect(v.holding).toBe(false)
  })

  it('counts a student once per 2-minute window and rejects a second tap', () => {
    const { s, now } = demoWithTap()
    const r = reduce(s, { type: 'tap', code: 'DB4K', anonId: ME, id: 't-2' }, now + 1000)
    expect(r.ok).toBe(false)
    expect(studentView(r.state, 'DB4K', ME, now)!.coolingDown).toBe(true)
  })

  describe('a class set up by a teacher', () => {
    const start = Date.parse('2026-12-01T04:15:00Z') // 9:45 in India
    const minutes = (n: number) => start + n * 60_000
    const topics = ['One', 'Two', 'Three', 'Four'].map((name, i) => ({ name, start: i * 10, end: i * 10 + 10, slide: '' }))
    const lecture = { ...DB.lecture, code: 'REAL', length: 40, topics, date: '2026-12-01', examDate: '2026-12-26', startHour: 9, startMin: 45 }
    const send = (s: EngineState, at: number, ...cmds: Record<string, unknown>[]) =>
      cmds.reduce((state, cmd) => {
        const result = reduce(state, { code: 'REAL', ...cmd } as unknown as Command, at)
        expect(result.ok, result.note).toBe(true)
        return result.state
      }, s)
    const people = (n: number) => Array.from({ length: n }, (_, i) => 'v-p' + i)
    const tap = (anonId: string, id = 't-' + anonId) => ({ type: 'tap', anonId, id })
    const created = send(initialEngine(), start, { type: 'create', lecture, simulate: false, students: 30 })
    const joined = send(created, start, ...people(12).map((anonId) => ({ type: 'join', anonId })))
    const at = (s: EngineState, now: number) => teacherView(s, 'REAL', now)!

    it('counts time from Start, not from setting it up', () => {
      const started = send(joined, minutes(15), { type: 'clock', action: 'play' })
      const s = send(started, minutes(20), tap('v-p0'))
      const v = studentView(s, 'REAL', 'v-p0', minutes(20))!
      expect(clockLabel(v.lecture, v.lastTap!.minute)).toBe('10:05')
      // Pausing and going on must not move it again.
      const resumed = send(send(s, minutes(22), { type: 'clock', action: 'pause' }), minutes(30), { type: 'clock', action: 'play' })
      expect(clockLabel(at(resumed, minutes(30)).lecture, 0)).toBe('10:00')
      const nextDay = send(joined, minutes(24 * 60), { type: 'clock', action: 'play' })
      expect(at(nextDay, minutes(24 * 60)).lecture).toMatchObject({ date: '2026-12-02', startHour: 9, startMin: 45 })
    })

    it("brings practice back on the classroom's day, and stops after the exam", () => {
      let s = send(send(joined, start, { type: 'clock', action: 'play' }), minutes(1), tap('v-p0'))
      s = send(s, minutes(2), { type: 'clock', action: 'end' })
      const due = (iso: string) => studentView(s, 'REAL', 'v-p0', Date.parse(iso))!.moments[0].due
      expect(due('2026-12-03T18:00:00Z')).toBe(false) // 23:30 on 3 December in India
      expect(due('2026-12-03T19:30:00Z')).toBe(true) // 01:00 on 4 December in India
      expect(due('2026-12-25T06:00:00Z')).toBe(true)
      expect(due('2027-01-02T06:00:00Z')).toBe(false)
    })

    it('does not credit an alert to a topic nobody tapped', () => {
      const s = send(send(joined, start, { type: 'clock', action: 'play' }), minutes(9), ...people(5).map((p) => tap(p)))
      expect(at(s, minutes(10)).alert).toBe(true)
      expect(at(send(s, minutes(12), { type: 'clock', action: 'end' }), minutes(12)).revisit.map((m) => m.topic.name)).toEqual(['One'])
    })

    it('keeps an alert that already fired when the teacher raises the number', () => {
      const s = send(send(joined, start, { type: 'clock', action: 'play' }), minutes(3), ...people(4).map((p) => tap(p)))
      expect(at(s, minutes(3)).alert).toBe(true)
      const raised = send(s, minutes(3), { type: 'limit', students: 5 }, { type: 'limit', students: 6 })
      expect(at(raised, minutes(3))).toMatchObject({ threshold: 6, ownLimit: true })
      expect(at(raised, minutes(4)).alert).toBe(false)
      expect(at(send(raised, minutes(5), { type: 'clock', action: 'end' }), minutes(5)).revisit.map((m) => m.topic.name)).toEqual(['One'])
    })

    it('still lists the fourth topic once it is explained', () => {
      let s = send(joined, start, { type: 'clock', action: 'play' })
      topics.forEach((_, i) => { s = send(s, minutes(i * 10 + 4), ...people(9 - i).map((p) => tap(p, `t${i}-${p}`))) })
      s = send(s, minutes(39), { type: 'clock', action: 'end' })
      const listed = (state: EngineState) => { const v = at(state, minutes(39)); return [...v.revisit, ...v.quiet, ...v.waiting].map((m) => m.topic.name).sort() }
      expect(at(s, minutes(39)).revisit).toHaveLength(3)
      expect(listed(s)).toEqual(['Four', 'One', 'Three', 'Two'])
      expect(listed(send(s, minutes(39), { type: 'teach', id: 'answer', topic: 'Four', text: 'Start from the key.' }))).toEqual(['Four', 'One', 'Three', 'Two'])
    })

    it('writes the time after midnight as a clock does', () => {
      expect(clockLabel({ ...lecture, startHour: 23, startMin: 55 }, 8)).toBe('0:03')
    })
  })

  it('takes an undone tap out of the "Better now?" poll, with its reply', () => {
    const { s, now } = demoWithTap()
    const asked = reduce(s, { type: 'ack', code: 'DB4K' }, now + 1).state
    const label = (state: EngineState, t: number) => teacherView(state, 'DB4K', t)!.recovery!
    const before = label(asked, now + 1)
    const undo: Command = { type: 'undo', code: 'DB4K', anonId: ME, id: 't-1' }
    const undone = reduce(asked, undo, now + 1).state
    const later = now + 20_000
    expect(studentView(undone, 'DB4K', ME, later)!.askBetter).toBe(false)
    expect(reduce(undone, { type: 'better', code: 'DB4K', anonId: ME, answer: 'no' }, later).ok).toBe(false)
    expect(Number(label(undone, now + 1).askedLabel)).toBe(Number(before.askedLabel) - 1)
  })

  it.each([[['stay']], [['stay', 'nextTopic']], [['nextTopic', 'stay']]] as const)('keeps the timetable in order when a short lecture runs late (%j)', (moves) => {
    const topics = ['One', 'Two', 'Three', 'Four'].map((name, i) => ({ name, start: i * 2, end: i * 2 + 2, slide: '' }))
    const lecture = { ...DB.lecture, code: 'TINY', length: 8, topics }
    let s = run([
      [{ type: 'create', code: 'TINY', lecture, simulate: false, students: 30 }, T0],
      [{ type: 'clock', code: 'TINY', action: 'play' }, T0],
    ])
    for (let minute = 1; minute < 8; minute++) {
      const at = T0 + minute * 60_000 + 1
      for (const type of moves) s = reduce(s, { type, code: 'TINY' }, at).state
      const now = teacherView(s, 'TINY', at)!.lecture.topics
      expect(now.map((t) => t.name)).toEqual(['One', 'Two', 'Three', 'Four'])
      now.forEach((t, i) => {
        expect(t.end).toBeGreaterThanOrEqual(t.start)
        expect(t.end).toBeLessThanOrEqual(8)
        if (i) expect(t.start).toBe(now[i - 1].end)
      })
    }
  })

  it('lowers the count when a tap is undone', () => {
    const { s, now } = demoWithTap()
    const after = reduce(s, { type: 'undo', code: 'DB4K', anonId: ME, id: 't-1' }, now).state
    expect(teacherView(after, 'DB4K', now)).toMatchObject({ lost: 7, alert: false })
  })

  it('saves a private tap for its student and leaves it out of everything the class sees', () => {
    const { s, now } = demoWithTap()
    const keep = (on: boolean) => ({ type: 'private', code: 'DB4K', anonId: ME, id: 't-1', on }) as const
    expect(reduce(s, { ...keep(true), anonId: 'v-other' }, now).ok).toBe(false)
    const kept = reduce(s, keep(true), now).state
    expect(teacherView(kept, 'DB4K', now)).toMatchObject({ lost: 7, alert: false })
    expect(studentView(kept, 'DB4K', ME, now)).toMatchObject({ lastTap: { private: true }, moments: [{ topic: { name: 'Partial dependency' } }] })
    expect(teacherView(reduce(kept, keep(false), now).state, 'DB4K', now)).toMatchObject({ lost: 8, alert: true })
  })

  it('lets the teacher set the alert limit without rewriting earlier alerts', () => {
    const limit = (students: number | null) => ({ type: 'limit', code: DB.code, students }) as const
    const at = (m: number) => ({ type: 'clock', code: DB.code, action: 'seek', minute: m }) as const
    const waiting = run([[{ type: 'join', code: DB.code, anonId: ME }, T0], [at(23), T0]])
    const before = teacherView(waiting, DB.code, T0)!
    expect(before).toMatchObject({ ownLimit: false, alert: false, threshold: before.suggested })
    // Seven are lost already, so a limit of 7 sets it off without anyone else tapping.
    const lower = reduce(waiting, limit(7), T0).state
    const view = teacherView(lower, DB.code, T0)!
    expect(view).toMatchObject({ threshold: 7, suggested: before.suggested, ownLimit: true, alert: true })
    expect(view.alerts.slice(0, 23)).toEqual(before.alerts.slice(0, 23))
    expect(view.revisit.map((r) => r.topic.name)).toContain('Partial dependency')
    // Raising it means the eighth tap no longer alerts.
    const tapped = reduce(reduce(waiting, limit(9), T0).state, { type: 'tap', code: DB.code, anonId: ME, id: 'mine' }, T0).state
    expect(teacherView(tapped, DB.code, T0)).toMatchObject({ lost: 8, alert: false })
    expect(teacherView(reduce(tapped, limit(null), T0).state, DB.code, T0)).toMatchObject({ ownLimit: false, alert: true })
    for (const bad of [0, 2, 2.5, 401]) expect(reduce(waiting, limit(bad), T0).ok).toBe(false)
  })

  it('lets the teacher answer a moment nobody explained, and sends it to the student who got lost', () => {
    const s = run([
      [{ type: 'join', code: QUIET_CODE, anonId: ME }, T0],
      [{ type: 'clock', code: QUIET_CODE, action: 'seek', minute: 2 }, T0],
      [{ type: 'tap', code: QUIET_CODE, anonId: ME, id: 'alone' }, T0],
    ])
    const topic = studentView(s, QUIET_CODE, ME, T0)!.moments[0].topic.name
    const teach = { type: 'teach', code: QUIET_CODE, id: 'teach-1', topic, text: 'Add them all up, then share equally.' } as const
    expect(reduce(s, teach, T0).ok).toBe(false) // only after class
    const over = reduce(s, { type: 'clock', code: QUIET_CODE, action: 'end' }, T0).state
    expect(teacherView(over, QUIET_CODE, T0)!.waiting.map((m) => m.topic.name)).toContain(topic)
    expect(reduce(over, { ...teach, topic: 'Mode' }, T0)).toMatchObject({ ok: false, note: 'nobody got lost there' })
    const answered = reduce(over, teach, T0).state
    expect(teacherView(answered, QUIET_CODE, T0)!.waiting.map((m) => m.topic.name)).not.toContain(topic)
    expect(studentView(answered, QUIET_CODE, ME, T0)!.moments[0].explanations).toMatchObject([{ text: teach.text, teacher: true, mine: false }])
    expect(reduce(answered, { ...teach, id: 'teach-2' }, T0).ok).toBe(false)
    const hidden = reduce(answered, { type: 'hide', code: QUIET_CODE, id: 'teach-1' }, T0).state
    expect(reduce(hidden, { ...teach, id: 'teach-2' }, T0).ok).toBe(true)
  })

  it('counts down to the end of a demo, stands still while it waits, and marks only demo classes as skippable', () => {
    const joined = run([[{ type: 'join', code: 'DB4K', anonId: ME }, T0]])
    const left = (state: EngineState, at: number) => studentView(state, 'DB4K', ME, at)!
    const ms = left(joined, T0).msPerMinute
    expect(left(joined, T0).demo).toBe(true)
    expect(left(joined, T0).msLeft - left(joined, T0 + ms).msLeft).toBe(ms)
    expect(left(joined, T0 + 60 * ms).msLeft).toBe(left(joined, T0 + 90 * ms).msLeft)
    expect(left(joined, T0 + 60 * ms)).toMatchObject({ holding: true, over: false })
    const over = reduce(joined, { type: 'clock', code: 'DB4K', action: 'end' }, T0).state
    expect(left(over, T0)).toMatchObject({ over: true, msLeft: 0 })
  })

  it('saves privately from the start, so no count ever moves', () => {
    const s = run([
      [{ type: 'join', code: 'DB4K', anonId: ME }, T0],
      [{ type: 'tap', code: 'DB4K', anonId: ME, id: 'quiet', private: true }, T0],
    ])
    expect(teacherView(s, 'DB4K', T0)).toMatchObject({ lost: 7, alert: false })
    expect(studentView(s, 'DB4K', ME, T0)).toMatchObject({ lastTap: { private: true }, moments: [{ topic: { name: 'Partial dependency' } }] })
  })

  it('takes a student out of an open poll when they go private, and holds the choice once class ends', () => {
    const { s, now } = demoWithTap()
    const keep = { type: 'private', code: 'DB4K', anonId: ME, id: 't-1', on: true } as const
    const acked = reduce(s, { type: 'ack', code: 'DB4K' }, now).state
    expect(acked.rooms.DB4K.recovery?.asked).toContain(ME)
    const before = teacherView(acked, 'DB4K', now)!.recovery
    const kept = reduce(acked, keep, now).state
    expect(kept.rooms.DB4K.recovery?.asked).not.toContain(ME)
    expect(teacherView(kept, 'DB4K', now)!.recovery).not.toEqual(before)
    const over = reduce(s, { type: 'clock', code: 'DB4K', action: 'end' }, now).state
    expect(reduce(over, keep, now).ok).toBe(false)
  })

  it('asks again on a later day without showing the answer from an earlier try', () => {
    const code = QUIET_CODE
    const at = (state: EngineState) => studentView(state, code, ME, T0)!.moments[0]
    const day3 = run([
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'tap' }, T0],
      [{ type: 'day', code, day: 3 }, T0],
      [{ type: 'check', code, id: 'calm-x1' }, T0],
      [{ type: 'answer', code, anonId: ME, topic: 'Median', choice: 0 }, T0],
      [{ type: 'review', code, anonId: ME, topic: 'Median', answer: 'yes' }, T0],
    ])
    expect(at(day3)).toMatchObject({ attempts: 1, check: { answer: 1 } })
    const day21 = reduce(day3, { type: 'day', code, day: 21 }, T0).state
    expect(at(day21)).toMatchObject({ due: true, attempts: 0, lastCorrect: null })
    expect(at(day21).check).not.toHaveProperty('answer')
    const again = reduce(day21, { type: 'answer', code, anonId: ME, topic: 'Median', choice: 1 }, T0).state
    expect(at(again)).toMatchObject({ attempts: 1, lastCorrect: true })
    expect(again.rooms[code].attempts!.map((a) => a.attempt)).toEqual([1, 2]) // only the very first try counts for the class
  })

  it('never reveals the only lost student when their tap is private', () => {
    const code = 'PRIV'
    const topic = 'Why normalise'
    const check = { question: 'Which copy is right?', options: ['The first', 'Nobody can tell'], answer: 1 }
    const lecture = { ...DB.lecture, topics: DB.lecture.topics.map((t) => t.name === topic ? { ...t, check } : t) }
    const s = run([
      [{ type: 'create', code, lecture, simulate: false, students: 30 }, T0],
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'join', code, anonId: 'v-pal' }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'alone' }, T0],
      [{ type: 'private', code, anonId: ME, id: 'alone', on: true }, T0],
      [{ type: 'ack', code }, T0],
      [{ type: 'clock', code, action: 'end' }, T0],
      [{ type: 'mark', code, topic }, T0],
      [{ type: 'answer', code, anonId: ME, topic, choice: 0 }, T0],
      [{ type: 'review', code, anonId: ME, topic, answer: 'fuzzy' }, T0],
    ])
    expect(s.rooms[code].recovery?.asked).toEqual([])
    expect(studentView(s, code, 'v-pal', T0)!.prompt).toBeNull()
    expect(studentView(s, code, ME, T0)!.prompt).toBeNull()
    expect(studentView(s, code, ME, T0)!.moments[0]).toMatchObject({ topic: { name: topic }, attempts: 1, checks: 1 })
    const v = teacherView(s, code, T0)!
    expect(v).toMatchObject({ lostAnyLabel: '0', quiet: [] })
    expect(v.bars.every((b) => b.count === 0)).toBe(true)
    for (const row of v.revisit) expect(row).toMatchObject({ peakLabel: '0', answeredLabel: '0', fuzzyLabel: null })
  })

  it('does not alert on the background noise before the spike', () => {
    const v = teacherView(initialEngine(), 'DB4K', T0)!
    expect(v.minute).toBe(DB.holdAt! - 3)
    expect(v.alert).toBe(false)
    expect(v.bars.some((b) => b.hot)).toBe(false)
  })

  it('never sends a teacher anyone\'s id', () => {
    const { s, now } = demoWithTap()
    const v = teacherView(s, 'DB4K', now)!
    const json = JSON.stringify(v)
    expect(json).not.toContain(ME)
    expect(json).not.toMatch(/"s\d\d"/)
  })

  it('shows "a few" instead of 1 or 2, in the count and in the timeline', () => {
    const s = run([[{ type: 'join', code: 'LAB7', anonId: ME }, T0]])
    const v = teacherView(s, 'LAB7', T0)!
    expect(v.size).toBe(12)
    expect(v.bars.some((b) => b.count === 1 || b.count === 2)).toBe(false)
    expect(v.bars.some((b) => b.count === 'few')).toBe(true)
    const code = 'ZERO'
    const quiet = run([
      [{ type: 'create', code, lecture: DB.lecture, simulate: false, students: 12 }, T0],
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'one' }, T0],
    ])
    expect(teacherView(quiet, code, T0)).toMatchObject({ lostLabel: 'A few', bars: [{ count: 'few' }] })
  })
})

describe('the teacher payload', () => {
  it('never carries a count of 2, at any minute of any class', () => {
    for (const sc of Object.values(SCENARIOS)) {
      for (let m = 0; m < sc.lecture.length; m++) {
        const room = freshRoom(sc)
        const s: EngineState = { ...initialEngine(), rooms: { [sc.code]: { ...room, clock: { ...room.clock, startMinute: m, holdAt: null } } } }
        const v = teacherView(s, sc.code, T0)!
        expect(v.lost).not.toBe(2)
        for (const n of Object.values(v.reasons ?? {})) expect(n).not.toBe(2)
      }
    }
  })
})

describe('the three use cases', () => {
  it.each([
    ['DB4K', 'Partial dependency', 32, 8],
    ['LAB7', "Banker's algorithm", 12, 4],
    ['ECO1', 'Cross-price elasticity', 180, 9],
  ] as const)('%s waits one tap below its first alert', (code, topic, size, threshold) => {
    const sc = SCENARIOS[code]
    const now = T0 + 100 * sc.msPerMinute
    const s = run([[{ type: 'join', code, anonId: ME }, T0]])
    const before = teacherView(s, code, now)!
    // After a 3-minute run-up the demo waits here, however long the visitor takes.
    expect(teacherView(s, code, T0 + 3 * sc.msPerMinute)).toEqual(before)
    expect(before).toMatchObject({ size, minute: sc.holdAt, holding: true, threshold, lost: threshold - 1, alert: false })
    expect(before.bars.some((bar) => bar.hot)).toBe(false)
    const tap = reduce(s, { type: 'tap', code, anonId: ME, id: 't-1' }, now)
    expect(tap.ok).toBe(true)
    expect(teacherView(tap.state, code, now)).toMatchObject({
      topic: { name: topic }, size, threshold, lost: threshold, alert: true, holding: false,
    })
  })

  it('big hall: the detector finds cross-price elasticity, where a fixed 20% rule would stay silent', () => {
    const sc = SCENARIOS.ECO1
    const moments = topicMoments(sc.lecture, sc.seedTaps, sc.sim.length + 1)
    const cross = moments.find((m) => m.topic.name === 'Cross-price elasticity')!
    expect(cross.alerted).toBe(true)
    expect(alertMinutes(sc.seedTaps, cross.topic.end - 1, 180).slice(sc.holdAt! + 1).some(Boolean)).toBe(true)
    expect(cross.peak).toBeLessThan(Math.ceil(0.2 * 180))
    const quiet = moments.filter((m) => !['Cross-price elasticity', 'Tax incidence', 'The elasticity formula'].includes(m.topic.name))
    expect(quiet.every((m) => !m.alerted)).toBe(true)
  })
})

describe('after class', () => {
  function ended() {
    const { s, now } = demoWithTap()
    return { s: reduce(s, { type: 'clock', code: 'DB4K', action: 'end' }, now).state, now }
  }

  it('ranks the moments to revisit, worst first', () => {
    const { s, now } = ended()
    const v = teacherView(s, 'DB4K', now)!
    expect(v.revisit.map((m) => [m.topic.name, m.peakLabel, clockLabel(v.lecture, m.at)])).toEqual([
      ['Partial dependency', '8', '10:23'],
      ['BCNF', '6', '10:45'],
      ['Transitive dependency', '4', '10:34'],
    ])
    expect(v.revisit.map((m) => m.explanations.length)).toEqual([3, 2, 1])
  })

  it('adds a moment the teacher marked, even a small one', () => {
    const { s, now } = ended()
    const marked = reduce(s, { type: 'mark', code: 'DB4K', topic: '1NF' }, now).state
    expect(teacherView(marked, 'DB4K', now)!.revisit.map((m) => m.topic.name).at(-1)).toBe('1NF')
  })

  it('asks a student to explain only a moment they were not lost in', () => {
    const { s, now } = ended()
    expect(studentView(s, 'DB4K', ME, now)!.prompt?.topic.name).toBe('BCNF')
    const wrong = reduce(s, { type: 'explain', code: 'DB4K', anonId: ME, id: 'x-me', topic: 'Partial dependency', text: 'Something' }, now)
    expect(wrong.ok).toBe(false)
    const right = reduce(s, { type: 'explain', code: 'DB4K', anonId: ME, id: 'x-me', topic: 'BCNF', text: '  Every   decider is a key. ' }, now)
    expect(right.ok).toBe(true)
    const v = teacherView(right.state, 'DB4K', now)!
    expect(v.revisit.find((m) => m.topic.name === 'BCNF')!.explanations.some((e) => e.text === 'Every decider is a key.')).toBe(true)
  })

  it('asks for an explanation of a topic only one student tapped, and lets the teacher check it', () => {
    const code = 'QUIE'
    const PAL = 'v-pal'
    const s = run([
      [{ type: 'create', code, lecture: DB.lecture, simulate: false, students: 30 }, T0],
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'join', code, anonId: PAL }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'alone' }, T0],
      [{ type: 'clock', code, action: 'end' }, T0],
    ])
    expect(teacherView(s, code, T0)!.revisit).toEqual([])
    expect(studentView(s, code, ME, T0)!.prompt).toBeNull()
    expect(studentView(s, code, PAL, T0)!.prompt).toMatchObject({ topic: { name: 'Why normalise' }, peakLabel: 'A few' })
    const explained = reduce(s, { type: 'explain', code, anonId: PAL, id: 'x-pal', topic: 'Why normalise', text: 'Two copies of one fact drift apart.' }, T0)
    expect(explained.ok).toBe(true)
    const quiet = teacherView(explained.state, code, T0)!.quiet
    expect(quiet.map((m) => [m.topic.name, m.alerted, m.explanations.length])).toEqual([['Why normalise', false, 1]])
    const checked = reduce(explained.state, { type: 'check', code, id: 'x-pal' }, T0).state
    expect(teacherView(checked, code, T0)!.quiet[0].explanations[0]).toMatchObject({ checked: true })
    expect(studentView(checked, code, ME, T0)!.moments[0].explanations[0]).toMatchObject({ text: 'Two copies of one fact drift apart.', checked: true })
  })

  it("uses a classmate's suggested question only after the teacher ticks it, and never swaps it under earlier answers", () => {
    const code = 'SUGG'
    const [PAL, KIM] = ['v-pal', 'v-kim']
    const topic = 'Why normalise'
    const lecture = { ...DB.lecture, topics: DB.lecture.topics.map((t) => ({ ...t, check: undefined })) }
    const check = { question: 'A phone number is stored in two tables. What can go wrong?', options: ['It takes no space', 'One copy goes stale'], answer: 1 }
    const s = run([
      [{ type: 'create', code, lecture, simulate: false, students: 30 }, T0],
      ...[ME, PAL, KIM].map((anonId) => [{ type: 'join', code, anonId }, T0] as [Command, number]),
      [{ type: 'tap', code, anonId: ME, id: 'alone' }, T0],
      [{ type: 'clock', code, action: 'end' }, T0],
    ])
    expect(studentView(s, code, PAL, T0)!.prompt).toMatchObject({ canSuggest: true })
    const from = (anonId: string, id: string, c = check) => ({ type: 'explain', code, anonId, id, topic, text: 'Two copies drift apart.', check: c }) as const
    expect(reduce(s, from(PAL, 'x-bad', { ...check, answer: 2 }), T0).ok).toBe(false)

    const step = (state: EngineState, cmd: Command) => {
      const r = reduce(state, cmd, T0)
      expect(r.ok).toBe(true)
      return r.state
    }
    const mine = (state: EngineState) => studentView(state, code, ME, T0)!.moments[0]
    let state = step(step(s, from(PAL, 'x-pal')), from(KIM, 'x-kim', { ...check, question: 'Which copy is right?' }))

    // Unticked: the teacher and its author see it, the student it is for does not.
    expect(teacherView(state, code, T0)!.quiet[0].explanations[0].suggested).toEqual(check)
    expect(mine(state).check).toBeNull()
    expect(JSON.stringify(studentView(state, code, ME, T0))).not.toContain(check.question)
    expect(reduce(state, { type: 'answer', code, anonId: ME, topic, choice: 1 }, T0).ok).toBe(false)

    // Ticked: a practice question like any other, with the answer held back until a try.
    state = step(state, { type: 'check', code, id: 'x-pal' })
    expect(mine(state).check).toEqual({ question: check.question, options: check.options })
    state = step(state, { type: 'answer', code, anonId: ME, topic, choice: 0 })
    expect(mine(state).check).toMatchObject({ answer: 1 })
    expect(teacherView(state, code, T0)!.quiet[0].questionResults).toHaveLength(1)
    expect(teacherView(state, code, T0)!.quiet[0].answeredLabel).toBe('A few')

    // A second tick changes nothing. Taking back the first moves on, without its answers.
    state = step(state, { type: 'check', code, id: 'x-kim' })
    expect(mine(state).check?.question).toBe(check.question)
    state = step(state, { type: 'check', code, id: 'x-pal' })
    expect(mine(state).check).toEqual({ question: 'Which copy is right?', options: check.options })
    expect(teacherView(state, code, T0)!.quiet[0].answeredLabel).toBe('0')
  })

  it('asks for an explanation of every topic that set off the alert, not only the three to revisit', () => {
    const code = 'FOUR'
    const names = ['One', 'Two', 'Three', 'Four']
    const lecture = {
      ...DB.lecture, code, length: 80,
      topics: names.map((name, i) => ({ name, start: i * 20, end: (i + 1) * 20, slide: '' })),
    }
    const PAL = 'v-pal'
    const crowd = Array.from({ length: 8 }, (_, i) => `v-crowd${i}`)
    let s = run([
      [{ type: 'create', code, lecture, simulate: false, students: 30 }, T0],
      ...[...crowd, PAL].map((anonId): [Command, number] => [{ type: 'join', code, anonId }, T0]),
    ])
    names.forEach((_, i) => {
      s = reduce(s, { type: 'clock', code, action: 'seek', minute: i * 20 + 10 }, T0).state
      for (const anonId of crowd.slice(0, 5 + i)) s = reduce(s, { type: 'tap', code, anonId, id: `t${i}-${anonId}` }, T0).state
    })
    s = reduce(s, { type: 'clock', code, action: 'end' }, T0).state
    expect(teacherView(s, code, T0)!.revisit.map((m) => m.topic.name)).toEqual(['Four', 'Three', 'Two'])
    const asked: string[] = []
    for (let prompt; (prompt = studentView(s, code, PAL, T0)!.prompt) && asked.length < 9;) {
      asked.push(prompt.topic.name)
      s = reduce(s, { type: 'explain', code, anonId: PAL, id: `x-${asked.length}`, topic: prompt.topic.name, text: 'Like this one.' }, T0).state
    }
    expect(asked).toEqual(['Four', 'Three', 'Two', 'One'])
    expect(teacherView(s, code, T0)!.quiet.map((m) => [m.topic.name, m.alerted])).toEqual([['One', true]])
  })

  it('tells the teacher afterwards why each topic lost students, with small counts hidden', () => {
    const { s, now } = demoWithTap()
    const over = run([
      [{ type: 'reason', code: 'DB4K', id: 't-1', anonId: ME, reason: 'example' }, now],
      [{ type: 'clock', code: 'DB4K', action: 'end' }, now],
    ], s)
    const rows = (state: EngineState) => Object.fromEntries(teacherView(state, 'DB4K', now)!.revisit.map((m) => [m.topic.name, m]))
    // One or two students read "a few", which leaves the server as 1.
    expect(rows(over)['Partial dependency']).toMatchObject({
      why: { example: 7, fast: 4, word: 1, track: 0, none: 1 }, nextTime: 'try a different example.',
    })
    // No reason stands out here, so there is nothing to recommend.
    expect(rows(over).BCNF).toMatchObject({ why: { example: 1, word: 1, fast: 1, none: 1 }, nextTime: null })
    // A tap kept private takes its reason with it.
    const hidden = run([[{ type: 'private', code: 'DB4K', id: 't-1', anonId: ME, on: true }, now]], run([
      [{ type: 'reason', code: 'DB4K', id: 't-1', anonId: ME, reason: 'example' }, now],
    ], s))
    const after = reduce(hidden, { type: 'clock', code: 'DB4K', action: 'end' }, now).state
    // Without it there are seven, so no alert either.
    expect(teacherView(after, 'DB4K', now)!.quiet.find((m) => m.topic.name === 'Partial dependency')!.why!.example).toBe(6)
    // One student alone never gets a breakdown.
    const quiet = run([
      [{ type: 'join', code: QUIET_CODE, anonId: ME }, now],
      [{ type: 'tap', code: QUIET_CODE, anonId: ME, id: 'q-1' }, now],
      [{ type: 'clock', code: QUIET_CODE, action: 'end' }, now],
    ])
    expect(teacherView(quiet, QUIET_CODE, now)!.quiet[0]).toMatchObject({ why: null, nextTime: null })
  })

  it('moves a tap to the topic the student meant, without touching the alert the teacher saw', () => {
    const { s, now } = demoWithTap()
    const code = 'DB4K'
    const move = (topic: string, state = s) => reduce(state, { type: 'topic', code, anonId: ME, id: 't-1', topic }, now)
    const live = teacherView(s, code, now)!
    expect(studentView(s, code, ME, now)!.lastTap).toMatchObject({ topic: 'Partial dependency', movable: true })
    // Back to a topic that is done, ahead to one that hasn't started, or outside the plan.
    for (const topic of ['1NF', 'BCNF', ASIDE.name]) {
      const moved = move(topic).state
      expect(studentView(moved, code, ME, now)!.lastTap!.topic).toBe(topic)
      expect(studentView(moved, code, ME, now)!.moments.map((m) => m.topic.name)).toEqual([topic])
      expect(teacherView(moved, code, now)).toMatchObject({ lost: live.lost, alert: true, alerts: live.alerts })
      const over = reduce(moved, { type: 'clock', code, action: 'end' }, now).state
      const teacher = teacherView(over, code, now)!
      expect(teacher.revisit.map((m) => m.topic.name)).toEqual(['Partial dependency', 'BCNF', 'Transitive dependency'])
      expect(teacher.revisit[0].peakLabel).toBe('7')
      expect(JSON.stringify(teacher)).not.toContain(ASIDE.name)
    }
    // One stray tap never makes a quiet topic look as if it set off the alert.
    const quiet = reduce(move('1NF').state, { type: 'clock', code, action: 'end' }, now).state
    const row = [...teacherView(quiet, code, now)!.quiet, ...teacherView(quiet, code, now)!.waiting].find((m) => m.topic.name === '1NF')!
    expect(row.alerted).toBe(false)
    // Moving it back leaves no trace, and nothing else can be named.
    expect(move('Partial dependency', move('BCNF').state).state.rooms[code].taps).toEqual(s.rooms[code].taps)
    expect(move('Something made up').ok).toBe(false)
    expect(reduce(s, { type: 'topic', code, anonId: 'v-other', id: 't-1', topic: '1NF' }, now).ok).toBe(false)
    // After five minutes, or once class is over, it stays where it is.
    const late = reduce(s, { type: 'clock', code, action: 'seek', minute: 29 }, now).state
    expect(move('1NF', late).ok).toBe(false)
    expect(studentView(late, code, ME, now)!.lastTap!.movable).toBe(false)
    expect(move('1NF', quiet).ok).toBe(false)
  })

  it('credits the alert to another topic when the students behind it say so', () => {
    const code = 'JUMP'
    const crowd = ['v-a', 'v-b', 'v-c', 'v-d']
    const ended = (moved: number) => run([
      [{ type: 'create', code, lecture: { ...DB.lecture, code }, simulate: false, students: 30 }, T0],
      ...crowd.map((anonId): [Command, number] => [{ type: 'join', code, anonId }, T0]),
      [{ type: 'clock', code, action: 'seek', minute: 23 }, T0],
      ...crowd.map((anonId): [Command, number] => [{ type: 'tap', code, anonId, id: `t-${anonId}` }, T0]),
      ...crowd.slice(0, moved).map((anonId): [Command, number] => [{ type: 'topic', code, anonId, id: `t-${anonId}`, topic: 'BCNF' }, T0]),
      [{ type: 'clock', code, action: 'end' }, T0],
    ])
    const revisit = (moved: number) => teacherView(ended(moved), code, T0)!.revisit.map((m) => [m.topic.name, m.at])
    expect(revisit(1)).toEqual([['Partial dependency', 23]])
    // The teacher had jumped ahead: all four were on BCNF.
    expect(revisit(4)).toEqual([['BCNF', 23]])
  })

  it('credits an alert that fires a minute after the last moved tap', () => {
    const code = 'TAIL'
    const crowd = ['v-a', 'v-b', 'v-c']
    const s = run([
      [{ type: 'create', code, lecture: { ...DB.lecture, code }, simulate: false, students: 30 }, T0],
      ...[...crowd, 'v-d'].map((anonId): [Command, number] => [{ type: 'join', code, anonId }, T0]),
      [{ type: 'clock', code, action: 'seek', minute: 22 }, T0],
      ...crowd.map((anonId): [Command, number] => [{ type: 'tap', code, anonId, id: `t-${anonId}` }, T0]),
      ...crowd.map((anonId): [Command, number] => [{ type: 'topic', code, anonId, id: `t-${anonId}`, topic: '1NF' }, T0]),
      [{ type: 'clock', code, action: 'seek', minute: 23 }, T0],
      [{ type: 'tap', code, anonId: 'v-d', id: 't-d' }, T0],
      [{ type: 'clock', code, action: 'end' }, T0],
    ])
    expect(teacherView(s, code, T0)!.revisit.map((m) => [m.topic.name, m.peakLabel])).toEqual([['1NF', '3'], ['Partial dependency', 'A few']])
  })

  it('keeps an alert whose taps moved to a topic the class never reached', () => {
    const code = 'EDGE'
    const crowd = ['v-a', 'v-b', 'v-c', 'v-d']
    const topics = ['A', 'B', 'C', 'D'].map((name, i) => ({ name, start: i * 2, end: i * 2 + 2, slide: '' }))
    const s = run([
      [{ type: 'create', code, lecture: { ...DB.lecture, code, length: 8, topics }, simulate: false, students: 30 }, T0],
      ...crowd.map((anonId): [Command, number] => [{ type: 'join', code, anonId }, T0]),
      [{ type: 'clock', code, action: 'seek', minute: 1 }, T0],
      ...crowd.map((anonId): [Command, number] => [{ type: 'tap', code, anonId, id: `t-${anonId}` }, T0]),
      ...crowd.map((anonId): [Command, number] => [{ type: 'topic', code, anonId, id: `t-${anonId}`, topic: 'D' }, T0]),
      [{ type: 'clock', code, action: 'seek', minute: 2 }, T0],
      [{ type: 'stay', code }, T0],
      [{ type: 'clock', code, action: 'end' }, T0],
    ])
    expect(teacherView(s, code, T0)!.revisit.map((m) => m.topic.name)).toEqual(['D'])
  })

  /** A class without simulated students. Each tap is [minute, student, topic to move it to]. */
  function small(names: string[], each: number, students: number, taps: [number, string, string?, boolean?][]) {
    const code = 'TINY'
    const topics = names.map((name, i) => ({ name, start: i * each, end: (i + 1) * each, slide: '' }))
    const everyone = [...new Set([...taps.map((t) => t[1]), ...Array.from({ length: students }, (_, i) => `v-x${i}`)])].slice(0, students)
    return run([
      [{ type: 'create', code, lecture: { ...DB.lecture, code, length: names.length * each, topics }, simulate: false, students: 30 }, T0],
      ...everyone.map((anonId): [Command, number] => [{ type: 'join', code, anonId }, T0]),
      ...taps.flatMap(([minute, anonId, topic, kept], i): [Command, number][] => [
        [{ type: 'clock', code, action: 'seek', minute }, T0],
        [{ type: 'tap', code, anonId, id: `t-${i}`, ...(kept && { private: true }) }, T0],
        ...(topic ? [[{ type: 'topic', code, anonId, id: `t-${i}`, topic }, T0] as [Command, number]] : []),
      ]),
      [{ type: 'clock', code, action: 'end' }, T0],
    ])
  }

  it('credits an alert across two topics to the one it fired in, unless taps moved', () => {
    const alerted = (s: EngineState) => teacherView(s, 'TINY', T0)!.revisit.map((m) => m.topic.name)
    expect(alerted(small(['A', 'B'], 5, 20, [[4, 'v-a'], [4, 'v-b'], [5, 'v-c'], [5, 'v-d']]))).toEqual(['B'])
    // A tap moved long after the alert says nothing about it.
    const late: [number, string, string?][] = [[4, 'v-a'], [5, 'v-b'], [5, 'v-c'], [5, 'v-d'], [8, 'v-e']]
    expect(alerted(small(['A', 'B'], 5, 20, late))).toEqual(['B'])
    expect(alerted(small(['A', 'B'], 5, 20, late.map((t) => t[0] === 8 ? [8, 'v-e', 'A'] : t)))).toEqual(['B'])
  })

  it('never lets a private tap change what that student is asked to explain', () => {
    const taps: [number, string, string?, boolean?][] = [[1, 'v-a'], [1, 'v-b'], [1, 'v-c'], [9, 'v-d'], [9, 'v-e'], [9, 'v-f'], [10, 'v-me', undefined, true]]
    const s = small(['A', 'B', 'C'], 5, 20, taps)
    expect(teacherView(s, 'TINY', T0)!.revisit).toEqual([])
    expect(studentView(s, 'TINY', 'v-me', T0)!.prompt?.topic.name).toBe('A')
    const own = small(['A', 'B', 'C'], 5, 20, [[1, 'v-me', undefined, true], ...taps.slice(0, 6)])
    expect(studentView(own, 'TINY', 'v-me', T0)!.prompt?.topic.name).toBe('B')
  })

  it('counts students who join and tap in the same minute among those who were there', () => {
    const code = 'JUST'
    const crowd = ['v-a', 'v-b', 'v-c', 'v-d']
    const s = run([
      [{ type: 'create', code, lecture: { ...DB.lecture, code }, simulate: false, students: 30 }, T0],
      [{ type: 'clock', code, action: 'play' }, T0],
      [{ type: 'clock', code, action: 'seek', minute: 4 }, T0],
      ...crowd.map((anonId): [Command, number] => [{ type: 'join', code, anonId }, T0]),
      ...crowd.map((anonId): [Command, number] => [{ type: 'tap', code, anonId, id: `t-${anonId}` }, T0]),
      [{ type: 'clock', code, action: 'end' }, T0],
    ])
    const view = teacherView(s, code, T0)!
    expect([...view.revisit, ...view.quiet, ...view.waiting].map((m) => [m.peakLabel, m.ofLabel])).toContainEqual(['4', '4'])
  })

  it('forgets a withdrawn check when a demo goes back into the lecture', () => {
    const { s, now } = demoWithTap()
    const code = 'DB4K'
    let state = reduce(s, { type: 'clock', code, action: 'end' }, now).state
    for (let i = 0; i < 2; i++) state = reduce(state, { type: 'check', code, id: DB.verifiesLater! }, now).state
    state = reduce(state, { type: 'clock', code, action: 'seek', minute: 30 }, now).state
    state = reduce(state, { type: 'clock', code, action: 'end' }, now).state
    state = reduce(state, { type: 'day', code, day: 21 }, now).state
    expect(teacherView(state, code, now)!.revisit[0].explanations.find((e) => e.id === DB.verifiesLater)!.checked).toBe(true)
  })

  it('refuses names a calendar reminder could not bring back', () => {
    const make = (change: Partial<typeof DB.lecture>) => reduce(initialEngine(),
      { type: 'create', code: 'LONG', lecture: { ...DB.lecture, code: 'LONG', ...change }, simulate: false, students: 30 }, T0).ok
    const topic = (name: string) => ({ topics: [{ name, start: 0, end: DB.lecture.length, slide: '' }] })
    for (const change of [{ course: 'x'.repeat(201) }, { title: 'x'.repeat(201) }, { room: 'x'.repeat(201) }, topic('x'.repeat(201)), topic('constructor')]) {
      expect(make(change)).toBe(false)
    }
    for (const change of [{ title: 'x'.repeat(200) }, topic('x'.repeat(200)), topic('constructors')]) expect(make(change)).toBe(true)
  })

  it('keeps its own topic name out of a teacher’s plan, and a moved topic out of the log', () => {
    const topics = [{ name: 'Intro', start: 0, end: 5, slide: '' }, { name: ASIDE.name, start: 5, end: 50, slide: '' }]
    expect(reduce(initialEngine(), { type: 'create', code: 'SAME', lecture: { ...DB.lecture, code: 'SAME', topics }, simulate: false, students: 30 }, T0).ok).toBe(false)
    const { s, now } = demoWithTap()
    const moved = reduce(s, { type: 'topic', code: 'DB4K', anonId: ME, id: 't-1', topic: ASIDE.name }, now)
    expect(moved.note).toBe('tap moved')
    expect(reduce(s, { type: 'reason', code: 'DB4K', anonId: ME, id: 't-1', reason: 'fast' }, now).note).toBe('reason saved')
  })

  it('leaves an explanation unverified when the teacher took the check back', () => {
    const { s, now } = demoWithTap()
    const code = 'DB4K'
    const over = reduce(s, { type: 'clock', code, action: 'end' }, now).state
    const late = (state: EngineState) => teacherView(reduce(state, { type: 'day', code, day: 21 }, now).state, code, now)!
      .revisit[0].explanations.find((e) => e.id === DB.verifiesLater)!.checked
    const press = (state: EngineState) => reduce(state, { type: 'check', code, id: DB.verifiesLater! }, now).state
    expect(late(over)).toBe(true)
    expect(late(press(press(over)))).toBe(false)
    expect(late(press(press(press(over))))).toBe(true)
  })

  it('shows a peak out of the students who were there at that minute', () => {
    const code = 'LATE'
    const join = (n: number) => Array.from({ length: n }, (_, i): [Command, number] => [{ type: 'join', code, anonId: `v-s${i}` }, T0])
    const s = run([
      [{ type: 'create', code, lecture: { ...DB.lecture, code }, simulate: false, students: 30 }, T0],
      ...join(20),
      [{ type: 'clock', code, action: 'seek', minute: 5 }, T0],
      ...[0, 1, 2, 3].map((i): [Command, number] => [{ type: 'tap', code, anonId: `v-s${i}`, id: `t-${i}` }, T0]),
      [{ type: 'clock', code, action: 'seek', minute: 12 }, T0],
      ...join(21),
      [{ type: 'clock', code, action: 'end' }, T0],
    ])
    expect(teacherView(s, code, T0)).toMatchObject({ size: 21, revisit: [{ peakLabel: '4', ofLabel: '20' }] })
  })

  it('brings a question from outside the plan back as recall, also from the copy on the phone', () => {
    const code = 'ASKD'
    const s = run([
      [{ type: 'create', code, lecture: { ...DB.lecture, code }, simulate: false, students: 30 }, T0],
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'clock', code, action: 'seek', minute: 23 }, T0],
      [{ type: 'tap', code, anonId: ME, id: 't-1' }, T0],
      [{ type: 'topic', code, anonId: ME, id: 't-1', topic: ASIDE.name }, T0],
      [{ type: 'clock', code, action: 'end' }, T0],
      [{ type: 'day', code, day: 3 }, T0],
    ])
    const review = { type: 'review', code, anonId: ME, topic: ASIDE.name, answer: 'yes' } as const
    for (const state of [s, fromKeepsake(keepsakeFor(s, code, ME)!)]) {
      const later = reduce(state, { type: 'day', code, day: 3 }, T0).state
      expect(studentView(later, code, ME, T0)!.moments).toMatchObject([{ topic: { name: ASIDE.name }, minute: 23, due: true, check: null }])
      const kept = reduce(later, review, T0)
      expect(kept.ok).toBe(true)
      expect(studentView(kept.state, code, ME, T0)!.moments[0]).toMatchObject({ due: false, nextDue: 21 })
    }
    expect(reduce(s, { ...review, anonId: 'v-other' }, T0).ok).toBe(false)
  })

  it('keeps an earlier alert when more students join later', () => {
    const code = 'LATE'
    const crowd = Array.from({ length: 80 }, (_, i) => `v-crowd${i}`)
    const join = (anonId: string): [Command, number] => [{ type: 'join', code, anonId }, T0]
    let s = run([
      [{ type: 'create', code, lecture: { ...DB.lecture, code }, simulate: false, students: 80 }, T0],
      ...crowd.map(join),
      [{ type: 'clock', code, action: 'play' }, T0],
      [{ type: 'clock', code, action: 'seek', minute: 22 }, T0],
      ...crowd.slice(0, 4).map((anonId): [Command, number] => [{ type: 'tap', code, anonId, id: `t-${anonId}` }, T0]),
    ])
    expect(teacherView(s, code, T0)).toMatchObject({ alert: true, suggested: 4 })
    // The next student makes the class big enough to need five taps, but only from the next minute on.
    s = run([
      [{ type: 'clock', code, action: 'seek', minute: 40 }, T0],
      join('v-late'),
      [{ type: 'clock', code, action: 'seek', minute: 41 }, T0],
    ], s)
    const later = teacherView(s, code, T0)!
    expect(later).toMatchObject({ size: 81, suggested: 5 })
    expect(later.alerts[22]).toBe(true)
    expect(later.revisit.map((m) => m.topic.name)).toEqual(['Partial dependency'])
  })

  it("keeps the teacher's own question when there is one", () => {
    const { s, now } = ended()
    const check = { question: 'Mine instead?', options: ['Yes', 'No'], answer: 0 }
    const prompt = (state: EngineState) => studentView(state, 'DB4K', 'v-author', now)!.prompt
    expect(prompt(s)).toMatchObject({ topic: { name: 'Partial dependency' }, canSuggest: true })
    const next = reduce(s, { ...explain, text: 'Part of the key' }, now).state
    expect(prompt(next)).toMatchObject({ topic: { name: 'BCNF' }, canSuggest: false })
    const second = { ...explain, id: 'x-2', topic: 'BCNF', text: 'Every arrow starts at a key' }
    expect(reduce(next, { ...second, check }, now).ok).toBe(false)
    expect(reduce(next, second, now).ok).toBe(true)
  })

  it('keeps explanations closed until class is over', () => {
    const { s, now } = demoWithTap()
    const r = reduce(s, { type: 'explain', code: 'DB4K', anonId: 'v-other', id: 'x-1', topic: 'BCNF', text: 'Too early' }, now)
    expect(r.ok).toBe(false)
    expect(studentView(s, 'DB4K', ME, now)!.moments[0].explanations).toEqual([])
  })

  const photo: Media = { id: 'photo-1', kind: 'image', name: 'Example.jpg', mime: 'image/jpeg', bytes: 5200 }
  const pdf: Media = { id: 'pdf-1', kind: 'pdf', name: 'Notes.pdf', mime: 'application/pdf', bytes: 5 * 1024 ** 2 }
  const audio: Media = { id: 'voice-1', kind: 'audio', name: 'Voice note', mime: 'audio/webm', bytes: 3 * 1024 ** 2, seconds: 60 }
  const explain = {
    type: 'explain', code: 'DB4K', anonId: 'v-author', id: 'x-voice', topic: 'Partial dependency', text: 'Key',
  } as const

  it('allows a short caption with up to three valid attachments and still requires text', () => {
    const { s, now } = ended()
    const media = [pdf, photo, audio]
    const result = reduce(s, { ...explain, media }, now)
    expect(result.ok).toBe(true)
    expect(result.state.rooms.DB4K.explanations[0]).toMatchObject({ text: 'Key', media })
    expect(reduce(s, explain, now).ok).toBe(false)
    expect(reduce(s, { ...explain, media: [] }, now).ok).toBe(false)
    expect(reduce(s, { ...explain, media, text: ' ok ' }, now).ok).toBe(false)
    expect(reduce(s, { ...explain, media, id: 'db-x2' }, now).ok).toBe(false)
    for (const [extension, mime] of Object.entries(OFFICE_TYPES)) {
      const doc = { ...pdf, kind: 'file' as const, name: 'Notes.' + extension, mime }
      expect(reduce(s, { ...explain, media: [doc] }, now).ok).toBe(true)
      expect(reduce(s, { ...explain, media: [{ ...doc, name: 'Notes.zip' }] }, now).ok).toBe(false)
    }
  })

  it('rejects malformed, oversized or untrusted attachment metadata without changing the room', () => {
    const { s, now } = ended()
    for (const media of [
      null, photo, [null], [pdf, photo, audio, { ...photo, id: 'fourth' }], [photo, photo],
      [{ ...photo, kind: 'script' }], [{ ...photo, mime: 'image/svg+xml' }], [{ ...photo, mime: 'application/pdf' }],
      [{ ...photo, id: '../test' }], [{ ...photo, name: 'x'.repeat(81) }], [{ ...photo, name: 'a\nb' }],
      [{ ...photo, src: '/demo/marks-table.svg' }], [{ ...photo, data: 'bytes' }], [{ ...photo, seconds: 1 }],
      [{ ...pdf, bytes: pdf.bytes + 1 }], [{ ...photo, bytes: 0 }], [{ ...photo, bytes: 0.5 }],
      [{ ...audio, bytes: audio.bytes + 1 }], [{ ...audio, seconds: undefined }], [{ ...audio, seconds: NaN }],
      [{ ...audio, seconds: 0 }], [{ ...audio, seconds: 60.1 }],
    ]) {
      const result = reduce(s, { ...explain, text: 'A full line', media: media as Media[] }, now)
      expect(result.ok, JSON.stringify(media)).toBe(false)
      expect(result.state).toBe(s)
    }
  })

  it('shares only the caption until Correct, withdraws on uncheck, and hides media even from the teacher and author', () => {
    const { s, now } = ended()
    const { id, code, anonId } = explain
    const media = [photo, audio]
    let state = reduce(s, { ...explain, media }, now).state
    const reader = () => studentView(state, code, ME, now)!
    const classmate = () => reader().moments[0].explanations.find((e) => e.id === id)
    const teacher = () => teacherView(state, code, now)!.revisit[0].explanations.find((e) => e.id === id)
    const author = () => studentView(state, code, anonId, now)!.myExplanations?.find((e) => e.id === id)
    expect(teacher()?.media).toEqual(media)
    expect(author()?.media).toEqual(media)
    expect(classmate()).toMatchObject({ text: 'Key', mediaPending: true })
    expect(classmate()).not.toHaveProperty('media')
    expect(JSON.stringify(reader())).not.toMatch(/photo-1|Example.jpg|voice-1|audio\/webm/)
    const toggle = (type: 'check' | 'hide') => {
      state = reduce(state, { type, code, id }, now).state
    }
    toggle('check')
    expect(classmate()?.media).toEqual(media)
    expect(classmate()?.mediaPending).toBeUndefined()
    toggle('check')
    expect(classmate()?.media).toBeUndefined()
    toggle('check')
    toggle('hide')
    expect(classmate()).toBeUndefined()
    expect(author()).toBeUndefined()
    expect(teacher()?.hidden).toBe(true)
    expect(teacher()).not.toHaveProperty('media')
    toggle('hide')
    expect(classmate()?.media).toEqual(media)
  })

  it('releases the seeded marks table to the lost student at the guide’s roll no step', () => {
    const { s, now } = ended()
    const picture = { kind: 'image', src: '/demo/marks-table.svg', mime: 'image/svg+xml' }
    const row = teacherView(s, 'DB4K', now)!.revisit[0].explanations.find((e) => e.id === 'db-x2')!
    expect(row).toMatchObject({ topic: 'Partial dependency', checked: false, media: [picture] })
    expect(JSON.stringify(studentView(s, 'DB4K', ME, now))).not.toContain(picture.src)
    const checked = reduce(s, { type: 'check', code: 'DB4K', id: row.id }, now).state
    expect(studentView(checked, 'DB4K', ME, now)!.moments[0].explanations[0]).toMatchObject({
      id: row.id, checked: true, media: [picture],
    })
  })

  it('checks document content and refuses disguised files before saving', async () => {
    const text = new File(['A short note'], 'notes.txt', { type: 'text/plain' })
    expect((await prepareFile(text, false)).info).toMatchObject({ kind: 'file', mime: 'text/plain', bytes: text.size })
    await expect(prepareFile(text, true)).rejects.toThrow(/photo/)
    await expect(prepareFile(new File(['oops'], 'bad.pdf', { type: 'application/pdf' }), false)).rejects.toThrow(/PDF/)
    await expect(prepareFile(new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' }), false)).rejects.toThrow()
    await expect(prepareFile(new File(['fake'], 'bad.docx'), false)).rejects.toThrow(/Word/)
  })

  it('hides an explanation the teacher hid, and shows the teacher tick', () => {
    let { s, now } = ended()
    s = reduce(s, { type: 'hide', code: 'DB4K', id: 'db-x1' }, now).state
    s = reduce(s, { type: 'check', code: 'DB4K', id: 'db-x2' }, now).state
    const mine = studentView(s, 'DB4K', ME, now)!.moments[0]
    expect(mine.explanations.map((e) => e.id)).toEqual(['db-x2', 'db-x3'])
    expect(mine.explanations[0].checked).toBe(true)
  })

  it('puts checked explanations first in both views and ranks each group by helpful votes', () => {
    const { s, now } = ended()
    const checked = run([
      [{ type: 'check', code: 'DB4K', id: 'db-x3' }, now],
      [{ type: 'check', code: 'DB4K', id: 'db-x2' }, now],
    ], s)
    const student = studentView(checked, 'DB4K', ME, now)!.moments[0]
    const teacher = teacherView(checked, 'DB4K', now)!.revisit[0]
    for (const row of [student, teacher]) {
      expect(row.explanations.map((e) => [e.id, e.checked])).toEqual([['db-x2', true], ['db-x3', true], ['db-x1', false]])
    }
  })

  it('counts "this helped" once per student and never for your own', () => {
    let { s, now } = ended()
    s = reduce(s, { type: 'helped', code: 'DB4K', anonId: ME, id: 'db-x2' }, now).state
    expect(studentView(s, 'DB4K', ME, now)!.moments[0].explanations[0]).toMatchObject({ helped: 6, helpedByMe: true })
    s = reduce(s, { type: 'helped', code: 'DB4K', anonId: ME, id: 'db-x2' }, now).state
    expect(studentView(s, 'DB4K', ME, now)!.moments[0].explanations[0].helped).toBe(5)
  })

  it('sends the recap to students once the teacher shares it', () => {
    let { s, now } = ended()
    expect(studentView(s, 'DB4K', ME, now)!.recap).toBeNull()
    s = reduce(s, { type: 'recap', code: 'DB4K' }, now).state
    expect(studentView(s, 'DB4K', ME, now)!.recap).toEqual(['Partial dependency', 'BCNF', 'Transitive dependency'])
  })
})

describe('preparing attachments on the device', () => {
  it('redraws photos at most 1600 pixels long and keeps only a new JPEG', async () => {
    const bitmap = { width: 2400, height: 4800, close: vi.fn() }
    const drawImage = vi.fn()
    const encoded = new Blob(['new pixels'], { type: 'image/jpeg' })
    const canvas = {
      width: 0, height: 0,
      getContext: () => ({ drawImage, fillRect: vi.fn() }),
      toBlob: (done: BlobCallback) => done(encoded),
    }
    vi.stubGlobal('createImageBitmap', async () => bitmap)
    vi.stubGlobal('document', { createElement: () => canvas })
    try {
      const file = new File([new Uint8Array([255, 216, 255]), 'private metadata'], 'my name.jpg', { type: 'image/jpeg' })
      const draft = await prepareFile(file, true)
      expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 800, 1600)
      expect(bitmap.close).toHaveBeenCalled()
      expect(draft.blob).toBe(encoded)
      expect(draft.info).toEqual({ name: 'Photo.jpg', mime: 'image/jpeg', kind: 'image', bytes: encoded.size })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('stops the microphone at one minute and offers a playable draft', async () => {
    vi.useFakeTimers()
    const stopTrack = vi.fn()
    class Recorder {
      static isTypeSupported(type: string) { return type === 'audio/webm' }
      state = 'inactive'
      onstop?: () => void
      ondataavailable?: (event: { data: Blob }) => void
      start() { this.state = 'recording' }
      stop() {
        this.state = 'inactive'
        this.ondataavailable?.({ data: new Blob(['voice']) })
        this.onstop?.()
      }
    }
    vi.stubGlobal('MediaRecorder', Recorder)
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: stopTrack }] }) } })
    vi.stubGlobal('window', { setTimeout, setInterval, addEventListener: vi.fn(), removeEventListener: vi.fn() })
    try {
      const tick = vi.fn()
      const pending = recordVoice(new AbortController().signal, vi.fn(), tick)
      await vi.advanceTimersByTimeAsync(59_000)
      expect(tick).toHaveBeenLastCalledWith(59)
      expect(stopTrack).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1000)
      expect(stopTrack).toHaveBeenCalled()
      expect((await pending).info).toMatchObject({ kind: 'audio', mime: 'audio/webm', seconds: 60, bytes: 5 })
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })
})

describe('in class, the teacher can respond', () => {
  const code = 'DB4K'
  const ack = { type: 'ack', code } as const
  const reply = { type: 'better', code, anonId: ME, answer: 'yes' } as const

  it('masks the number asked as well as the replies for a small poll', () => {
    const code = 'POLL'
    const state = run([
      [{ type: 'create', code, lecture: DB.lecture, simulate: false, students: 30 }, T0],
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'clock', code, action: 'play' }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'one' }, T0],
      [{ ...ack, code }, T0],
      [{ ...reply, code }, T0 + 60_000],
    ])
    expect(teacherView(state, code, T0 + 60_000)?.recovery).toEqual({
      askedLabel: 'A few', betterLabel: 'A few', stillLabel: '0',
    })
  })

  it('waits one lecture minute, asks only prior tappers and accepts one reply per ack', () => {
    const { s, now } = demoWithTap()
    expect(teacherView(s, code, now)?.recovery).toBeNull()
    expect(reduce(s, reply, now).ok).toBe(false)
    const other = 'v-other'
    const asked = run([[{ type: 'join', code, anonId: other }, now], [ack, now]], s)
    expect(studentView(asked, code, ME, now + MS - 1)).toMatchObject({ acked: true, askBetter: false })
    expect(reduce(asked, reply, now + MS - 1).ok).toBe(false)
    expect(studentView(asked, code, ME, now + MS)?.askBetter).toBe(true)
    expect(studentView(asked, code, other, now + MS)?.askBetter).toBe(false)
    const late = reduce(asked, { type: 'tap', code, anonId: other, id: 'late' }, now).state
    expect(reduce(late, { ...reply, anonId: other }, now + MS).ok).toBe(false)
    const sameMinute = reduce(late, ack, now).state
    expect(studentView(sameMinute, code, other, now + MS)?.askBetter).toBe(true)
    const answered = reduce(late, reply, now + MS)
    expect(answered.ok).toBe(true)
    expect(studentView(answered.state, code, ME, now + MS)?.askBetter).toBe(false)
    expect(reduce(answered.state, { ...reply, answer: 'no' }, now + MS).ok).toBe(false)
    const again = reduce(answered.state, ack, now + MS).state
    expect(reduce(again, { ...reply, answer: 'no' }, now + 2 * MS).ok).toBe(true)
  })

  it('keeps a paused clock paused and honours old polls without a minute', () => {
    const { s, now } = demoWithTap()
    const paused = run([[{ type: 'clock', action: 'pause', code }, now], [ack, now]], s)
    expect(studentView(paused, code, ME, now + 10 * MS)).toMatchObject({ running: false, askBetter: false })
    delete paused.rooms[code].recovery!.minute
    expect(studentView(paused, code, ME, now)?.askBetter).toBe(true)
    expect(reduce(paused, reply, now).ok).toBe(true)
  })

  it('includes taps up to five minutes before the latest ack', () => {
    const { s, now } = demoWithTap()
    const running = reduce(s, ack, now).state
    const first = reduce(running, ack, now + 5 * MS).state
    expect(studentView(first, code, ME, now + 6 * MS)?.askBetter).toBe(true)
    const next = reduce(first, ack, now + 6 * MS).state
    expect(studentView(next, code, ME, now + 7 * MS)?.askBetter).toBe(false)
    expect(reduce(next, reply, now + 7 * MS).ok).toBe(false)
  })

  it('combines real and seeded replies on the lecture clock without sending student ids', () => {
    const { s, now } = demoWithTap()
    const asked = reduce(s, ack, now).state
    expect(teacherView(asked, code, now)?.recovery).toEqual({ askedLabel: '11', betterLabel: '0', stillLabel: '0' })
    expect(teacherView(asked, code, now + MS)?.recovery?.betterLabel).toBe('A few')
    const answered = reduce(asked, reply, now + MS).state
    const view = (minutes: number) => teacherView(answered, code, now + minutes * MS)!
    expect(view(1).recovery).toEqual({ askedLabel: '11', betterLabel: '3', stillLabel: '5' })
    expect(view(2).recovery).toEqual({ askedLabel: '11', betterLabel: '6', stillLabel: '5' })
    expect(view(5).recovery).toEqual(view(2).recovery)
    expect(JSON.stringify(view(2))).not.toMatch(/"anonId"|"v-me1"|"s\d\d"/)
    const paused = reduce(answered, { type: 'clock', code, action: 'pause' }, now + MS).state
    expect(teacherView(paused, code, now + 5 * MS)?.recovery).toEqual(view(1).recovery)
  })

  it('tells the students who tapped that the teacher is going over it again', () => {
    const { s, now } = demoWithTap()
    expect(studentView(s, 'DB4K', ME, now)!.acked).toBe(false)
    const acked = reduce(s, { type: 'ack', code: 'DB4K' }, now).state
    expect(studentView(acked, 'DB4K', ME, now)!.acked).toBe(true)
  })

  it('goes back to a topic that is running late, taking the taps since the change with it', () => {
    const at = (minute: number) => T0 + minute * 60_000
    const code = 'LATE'
    const s = run([
      [{ type: 'create', code, lecture: DB.lecture, simulate: false, students: 12 }, T0],
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'clock', code, action: 'play' }, T0],
      [{ type: 'tap', code, anonId: ME, id: 't-late' }, at(31)],
    ])
    const view = (state: typeof s, minute: number) => teacherView(state, code, at(minute))!
    expect(view(s, 31)).toMatchObject({ topic: { name: 'Transitive dependency' }, stayOn: 'Partial dependency' })
    expect(studentView(s, code, ME, at(31))?.lastTap?.topic).toBe('Transitive dependency')
    const stayed = reduce(s, { type: 'stay', code }, at(31))
    expect(stayed).toMatchObject({ ok: true, note: 'still on Partial dependency' })
    expect(view(stayed.state, 31).topic).toMatchObject({ name: 'Partial dependency', end: 36 })
    expect(studentView(stayed.state, code, ME, at(31))?.lastTap?.topic).toBe('Partial dependency')
    // It moves on again by itself, and the teacher can say it once more.
    expect(view(stayed.state, 36)).toMatchObject({ topic: { name: 'Transitive dependency' }, stayOn: 'Partial dependency' })
    expect(reduce(stayed.state, { type: 'stay', code }, at(36)).ok).toBe(true)
    // Not long after the change, and never in the middle of a topic.
    expect(view(s, 35).stayOn).toBeUndefined()
    expect(reduce(s, { type: 'stay', code }, at(35)).ok).toBe(false)
  })

  it('never offers to go back on the first topic, after class or in a demo class', () => {
    const real = run([
      [{ type: 'create', code: 'LATE', lecture: DB.lecture, simulate: false, students: 12 }, T0],
      [{ type: 'clock', code: 'LATE', action: 'play' }, T0],
    ])
    expect(teacherView(real, 'LATE', T0 + 60_000)?.stayOn).toBeUndefined()
    expect(reduce(real, { type: 'stay', code: 'LATE' }, T0 + 500 * 60_000).ok).toBe(false)
    const demo = run([[{ type: 'join', code: 'DB4K', anonId: ME }, T0], [{ type: 'clock', code: 'DB4K', action: 'seek', minute: 31 }, T0]])
    expect(teacherView(demo, 'DB4K', T0)?.stayOn).toBeUndefined()
    expect(reduce(demo, { type: 'stay', code: 'DB4K' }, T0).ok).toBe(false)
  })

  it('stays inside the lecture when the last topic is late to start', () => {
    const last = DB.lecture.topics.at(-1)!
    const at = T0 + (DB.lecture.length - 2) * 60_000
    const s = run([
      [{ type: 'create', code: 'LATE', lecture: { ...DB.lecture, topics: DB.lecture.topics.map((t) => t === last ? { ...t, start: DB.lecture.length - 3 } : t.end === last.start ? { ...t, end: DB.lecture.length - 3 } : t) }, simulate: false, students: 12 }, T0],
      [{ type: 'clock', code: 'LATE', action: 'play' }, T0],
      [{ type: 'stay', code: 'LATE' }, at],
    ])
    const { topics, length } = teacherView(s, 'LATE', at)!.lecture
    expect(topics.at(-1)).toMatchObject({ start: length - 1, end: length })
    expect(topics.every((t) => t.end > t.start)).toBe(true)
  })

  it('moves to the next topic early and re-labels the minutes after it', () => {
    const { s, now } = demoWithTap()
    const moved = reduce(s, { type: 'nextTopic', code: 'DB4K' }, now + MS).state
    const v = teacherView(moved, 'DB4K', now + MS)!
    expect(v.topic.name).toBe('Transitive dependency')
  })
})

it('has a demo lecture for the setup form that passes the same checks as a typed one', () => {
  for (const { slide, question } of EXAMPLE.topics) {
    expect(validSlide(slide)).toBe(true)
    expect(validCheck(question)).toBe(true)
    expect(question.why).toHaveLength(question.options.length)
  }
  expect(new Set(EXAMPLE.topics.map((t) => t.question.answer)).size).toBeGreaterThan(1)
})

describe('revision questions', () => {
  const code = 'DB4K'
  const topic = 'Partial dependency'
  const answer = { type: 'answer', code, anonId: ME, topic, choice: 1 } as const
  const verify = { type: 'check', code, id: 'db-x2' } as const

  it('keeps private questions out of lecture templates sent to create a room', () => {
    for (const sc of Object.values(SCENARIOS)) {
      expect(JSON.stringify(sc.lecture)).not.toContain('"check"')
    }
  })

  it('provides three options and feedback for each option on every topic with a question', () => {
    const questions = Object.values(SCENARIOS).flatMap((sc) => [
      ...sc.lecture.topics.flatMap((t) => questionsFor(t.check).map((check) => ({ name: t.name, check }))),
      // A classmate's suggestion, used once ticked.
      ...sc.seedExplanations.flatMap((e) => questionsFor(e.check).map((check) => ({ name: e.topic, check }))),
    ])
    expect(questions.map(({ name, check }) => [name, check.options[check.answer]])).toEqual([
      ['Why normalise', 'The orders now disagree about the number'],
      ['Functional dependencies', 'Both rows have the same name'],
      ['1NF', 'One phone number per row, or a separate phones table'],
      ['Transitive dependency', 'Depot address'],
      ['BCNF', 'Room determines capacity'],
      [topic, 'product_name'],
      ["Banker's algorithm", 'Grant both to A'],
      ['Cross-price elasticity', '−0.5'],
      ['Tax incidence', 'Buyers'],
      ['Median', '6 minutes'],
    ])
    for (const { check } of questions) {
      expect(check.options).toHaveLength(3)
      expect(check.why).toHaveLength(3)
      expect(check.why!.every((line) => line.trim())).toBe(true)
    }
  })

  it('withholds answers and explanations throughout the payload until that student attempts the question', () => {
    const { s, now } = demoWithTap()
    const other = 'v-other'
    const ended = run([
      [{ type: 'join', code, anonId: other }, now],
      [{ type: 'tap', code, anonId: other, id: 'other' }, now],
      [{ type: 'clock', code, action: 'end' }, now],
      [verify, now],
    ], s)
    const before = studentView(ended, code, ME, now)!
    expect(before.moments[0].check?.question).toBe('An order_items table has the key (order_id, product_id). It also stores product_name and quantity. Which column depends on only part of the key?')
    expect(before.moments[0]).toMatchObject({ attempts: 0, lastCorrect: null, check: { options: expect.any(Array) } })
    expect(JSON.stringify(before)).not.toMatch(/"answer"|"why"/)
    for (const choice of [-1, 0.5, 3]) expect(reduce(ended, { ...answer, choice }, now).ok).toBe(false)
    expect(reduce(ended, { ...answer, topic: '1NF' }, now).ok).toBe(false)
    const wrong = reduce(ended, { ...answer, choice: 0 }, now)
    expect(wrong).toMatchObject({ ok: true, correct: false })
    expect(studentView(wrong.state, code, ME, now)?.moments[0]).toMatchObject({
      attempts: 1, lastCorrect: false, check: { answer: 1, why: expect.any(Array) },
    })
    expect(teacherView(wrong.state, code, now)?.revisit[0]).toMatchObject({ answeredLabel: 'A few', correctLabel: '0' })
    const right = reduce(wrong.state, answer, now)
    expect(right).toMatchObject({ ok: true, correct: true })
    expect(studentView(right.state, code, ME, now)?.moments[0]).toMatchObject({
      attempts: 2, lastCorrect: true, checks: 0, clear: false,
    })
    expect(JSON.stringify(studentView(right.state, code, other, now))).not.toMatch(/"answer"|"why"/)
    const teacher = teacherView(right.state, code, now)!
    expect(teacher.revisit[0]).toMatchObject({ answeredLabel: 'A few', firstCorrectLabel: '0', correctLabel: 'A few' })
    const firstTry = reduce(ended, answer, now).state
    expect(teacherView(firstTry, code, now)?.revisit[0]).toMatchObject({ answeredLabel: 'A few', firstCorrectLabel: 'A few' })
    expect(JSON.stringify(teacher)).not.toMatch(/"anonId"|"v-me1"|"v-other"/)
  })

  it('adds demo classmates on check days and counts first tries separately from retries', () => {
    const { s, now } = demoWithTap()
    const jump = (day: number) => reduce(s, { type: 'day', code, day }, now).state
    const summary = (state: EngineState) => teacherView(state, code, now)!.revisit[0]
    expect(summary(jump(2)).answeredLabel).toBe('0')
    expect(summary(jump(3)).answeredLabel).toBe('10')
    const later = jump(21)
    expect(summary(later)).toMatchObject({ answeredLabel: '13', firstCorrectLabel: '9', correctLabel: '10' })
    const right = reduce(later, answer, now).state
    expect(summary(right)).toMatchObject({ answeredLabel: '14', firstCorrectLabel: '10', correctLabel: '11' })
    const retry = run([[{ ...answer, choice: 0 }, now], [answer, now]], later)
    expect(retry.rooms[code].attempts?.map((a) => a.attempt)).toEqual([1, 2])
    expect(summary(retry)).toMatchObject({ answeredLabel: '14', firstCorrectLabel: '9', correctLabel: '11' })
    for (const a of retry.rooms[code].attempts!) delete a.attempt
    expect(summary(retry)).toMatchObject({ answeredLabel: '14', firstCorrectLabel: '9', correctLabel: '11' })
  })

  it("brings back a classmate's question once the teacher verified it, and says where it came from", () => {
    const { s, now } = demoWithTap()
    const over = reduce(s, { type: 'clock', code, action: 'end' }, now).state
    const moment = (state: EngineState) => studentView(state, code, ME, now)!.moments[0]
    const row = teacherView(over, code, now)!.revisit[0]
    expect(row.explanations[0]).toMatchObject({ id: 'db-x2', checked: false, suggested: { question: expect.stringContaining('order_items') } })
    expect(moment(over).check).toBeNull()
    expect(moment(over).fromClassmate).toBeUndefined()
    const verified = reduce(over, verify, now).state
    expect(moment(verified)).toMatchObject({ fromClassmate: true, check: { question: expect.stringContaining('order_items') } })
    // A visitor who skips Verify still gets the question: the demo's teacher does it before practice is due.
    const day = (state: EngineState) => reduce(state, { type: 'day', code, day: 21 }, now).state
    expect(moment(day(over))).toMatchObject({ due: true, fromClassmate: true })
    expect(day(over).rooms[code].checked).toEqual(['db-x2'])
    expect(day(verified).rooms[code].checked).toEqual(['db-x2'])
    // Hiding it is a decision too, so it stays hidden.
    const hidden = reduce(over, { type: 'hide', code, id: 'db-x2' }, now).state
    expect(moment(day(hidden)).check).toBeNull()
  })

  it('moves to a fresh question on day 21 and counts first tries per question', () => {
    const now = T0
    const code = 'TWOQ'
    const answer = { type: 'answer', code, anonId: ME, topic, choice: 1 } as const
    const check = ['order_items', 'course_enrolments'].map((table, i) => ({
      question: `Which column of ${table}?`, options: ['a', 'b', 'c'], answer: 1 - i, why: ['1', '2', '3'],
    }))
    const lecture = { ...DB.lecture, code, topics: DB.lecture.topics.map((t) => t.name === topic ? { ...t, check } : t) }
    const s = run([
      [{ type: 'create', code, lecture, simulate: false, students: 30 }, now],
      [{ type: 'join', code, anonId: ME }, now],
      [{ type: 'clock', code, action: 'seek', minute: 23 }, now],
      [{ type: 'tap', code, anonId: ME, id: 't-1' }, now],
      [{ type: 'clock', code, action: 'end' }, now],
    ])
    const day3 = reduce(s, { type: 'day', code, day: 3 }, now).state
    const moment = (state: EngineState) => studentView(state, code, ME, now)!.moments[0]
    expect(moment(day3).check?.question).toContain('order_items')
    const reviewed = run([
      [{ ...answer, choice: 0 }, now], [answer, now],
      [{ type: 'review', code, anonId: ME, topic, answer: 'yes' }, now],
    ], day3)
    expect(moment(reviewed)).toMatchObject({ nextDue: 21, attempts: 2, lastCorrect: true })
    const later = reduce(reviewed, { type: 'day', code, day: 21 }, now).state
    expect(moment(later)).toMatchObject({ due: true, attempts: 0, lastCorrect: null })
    expect(moment(later).check?.question).toContain('course_enrolments')
    expect(JSON.stringify(studentView(later, code, ME, now))).not.toMatch(/"answer"|"why"/)
    const right = reduce(later, { ...answer, choice: 0 }, now)
    expect(right.correct).toBe(true)
    expect(moment(right.state).check?.why).toHaveLength(3)
    expect(right.state.rooms[code].attempts?.map((a) => a.attempt)).toEqual([1, 2, 1])
    expect(teacherView(right.state, code, now)!.waiting[0].questionResults).toMatchObject([
      { answeredLabel: 'A few', firstCorrectLabel: '0' },
      { answeredLabel: 'A few', firstCorrectLabel: 'A few' },
    ])
    // An older room only dates the self-rating, not the attempts.
    for (const a of reviewed.rooms[code].attempts!) {
      delete a.day
      delete a.questionIndex
    }
    expect(moment(reduce(reviewed, { type: 'day', code, day: 21 }, now).state)).toEqual(moment(later))
  })

  it('counts distinct students by their latest answer and keeps the self-rating separate', () => {
    const { s, now } = demoWithTap()
    let state = reduce(s, verify, now).state
    for (const anonId of ['v-two', 'v-three']) {
      state = run([
        [{ type: 'join', code, anonId }, now],
        [{ type: 'tap', code, anonId, id: anonId }, now],
        [{ ...answer, anonId }, now],
      ], state)
    }
    state = run([[answer, now], [answer, now], [{ type: 'review', code, anonId: ME, topic, answer: 'fuzzy' }, now]], state)
    expect(teacherView(state, code, now)?.revisit[0]).toMatchObject({ answeredLabel: '3', correctLabel: '3', fuzzyLabel: 'A few' })
    state = reduce(state, { ...answer, choice: 0 }, now).state
    expect(teacherView(state, code, now)?.revisit[0]).toMatchObject({ answeredLabel: '3', firstCorrectLabel: '3', correctLabel: 'A few' })
  })
})

describe('coming back before the exam', () => {
  it('offers a median problem and classmate explanation without triggering a quiet-room alert', () => {
    const code = QUIET_CODE
    const saved = run([
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'tap' }, T0],
      [{ type: 'reason', code, anonId: ME, id: 'tap', reason: 'example' }, T0],
    ])
    expect(teacherView(saved, code, T0)).toMatchObject({ size: 30, alert: false, reasons: null, lostLabel: 'A few' })
    expect(studentView(saved, code, ME, T0)?.moments[0]).toMatchObject({
      minute: SCENARIOS[code].holdAt, topic: { name: 'Median' }, explanations: [],
    })
    const unticked = reduce(saved, { type: 'day', code, day: 21 }, T0).state
    expect(teacherView(unticked, code, T0)?.revisit).toEqual([])
    expect(teacherView(unticked, code, T0)?.quiet[0].explanations[0].suggested?.question).toContain('median delay')
    expect(studentView(unticked, code, ME, T0)?.moments[0].check).toBeNull()
    const later = reduce(unticked, { type: 'check', code, id: 'calm-x1' }, T0).state
    const [moment] = studentView(later, code, ME, T0)!.moments
    expect(moment).toMatchObject({
      due: true, reason: 'example', explanations: [{ text: expect.stringContaining('average') }],
      check: { question: expect.stringContaining('median delay'), options: ['4 minutes', '6 minutes', '8.5 minutes'] },
    })
    expect(moment.check).not.toHaveProperty('answer')
    const result = reduce(later, { type: 'answer', code, anonId: ME, topic: 'Median', choice: 1 }, T0)
    expect(result.correct).toBe(true)
    expect(studentView(result.state, code, ME, T0)?.moments[0].check?.why?.[1]).toContain('middle pair')
    expect(moment.topic.slide).toContain('middle')
    const rated = reduce(later, { type: 'review', code, anonId: ME, topic: moment.topic.name, answer: 'fuzzy' }, T0)
    expect(studentView(rated.state, code, ME, T0)?.moments[0]).toMatchObject({ due: false, nextDue: 23 })
    expect(rated.state.rooms[code].attempts).toBeUndefined()
  })

  const r = (day: number, answer: Review['answer']): Review => ({ anonId: ME, topic: 'BCNF', day, answer })
  const lecture = DB.lecture

  it('keeps a fresh demo on day zero even on 15 January 2027', () => {
    const code = 'DB4K'
    const now = Date.parse('2027-01-15')
    expect(teacherView(initialEngine(), code, now)?.day).toBe(0)
    const ended = run([
      [{ type: 'join', code, anonId: ME }, now],
      [{ type: 'tap', code, anonId: ME, id: 'one' }, now],
      [{ type: 'clock', code, action: 'end' }, now],
    ])
    expect(studentView(ended, code, ME, now)).toMatchObject({ day: 0, moments: [{ due: false, nextDue: 3 }] })
  })

  it('uses calendar days for a teacher-created lecture while keeping a later jump', () => {
    const code = 'REAL'
    const day = (d: number) => Date.parse(lecture.date) + 86_400_000 * d
    const ended = run([
      [{ type: 'create', code, lecture, simulate: false, students: 32 }, day(0)],
      [{ type: 'join', code, anonId: ME }, day(0)],
      [{ type: 'tap', code, anonId: ME, id: 'one' }, day(0)],
      [{ type: 'clock', code, action: 'end' }, day(0)],
    ])
    expect(studentView(ended, code, ME, day(2))?.moments[0].due).toBe(false)
    expect(studentView(ended, code, ME, day(3))?.moments[0].due).toBe(true)
    const reviewed = reduce(ended, { type: 'review', code, anonId: ME, topic: 'Why normalise', answer: 'fuzzy' }, day(3)).state
    expect(studentView(reviewed, code, ME, day(4))?.moments[0]).toMatchObject({ due: false, nextDue: 5 })
    expect(studentView(reviewed, code, ME, day(5))?.moments[0].due).toBe(true)
    const jumped = reduce(reviewed, { type: 'day', code, day: 21 }, day(5)).state
    expect(teacherView(jumped, code, day(5))?.day).toBe(21)
    expect(studentView(jumped, code, ME, day(22))?.day).toBe(22)
  })

  it('returns 3 days after, 3 weeks after and 2 days before the exam', () => {
    expect(nextDue(lecture, [])).toBe(3)
    expect(nextDue(lecture, [r(3, 'yes')])).toBe(21)
    expect(nextDue(lecture, [r(3, 'yes'), r(21, 'yes')])).toBe(23)
    expect(nextDue(lecture, [r(3, 'yes'), r(21, 'yes'), r(23, 'yes')])).toBeNull()
  })

  it('brings a fuzzy moment back two days later, never on or after the exam', () => {
    expect(nextDue(lecture, [r(21, 'fuzzy')])).toBe(23)
    expect(nextDue(lecture, [r(23, 'fuzzy')])).toBe(24)
    expect(nextDue(lecture, [r(24, 'fuzzy')])).toBeNull()
    expect(isClear([r(21, 'fuzzy'), r(23, 'yes')])).toBe(true)
  })

  it('shows a student their moments as due after jumping three weeks', () => {
    let { s, now } = demoWithTap()
    s = reduce(s, { type: 'day', code: 'DB4K', day: 21 }, now).state
    const v = studentView(s, 'DB4K', ME, now)!
    expect(v.over).toBe(true)
    expect(v.moments.map((m) => [m.topic.name, m.due])).toEqual([['Partial dependency', true]])
    s = reduce(s, { type: 'review', code: 'DB4K', anonId: ME, topic: 'Partial dependency', answer: 'fuzzy' }, now).state
    expect(teacherView(s, 'DB4K', now)!.revisit[0].fuzzyLabel).toBe('A few')
  })
})

describe('the simulated classes are consistent', () => {
  for (const sc of Object.values(SCENARIOS)) {
    it(`${sc.code}: shows earlier classes before any tap without changing this lecture`, () => {
      const joined = reduce(initialEngine(), { type: 'join', code: sc.code, anonId: ME }, T0).state
      const view = studentView(joined, sc.code, ME, T0)!
      expect(view).toMatchObject({ isJoined: true, moments: [], lastTap: null, fuzzy: 0 })
      expect(view.earlierMoments.map((m) => m.answered)).toEqual([false, true])
      for (const m of view.earlierMoments) {
        expect(Date.parse(m.date)).toBeLessThan(Date.parse(view.lecture.date))
        expect(m.reason).toBeTruthy()
        expect(m.explanations.some((e) => e.checked && e.text)).toBe(true)
        expect(m.check.options).toHaveLength(3)
        expect(m.check.question).toBeTruthy()
        const key = sc.earlierMoments!.find((seed) => seed.topic === m.topic)!.check
        expect(m.check.options[key.answer]).toBeTruthy()
        expect(key.why).toHaveLength(3)
      }
      expect(JSON.stringify(view.earlierMoments)).not.toMatch(/"answer"|"why"|"anonId"/)
    })

    it(`${sc.code}: only classmates with a saved tap in the topic answer its check`, () => {
      const moments = topicMoments(sc.lecture, sc.seedTaps, sc.sim.length + 1)
      for (const attempt of sc.seedAttempts ?? []) {
        expect(moments.find((m) => m.topic.name === attempt.topic)?.lost.has(attempt.anonId)).toBe(true)
      }
    })

    it(`${sc.code}: helpers were lost there, explainers were not`, () => {
      const lost = new Map(topicMoments(sc.lecture, sc.seedTaps, sc.sim.length + 1).map((m) => [m.topic.name, m.lost]))
      for (const e of sc.seedExplanations) {
        expect(lost.get(e.topic)?.has(e.anonId)).toBe(false)
        for (const id of e.helped) expect(lost.get(e.topic)?.has(id)).toBe(true)
      }
    })
  }

  it('every seed tap is inside its lecture', () => {
    for (const sc of Object.values(SCENARIOS)) for (const t of sc.seedTaps) expect(t.minute).toBeLessThan(sc.lecture.length)
  })

  it('the 2-minute count matches the tap list', () => {
    expect(lostIn(DB.seedTaps, 23).size).toBe(7)
  })
})

it('keeps the anonymous id and saved moments when a tab closes', async () => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
  vi.stubGlobal('sessionStorage', { getItem: () => ME })
  vi.stubGlobal('window', { addEventListener: vi.fn(), location: { search: '' } })
  vi.stubGlobal('BroadcastChannel', undefined)
  try {
    const { myId } = await import('./store')
    expect(myId()).toBe(ME)
    expect(storage.get('huh:me')).toBe(ME)
    vi.stubGlobal('sessionStorage', { getItem: () => null })
    const { s, now } = demoWithTap()
    expect(studentView(s, 'DB4K', myId(), now)?.moments[0].topic.name).toBe('Partial dependency')
  } finally {
    vi.unstubAllGlobals()
  }
})

describe('creating a lecture', () => {
  const code = 'QUIZ'
  const check = { question: 'Which is even?', options: ['4', '5', '7'], answer: 0, why: ['4 divides by two.', '', ''] }
  const create = (question: typeof check): Command => ({
    type: 'create', code, simulate: false, students: 10,
    lecture: { ...DB.lecture, code, topics: [{ name: 'Numbers', start: 0, end: 50, slide: '', check: question }] },
  })

  it('keeps a teacher’s question private and reveals feedback only after an attempt', () => {
    const created = reduce(initialEngine(), create(check), T0)
    expect(created.ok).toBe(true)
    const state = run([
      [{ type: 'join', code, anonId: ME }, T0],
      [{ type: 'tap', code, anonId: ME, id: 'tap' }, T0],
      [{ type: 'day', code, day: 3 }, T0],
    ], JSON.parse(JSON.stringify(created.state)))
    const view = studentView(state, code, ME, T0)!
    expect(view.moments[0].due).toBe(true)
    expect(view.moments[0].check).toEqual({ question: check.question, options: check.options })
    expect(JSON.stringify(view)).not.toMatch(/"answer"|"why"/)
    expect(JSON.stringify(teacherView(state, code, T0))).not.toContain(check.question)
    const result = reduce(state, { type: 'answer', code, anonId: ME, topic: 'Numbers', choice: 0 }, T0)
    expect(result.correct).toBe(true)
    expect(studentView(result.state, code, ME, T0)?.moments[0].check).toEqual(check)
  })

  it('accepts one to three questions and validates every key idea and question', () => {
    const topic = { name: 'Numbers', start: 0, end: 50, slide: 'x'.repeat(160), check: [check, check, check] }
    const submit = (fields: Partial<typeof topic>) => reduce(initialEngine(), {
      type: 'create', code, simulate: false, students: 10,
      lecture: { ...DB.lecture, code, topics: [{ ...topic, ...fields }] },
    }, T0)
    expect(submit({}).ok).toBe(true)
    expect(submit({ check: [check] }).ok).toBe(true)
    for (const slide of ['a\nb', '<b>idea</b>', 'x'.repeat(161)]) expect(submit({ slide }).ok).toBe(false)
    for (const list of [[], [...topic.check, check], [check, { ...check, answer: -1 }]]) {
      expect(submit({ check: list }).ok).toBe(false)
    }
  })

  it('rejects malformed questions without creating a room', () => {
    const state = initialEngine()
    for (const fields of [
      { question: '  ' }, { question: 'x'.repeat(241) }, { question: '<i>Even?</i>' },
      { options: ['4'] }, { options: ['4', '5', '7', '9', '1'] }, { options: ['4', '4 ', '7'] },
      { options: ['4', ' ', '7'] }, { options: ['4', '5', 'x'.repeat(101)] },
      { answer: -1 }, { answer: 0.5 }, { answer: 3 },
      { why: ['One line'] }, { why: ['', 'two\nlines', ''] }, { why: ['x'.repeat(161), '', ''] },
    ]) {
      const result = reduce(state, create({ ...check, ...fields }), T0)
      expect(result.ok).toBe(false)
      expect(result.state).toBe(state)
    }
  })

  it('makes a joinable room from a teacher\'s topic list', () => {
    const lecture = {
      ...DB.lecture,
      code: 'MY12',
      title: 'Joins',
      topics: [
        { name: 'Inner join', start: 0, end: 20, slide: '' },
        { name: 'Outer join', start: 20, end: 40, slide: '' },
      ],
      length: 40,
    }
    let s = reduce(initialEngine(), { type: 'create', code: 'my12', lecture, simulate: true, students: 40 }, T0).state
    expect(reduce(s, { type: 'create', code: 'MY12', lecture, simulate: false, students: 4 }, T0).ok).toBe(false)
    s = reduce(s, { type: 'join', code: 'MY12', anonId: ME }, T0).state
    const v = teacherView(s, 'MY12', T0)!
    expect(v.size).toBe(40)
    expect(v.lecture.title).toBe('Joins')
  })
})
