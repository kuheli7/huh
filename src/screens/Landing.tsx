import { ArrowRight, BellRing, CirclePlay, Lightbulb, ListChecks } from 'lucide-react'
import '@fontsource/caveat/latin-700.css'
import { useState } from 'react'
import { Art, Bell, Logo, RollingCount, ThemeToggle } from '../components/ui'
import { initialEngine, reduce, teacherView } from '../lib/engine'
import { clockLabel, perMinute } from '../lib/lecture'
import { ALERT_DEMOS, SCENARIOS } from '../lib/scenarios'
import { DemoClassSize } from './DemoBar'
import HowItWorks from './HowItWorks'
import './landing.css'

// Preview a tap at the busiest minute without joining or changing the visitor's room.
function lecturePreview() {
  const { code, lecture, seedTaps, startMinute, msPerMinute } = SCENARIOS.DB4K
  const counts = perMinute(seedTaps, lecture.length - 1)
  const minute = counts.indexOf(Math.max(...counts))
  const now = (minute - startMinute) * msPerMinute
  const anonId = 'preview'
  const joined = reduce(initialEngine(), { type: 'join', code, anonId }, 0)
  const tapped = reduce(joined.state, { type: 'tap', code, anonId, id: 'preview-tap' }, now)
  return { before: teacherView(joined.state, code, now)!, preview: teacherView(tapped.state, code, now)! }
}

const { before, preview } = lecturePreview()
const taps = preview.bars.map(({ count }) => count === 'few' ? 1 : count)
const peak = Math.max(...taps)

/** The teacher's count and the last half hour of taps, in the hero's left column. Pressing the bell adds a tap. */
function HeroStrip({ sample }: { sample: typeof preview }) {
  return (
    <a className="hero-strip" href="#/demo">
      <span className="hero-strip-label">
        <span className="live-dot" aria-hidden />Teacher's screen <span className="muted">(simulated class)</span>
      </span>
      <strong aria-live="polite" aria-atomic="true">
        <RollingCount label={sample.lostLabel} /> of {sample.size} lost
      </strong>
      <span className="hero-strip-bars" aria-hidden>
        {sample.bars.map(({ count, hot }, i) => (
          <span key={i} className={hot ? 'hot' : undefined}
            style={{ height: `${10 + 90 * (count === 'few' ? 1 : count) / peak}%`, animationDelay: `${i * 14}ms` }} />
        ))}
      </span>
    </a>
  )
}

function scrollToSection(id: 'how' | 'teachers') {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' })
}

function LecturePreview() {
  return (
    <div className="landing-laptop">
      <div className="card landing-screen">
        <span className="demo-tag">Simulated class</span>
        <strong>{preview.lostLabel} of {preview.size} lost</strong>
        <p>{preview.topic.name}</p>
        <div className="landing-bars" aria-hidden="true">
          {taps.map((count, minute) => (
            <div
              key={minute}
              className={preview.bars[minute].hot ? 'landing-spike' : undefined}
              style={{ height: `${(count / peak) * 100}%` }}
            />
          ))}
        </div>
        <div className="landing-times" style={{ gridTemplateColumns: `repeat(${taps.length}, minmax(0, 1fr))` }}>
          {[0, 10, 20].map((minute) => (
            <span key={minute} style={{ gridColumn: minute + 1 }}>
              {clockLabel(preview.lecture, minute)}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function Landing() {
  const [pressed, setPressed] = useState(false)
  const sample = pressed ? preview : before
  return (
    <div className="landing">
      <header className="landing-header">
        <Logo />
        <nav>
          <button type="button" className="link nav-extra" onClick={() => scrollToSection('how')}>
            How it works
          </button>
          <button type="button" className="link nav-extra" onClick={() => scrollToSection('teachers')}>
            For teachers
          </button>
          <a className="link" href="#/join">Join a class</a>
          <ThemeToggle />
        </nav>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-copy">
            <h1>
              Wait, what <br />was <em>that?</em>
            </h1>
            <p>
              <span className="intro-long">Tap when you're lost. Your teacher sees the count, never your name. Later, you get a practice question.</span>
              <span className="intro-short">Tap when lost. No names.<br />A practice question comes later.</span>
            </p>
            <div className="landing-actions">
              <a className="btn" href="#/demo">
                Try the demo <ArrowRight size="1.1em" strokeWidth={3} aria-hidden />
              </a>
              <a className="link" href="#how" onClick={(event) => {
                event.preventDefault()
                scrollToSection('how')
              }}>
                <CirclePlay size="1.65em" aria-hidden /> See how it works
              </a>
            </div>
            <HeroStrip sample={sample} />
          </div>
          <div className="landing-art">
            <Art name="hero" width={1400} height={933} />
            <div className="hero-note" aria-hidden>
              press me!
              <svg viewBox="0 0 70 80">
                <path d="M6 4 Q1 40 62 73 M39 72 L63 74 56 51" />
              </svg>
            </div>
            <svg className="hero-marks" viewBox="0 0 50 64" aria-hidden>
              <path d="M4 24 21 4 M12 36 44 24 M13 51 40 59" />
            </svg>
            <Bell className="hero-bell" aria-pressed={pressed} onClick={() => setPressed(!pressed)} />
          </div>
        </section>

        <HowItWorks />

        <section className="landing-classes">
          <h2>Try a simulated class</h2>
          <div className="landing-scenarios">
            {ALERT_DEMOS.map(({ code, lecture, useCase }) => (
              <article key={code} className="card">
                <h3>{lecture.course}: {lecture.title}</h3>
                <DemoClassSize code={code} />
                <p className="muted">{useCase}</p>
                <a className="link" href={`#/demo?code=${code}`}>
                  Try it<span className="sr-only"> in the {lecture.course} demo</span>
                </a>
              </article>
            ))}
          </div>
        </section>

        <section id="teachers" className="landing-teachers">
          <div className="landing-copy">
            <h2>See when your class gets lost</h2>
            <ul className="teacher-points">
              <li><BellRing size={20} aria-hidden /> An alert when the room is lost, not for one stray tap</li>
              <li><Lightbulb size={20} aria-hidden /> The top reason, with a hint on what to change</li>
              <li><ListChecks size={20} aria-hidden /> After class: what to revisit, and explanations to tick</li>
            </ul>
            <p className="muted teacher-note">Counts, never names. No sign-up.</p>
            <div className="teacher-actions">
              <a className="btn" href="#/teacher">Start a lecture</a>
              <a className="link" href="#/demo?code=DB4K">See the teacher's screen</a>
            </div>
          </div>
          <LecturePreview />
        </section>
      </main>

      <footer className="landing-footer">
        <p>Demo classes use simulated students. The creature art was made with AI image tools.</p>
        <nav aria-label="About the demo">
          <a className="link" href="#/how">How it's built</a>
          <a className="link" href="#/evaluation">Evaluation</a>
        </nav>
        <p>Built for ConstructEd 2026</p>
      </footer>
    </div>
  )
}
