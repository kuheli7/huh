import { useCallback, useEffect, useRef, useState } from 'react'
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

/** Calls back once each time the alert goes from off to on, never for an alert that was already on when the page opened. */
function useNewAlert(v: TeacherView | null, onAlert: (v: TeacherView) => void) {
  const was = useRef<boolean | null>(null)
  const alert = v ? v.alert && !v.over : null
  useEffect(() => {
    const fresh = was.current === false && alert === true
    was.current = alert
    if (fresh && v) onAlert(v)
  }, [alert, v, onAlert])
}

let audio: AudioContext | undefined

/** Two soft notes. No sound file to load, so it plays at once. */
function chime() {
  if (!audio) return
  for (const [note, start] of [[587, 0], [880, 0.18]]) {
    const at = audio.currentTime + start
    const tone = audio.createOscillator()
    const level = audio.createGain()
    tone.frequency.value = note
    level.gain.setValueAtTime(0, at)
    level.gain.linearRampToValueAtTime(0.25, at + 0.02)
    level.gain.exponentialRampToValueAtTime(0.001, at + 0.7)
    tone.connect(level).connect(audio.destination)
    tone.start(at)
    tone.stop(at + 0.75)
  }
}

/** Off on every page load: the laptop may be playing through the room's speakers. */
export function useAlertSound(v: TeacherView | null) {
  const [on, setOn] = useState(false)
  useNewAlert(v, useCallback(() => { if (on) chime() }, [on]))
  const toggle = async () => {
    if (!on) {
      audio ??= new AudioContext() // browsers only allow sound after a press, and this is one
      await audio.resume()
      chime()
    }
    setOn(!on)
  }
  return { on, toggle }
}

/** Tells the teacher about a new alert while the page is behind their slides. On screen, a phone only buzzes. */
export function useAlertNotification(v: TeacherView | null) {
  const [state, setState] = useState(notifyState)
  const [failed, setFailed] = useState(false)
  useNewAlert(v, useCallback((now: TeacherView) => {
    if (state !== 'on') return
    if (!document.hidden) {
      navigator.vibrate?.([120, 80, 120])
      return
    }
    const { title, body } = alertMessage(now)
    void navigator.serviceWorker.ready
      .then((worker) => worker.showNotification(title, { body, tag: `huh-${now.code}`, icon: 'icons/192.png', data: { url: window.location.href } }))
      .catch(() => setFailed(true))
  }, [state]))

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
