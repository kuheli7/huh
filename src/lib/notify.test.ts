import { expect, it } from 'vitest'
import { alertMessage } from './notify'

it('tells the teacher how many are lost and where, never who', () => {
  const topic = { name: 'Partial dependency', start: 20 } as Parameters<typeof alertMessage>[0]['topic']
  expect(alertMessage({ lostLabel: '8', size: 32, topic, suggestion: 'Try a different example.' }))
    .toEqual({ title: '8 of 32 lost', body: 'Partial dependency. Try a different example.' })
  expect(alertMessage({ lostLabel: '8', size: 32, topic, suggestion: null }).body).toBe('Partial dependency.')
})
