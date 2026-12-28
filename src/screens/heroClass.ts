import { initialEngine, reduce, teacherView } from '../lib/engine'
import { perMinute, WINDOW } from '../lib/lecture'
import { SCENARIOS } from '../lib/scenarios'

const { code, lecture, seedTaps, sim, startMinute, msPerMinute } = SCENARIOS.DB4K
const counts = perMinute(seedTaps, lecture.length - 1)
const minute = counts.indexOf(Math.max(...counts))
const now = (minute - startMinute) * msPerMinute
const visitor = 'preview'
const joined = reduce(initialEngine(), { type: 'join', code, anonId: visitor }, 0).state

const alreadyLost = new Set(seedTaps.filter((t) => t.minute > minute - WINDOW && t.minute <= minute).map((t) => t.anonId))
const classmates = sim.filter((id) => !alreadyLost.has(id))

/** Once everyone in the class is lost, another press changes nothing. */
export const MOST_PRESSES = classmates.length + 1

/**
 * The teacher's screen at the busiest minute after a number of presses on the home page. The first press is the
 * visitor; each one after that is a simulated classmate who wasn't lost yet. The visitor's own room is untouched.
 */
export function heroClass(presses: number) {
  const ids = [visitor, ...classmates].slice(0, presses)
  const state = ids.length ? reduce(joined, { type: 'tap', code, anonId: visitor, id: 'preview-tap' }, now).state : joined
  const room = state.rooms[code]
  const mine = room.taps.find((t) => t.anonId === visitor)
  const others = mine ? ids.slice(1).map((anonId) => ({ ...mine, anonId, id: `preview-${anonId}` })) : []
  return teacherView({ ...state, rooms: { ...state.rooms, [code]: { ...room, taps: [...room.taps, ...others] } } }, code, now)!
}
