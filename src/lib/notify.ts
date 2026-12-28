import { useEffect, useRef, useState } from 'react'
import type { TeacherView } from './engine'

const KEY = 'huh:notify'

export type NotifyState = 'unsupported' | 'blocked' | 'off' | 'on'

export function notifyState(): NotifyState {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && localStorage.getItem(KEY) === '1' ? 'on' : 'off'
}

/** What the teacher's phone or laptop shows. A count and the topic, never who. */
export function alertMessage(v: Pick<TeacherView, 'lostLabel' | 'size' | 'topic' | 'suggestion'>) {
  return { title: `${v.lostLabel} of ${v.size} lost`, body: [`${v.topic.name}.`, v.suggestion].filter(Boolean).join(' ') }
}

async function turnOn(): Promise<NotifyState> {
  if (await Notification.requestPermission() === 'granted') {
    // Phones only allow notifications that come from a service worker.
    await navigator.serviceWorker.register(new URL('sw.js', document.baseURI))
    localStorage.setItem(KEY, '1')
  }
  return notifyState()
}

/** Tells the teacher about a new alert while the page is behind their slides. On screen, a phone only buzzes. */
export function useAlertNotification(v: TeacherView | null) {
  const [state, setState] = useState(notifyState)
  const [failed, setFailed] = useState(false)
  const was = useRef<boolean | null>(null)
  const alert = v ? v.alert && !v.over : null

  useEffect(() => {
    const fresh = was.current === false && alert === true
    was.current = alert
    if (!fresh || !v || state !== 'on') return
    if (!document.hidden) {
      navigator.vibrate?.([120, 80, 120])
      return
    }
    const { title, body } = alertMessage(v)
    void navigator.serviceWorker.ready
      .then((worker) => worker.showNotification(title, { body, tag: `huh-${v.code}`, icon: 'favicon.svg', data: { url: window.location.href } }))
      .catch(() => setFailed(true))
  }, [alert, state, v])

  const toggle = async () => {
    setFailed(false)
    if (state === 'on') {
      localStorage.removeItem(KEY)
      setState(notifyState())
      return
    }
    try {
      setState(await turnOn())
    } catch {
      setFailed(true)
    }
  }
  return { state, failed, toggle }
}
