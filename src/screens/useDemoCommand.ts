import { useCallback, useEffect, useState } from 'react'
import type { Command } from '../lib/engine'
import { dispatch } from '../lib/store'

/** Both demo players use the same command and error handling. */
export function useDemoCommand() {
  const [pending, setPending] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 3500)
    return () => clearTimeout(timer)
  }, [note])

  const send = useCallback(async (cmd: Extract<Command, { type: 'clock' | 'day' | 'restart' }>) => {
    setPending(true)
    setNote('')
    try {
      const result = await dispatch(cmd)
      if (!result.ok) setNote(result.note)
      return result.ok
    } catch {
      setNote('Could not reach the server.')
      return false
    } finally {
      setPending(false)
    }
  }, [])

  return { pending, note, send }
}
