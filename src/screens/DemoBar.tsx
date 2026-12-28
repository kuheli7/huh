import { Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { clockLabel, shownCount } from '../lib/lecture'
import { myCode, useTeacherView } from '../lib/store'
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
      {!v.over && (
        <button type="button" className="link" disabled={pending} onClick={() => send({ type: 'clock', code, action: 'end' })}>
          End class
        </button>
      )}
      {v.day < 21 && (
        <button type="button" className="link" disabled={pending} onClick={() => send({ type: 'day', code, day: 21 })}>
          Jump 3 weeks
        </button>
      )}
      <button type="button" className="link" disabled={pending} onClick={() => send({ type: 'restart', code })}>
        Restart
      </button>
      {note && <span className="muted" role="status">{note}</span>}
    </div>
  )
}

/** A thin bar on every app screen: this is a demo with a simulated class. */
export default function DemoBar() {
  const [open, setOpen] = useState(false)
  const code = myCode()
  const v = useTeacherView(code)
  // A real lecture, with no simulated class, is not a demo: no banner and no controls for students to find.
  if (v && v.simulated === 0) return null
  return (
    <div className="demobar">
      <div className="demobar-row">
        <span aria-live="polite">
          Demo{v && <span className="demobar-detail"> class, {shownCount(v.simulated).toLowerCase()} simulated students</span>}
        </span>
        <button type="button" className="link" aria-expanded={open} aria-pressed={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide controls' : 'Controls'}
        </button>
        <a className="link" href={`#/demo?code=${encodeURIComponent(code)}`}>
          Side by side
        </a>
      </div>
      {open && <DemoControls key={code} />}
    </div>
  )
}
