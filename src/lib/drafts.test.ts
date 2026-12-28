import { describe, expect, it } from 'vitest'
import { editTopics, type Draft } from './drafts'

const question = { question: 'Q', options: ['a', 'b'], answer: 0, why: ['', ''] }
const topic = (name: string): Draft => ({ name, slide: 'Idea for ' + name, questions: [question] })
const list = [topic('What a plant needs'), topic('Light reactions'), topic('Calvin cycle')]

/** Replays an edit one keystroke at a time, as the form sees it. */
function type(from: Draft[], texts: string[], dropped = new Map<string, Draft>()) {
  return texts.reduce((topics, text) => editTopics(topics, text, dropped), from)
}
const typed = (line: string) => Array.from(line, (_, i) => line.slice(0, i + 1))
const withMiddle = (middle: string) => ['What a plant needs', middle, 'Calvin cycle'].join('\n')

describe('editing the topic list', () => {
  it('brings a deleted topic back with its question when the line is typed again', () => {
    const after = type(list, [withMiddle(''), ...typed('Light reactions').map(withMiddle)])
    expect(after).toEqual(list)
  })

  it('keeps the question through deleting and retyping one letter at a time', () => {
    const letters = typed('Light reactions')
    const after = type(list, [...[...letters].reverse().map(withMiddle), withMiddle(''), ...letters.map(withMiddle)])
    expect(after).toEqual(list)
  })

  it('keeps both topics when a line is typed back in front of the next one', () => {
    const rest = 'Calvin cycle'
    const steps = typed('Light reactions').map((line) => 'What a plant needs\n' + line + rest)
    const after = type(list, ['What a plant needs\n' + rest, ...steps, withMiddle('Light reactions')])
    expect(after).toEqual(list)
  })

  it('follows a topic that is moved or reworded', () => {
    expect(type(list, ['Calvin cycle\nWhat a plant needs\nLight reactions'])).toEqual([list[2], list[0], list[1]])
    expect(type(list, [withMiddle('The light reactions')])[1]).toEqual({ ...list[1], name: 'The light reactions' })
  })

  it('does not give another list the old questions', () => {
    expect(type(list, ['Supply\nDemand\nElasticity'])).toEqual(
      ['Supply', 'Demand', 'Elasticity'].map((name) => ({ name, slide: '', questions: [] })),
    )
  })
})
