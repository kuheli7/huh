import { describe, expect, it } from 'vitest'
import { caughtInTime } from './evaluate'

function series(...minutes: number[]) {
  return Array.from({ length: 15 }, (_, minute) => minutes.includes(minute))
}

describe('caught in time', () => {
  it('counts only the starts of consecutive runs, even across topic boundaries', () => {
    const alerts = series(5, 6, 7, 12)
    expect(caughtInTime(alerts, 4, 9, 5)).toBe(true)
    expect(caughtInTime(alerts, 6, 9, 6)).toBe(false)
    expect(caughtInTime(alerts, 10, 15, 10)).toBe(true)
  })

  it('includes onset plus three minutes and excludes the next minute and the topic end', () => {
    const alerts = series(7)
    expect(caughtInTime(alerts, 2, 9, 4)).toBe(true)
    expect(caughtInTime(alerts, 2, 9, 3)).toBe(false)
    expect(caughtInTime(alerts, 2, 7, 4)).toBe(false)
  })

  it('ignores an early episode but still checks for a later start', () => {
    expect(caughtInTime(series(5, 6), 5, 10, 6)).toBe(false)
    expect(caughtInTime(series(5, 6, 8), 5, 10, 6)).toBe(true)
  })
})
