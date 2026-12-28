import { expect, it } from 'vitest'
import { heroClass, MOST_PRESSES } from './heroClass'

it('adds one lost student for every press until the whole class is lost', () => {
  const labels = Array.from({ length: MOST_PRESSES + 1 }, (_, presses) => Number(heroClass(presses).lostLabel))
  expect(labels[0]).toBe(7)
  labels.slice(1).forEach((label, i) => expect(label).toBe(labels[i] + 1))
  expect(labels.at(-1)).toBe(heroClass(0).size)
  expect(heroClass(MOST_PRESSES).size).toBe(32)
})
