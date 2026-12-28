import { ArrowRight, CirclePlay } from 'lucide-react'
import { useState } from 'react'
import { Art, Bell, Logo, RollingCount, ThemeToggle } from '../components/ui'
import { initialEngine, reduce, teacherView } from '../lib/engine'
import { clockLabel, perMinute, questionsFor } from '../lib/lecture'
import { ALERT_DEMOS, SCENARIOS } from '../lib/scenarios'
import { DemoClassSize } from './DemoBar'
import '@fontsource/caveat/latin-700.css'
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
const explanation = preview.revisit[0].explanations[0]
const checkTopic = SCENARIOS.DB4K.lecture.topics.find((t) => t.name === 'Partial dependency')
const [check] = questionsFor(checkTopic?.check)
const taps = preview.bars.map(({ count }) => count === 'few' ? 1 : count)
const peak = Math.max(...taps)

function scrollToSection(id: 'how' | 'teachers') {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' })
}

function ClassStrip({ sample }: { sample: typeof preview }) {
  // One midpoint between minutes keeps the sparkline dense without adding future minutes.
  const minutes = sample.bars.map(({ count }) => count === 'few' ? 1 : count)
  const bars = minutes.flatMap((count, i) => i ? [(minutes[i - 1] + count) / 2, count] : [count])
  return (
    <a className="hero-count" href="#/demo">
      <div>
        <span className="hero-label">
          <span className="live-dot" aria-hidden />
          Class demo<span className="sr-only"> (simulated data)</span>
        </span>
        <strong aria-live="polite" aria-atomic="true">
          <RollingCount label={sample.lostLabel} /> of {sample.size} students are lost
        </strong>
      </div>
      <div className="hero-graph" aria-hidden>
        {bars.map((count, i) => (
          <span
            key={i}
            style={{ height: `${12 + 88 * count / peak}%`, animationDelay: `${i * 320 / bars.length}ms` }}
          />
        ))}
      </div>
      <span className="hero-now">Now</span>
    </a>
  )
}

function LecturePreview() {
  return (
    <div className="landing-laptop">
      <div className="card landing-screen">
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
            <p className="landing-intro">Tap once to tell your teacher <br />you're lost. Your name stays private.</p>
            <p className="landing-revision">Your teacher sees the tap in class. Later, it comes back to you as a practice question.</p>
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
          <ClassStrip sample={sample} />
        </section>

        <section id="how" className="landing-how">
          <h2>How it works</h2>
          <div className="landing-steps">
            <div>
              <div className="landing-phone">
                <span className="bell small" aria-hidden="true"><span>I'm lost</span></span>
              </div>
              <h3>Tap when lost</h3>
            </div>
            <div>
              <div className="card landing-example">
                <p>{explanation.text}</p>
                <span className="chip">Helped {explanation.helped}</span>
              </div>
              <h3>A classmate explains</h3>
            </div>
            <div>
              <div className="card landing-example">
                <Art name="mascot-peek" width={640} height={400} />
                <div>
                  <span className="landing-when">3 weeks later</span>
                  <strong>{checkTopic?.name}</strong>
                  <p className="landing-question">Key: (order_id, product_id). Which column needs only part of it?</p>
                </div>
                {check && (
                  <div className="landing-answers">
                    {check.options.slice(0, 2).map((option) => (
                      <span key={option} className="btn ghost">{option}</span>
                    ))}
                  </div>
                )}
              </div>
              <h3>It comes back as practice</h3>
            </div>
          </div>
        </section>

        <section className="landing-classes">
          <h2>One button, any size of class</h2>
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
            <p>Counts, never names.</p>
            <a className="btn" href="#/teacher">Start a lecture</a>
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
