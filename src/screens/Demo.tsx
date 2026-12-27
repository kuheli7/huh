import { useEffect } from 'react'
import { Logo, ThemeToggle } from '../components/ui'
import { play } from '../lib/state'
import { getState, update } from '../lib/store'
import { DemoControls } from './DemoBar'
import './demo.css'

const base = import.meta.env.BASE_URL

/** The student's phone and the teacher's screen side by side, sharing one simulated class. */
export default function Demo() {
  useEffect(() => {
    const s = getState()
    if (!s.clock.running && s.taps.length === 0 && s.clock.startMinute < 50) update((st) => play(st, Date.now()))
  }, [])

  return (
    <div className="demo">
      <header className="demo-top">
        <Logo />
        <div className="demo-intro">
          <h1>Tap I'm lost on the phone. Watch the teacher's screen.</h1>
        </div>
        <ThemeToggle />
      </header>
      <DemoControls full />
      <div className="frames">
        <figure className="frame phone">
          <iframe src={`${base}#/class?embed`} title="Student's phone" />
          <figcaption>Student</figcaption>
        </figure>
        <figure className="frame laptop">
          <iframe src={`${base}#/teacher?embed`} title="Teacher's screen" />
          <figcaption>Teacher</figcaption>
        </figure>
      </div>
    </div>
  )
}
