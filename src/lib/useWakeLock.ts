import { useEffect } from 'react'

export function useWakeLock(running: boolean) {
  useEffect(() => {
    if (!running || !navigator.wakeLock) return
    let lock: WakeLockSentinel | undefined
    let version = 0
    async function update() {
      const request = ++version
      try {
        if (document.hidden) {
          await lock?.release()
          return
        }
        const next = await navigator.wakeLock.request('screen')
        if (request === version) lock = next
        else await next.release()
      } catch {
        // Power saving and browser permissions can prevent a wake lock.
      }
    }
    void update()
    document.addEventListener('visibilitychange', update)
    return () => {
      version++
      document.removeEventListener('visibilitychange', update)
      void lock?.release().catch(() => {})
    }
  }, [running])
}
