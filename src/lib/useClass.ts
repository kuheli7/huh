import { LECTURE, visibleTaps } from './lecture'
import { allTaps, classSize, currentMinute } from './state'
import { useAppState, useNow } from './store'

/** Everything a screen needs about the class right now. */
export function useClass() {
  const s = useAppState()
  const now = useNow(500)
  const minute = currentMinute(s.clock, now)
  const taps = visibleTaps(allTaps(s), minute)
  return { s, now, minute, taps, size: classSize(s), over: minute >= LECTURE.length }
}
