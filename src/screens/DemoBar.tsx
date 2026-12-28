import { Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { clockLabel, shownCount } from '../lib/lecture'
import { go, myCode, useTeacherView } from '../lib/store'
import { SPEEDS } from './demoSteps'
import { useClassSize } from './useClassSize'
import { useDemoCommand } from './useDemoCommand'
import './demo.css'

/** Preview the class with one visitor without joining the actual room. */
export function DemoClassSize({ code }: { code: string }) {
  const size = useClassSize(code)
  return size === undefined ? null : <span className="chip">{shownCount(size)} students</span>
}

export function DemoControls() {
  const code = myCode()
  const v = useTeacherView(code)
  const { pending, note, send } = useDemoCommand()
  if (!v) return null
  // While the class waits for a tap, the clock is technically running: show Play, which goes on without it.
  const playing = v.running && !v.holding
  const speed = SPEEDS.reduce((a, b) => Math.abs(a - v.msPerMinute) < Math.abs(b - v.msPerMinute) ? a : b)
  return (
    <div className="demo-controls">
      <span className="demo-clock" aria-live="polite" aria-atomic="true">
        {v.over ? 'Class over' : clockLabel(v.lecture, v.minute)}
        {v.day > 0 && <span className="muted">, {v.day} {v.day === 1 ? 'day' : 'days'} later</span>}
        {v.holding && <span className="demo-wait muted">Waiting for a tap</span>}
      </span>
      {!v.over && (
        <button
          type="button"
          className="icon-btn"
          aria-label={playing ? 'Pause the lecture clock' : v.holding ? 'Go on without tapping' : 'Play the lecture clock'}
          aria-pressed={playing}
          disabled={pending}
          onClick={() => send({ type: 'clock', code, action: playing ? 'pause' : 'play' })}
        >
          {playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        </button>
      )}
      {!v.over && (
        <select className="demo-speed" aria-label="Playback speed" value={speed} disabled={pending}
          onChange={(e) => send({ type: 'clock', code, action: 'speed', msPerMinute: Number(e.target.value) })}>
          {SPEEDS.map((ms) => <option key={ms} value={ms}>1 min = {ms / 1000} s</option>)}
        </select>
      )}
      <button type="button" className="link" disabled={pending} onClick={() => send({ type: 'restart', code })}>
        Start again
      </button>
      <a className="link" href={`#/demo?code=${encodeURIComponent(code)}`}>See both screens</a>
      {note && <span className="muted" role="status">{note}</span>}
    </div>
  )
}

const LATER = 21

function timeLeft(ms: number) {
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** The one bar on every demo screen: how long the class still runs, and one button to what comes next. */
export default function DemoBar() {
  const [open, setOpen] = useState(false)
  const code = myCode()
  const v = useTeacherView(code)
  const { pending, note, send } = useDemoCommand()
  // A real lecture is not a demo: no bar, and nothing for students to skip.
  if (v && !v.demo) return null
  const later = !!v && v.day >= LATER
  const status = !v || v.notStarted ? 'Demo class'
    : later ? '3 weeks later'
    : v.over ? 'Class is over'
    : v.holding ? 'Demo is waiting for a tap'
    : v.running ? `Demo ends in ${timeLeft(v.msLeft)}`
    : 'Demo paused'
  const next = async () => {
    if (later) await send({ type: 'restart', code })
    else if (!v?.over) await send({ type: 'clock', code, action: 'end' })
    else if (await send({ type: 'day', code, day: LATER }) && !window.location.hash.startsWith('#/teacher')) go('/moments')
  }
  return (
    <div className="demobar">
      <div className="demobar-row">
        <span className="demobar-status">{status}</span>
        {v && !v.notStarted && (
          <button type="button" className="demobar-next" disabled={pending} onClick={next}>
            {later ? 'Start again' : v.over ? 'Skip 3 weeks' : 'Skip to the end'}
          </button>
        )}
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Less' : 'More'}
        </button>
      </div>
      {note && <p className="muted" role="status">{note}</p>}
      {open && <DemoControls key={code} />}
    </div>
  )
}
