import { useState } from 'react'
import { initialEngine, reduce, teacherView } from '../lib/engine'

/** A demo class's size, from a preview join that never touches the shared room. */
export function useClassSize(code: string) {
  const [size] = useState(() => {
    const { state } = reduce(initialEngine(), { type: 'join', code, anonId: 'preview' }, 0)
    return teacherView(state, code, 0)?.size
  })
  return size
}
