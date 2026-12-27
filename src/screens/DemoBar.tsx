import { Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { LECTURE, clockLabel } from '../lib/lecture'
import { pause, play, setDay, setMinute } from '../lib/state'
import { resetDemo, update } from '../lib/store'
import { useClass } from '../lib/useClass'
import './demo.css'

/** Play, pause and jump the simulated lecture. Shared by the demo bar and the side-by-side page. */
export function DemoControls({ full = false }: { full?: boolean }) {
  const { s, minute, over } = useClass()
  const running = s.clock.running && !over
  return (
    <div className={`demo-controls ${full ? 'full' : ''}`}>
      <span className="demo-clock" aria-live="off">
        {over ? 'Class over' : clockLabel(LECTURE, minute)}
        {s.day > 0 && <span className="muted">, {s.day} days later</span>}
      </span>
      {!over && (
        <button
          type="button"
          className="icon-btn"
          aria-label={running ? 'Pause the lecture clock' : 'Play the lecture clock'}
          onClick={() => update((st) => (running ? pause(st, Date.now()) : play(st, Date.now())))}
        >
          {running ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        </button>
      )}
      {!over && (
        <button type="button" className="link" onClick={() => update((st) => setMinute(st, LECTURE.length, Date.now()))}>
          End class
        </button>
      )}
      {s.day < 21 && (
        <button
          type="button"
          className="link"
          onClick={() => update((st) => setDay(setMinute(st, LECTURE.length, Date.now()), 21))}
        >
          Jump 3 weeks
        </button>
      )}
      <button
        type="button"
        className="link"
        onClick={() => {
          sessionStorage.removeItem('huh:me')
          resetDemo()
        }}
      >
        Restart
      </button>
    </div>
  )
}

/** A thin bar on every app screen: this is a demo with a simulated class. */
export default function DemoBar() {
  const [open, setOpen] = useState(false)
  return (
    <div className="demobar">
      <div className="demobar-row">
        <span>Demo class, 31 simulated students</span>
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide controls' : 'Controls'}
        </button>
        <a className="link" href="#/demo">
          Side by side
        </a>
      </div>
      {open && <DemoControls />}
    </div>
  )
}
