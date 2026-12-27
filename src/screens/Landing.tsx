import { Art, Logo, ThemeToggle } from '../components/ui'
import { clockLabel, LECTURE, perMinute, SEED_TAPS } from '../lib/lecture'
import './landing.css'

const taps = perMinute(SEED_TAPS, 24)
const peak = Math.max(...taps)

function scrollToSection(id: 'how' | 'teachers') {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' })
}

function LecturePreview() {
  return (
    <div className="landing-laptop">
      <div className="card landing-screen">
        <strong>9 of 32 lost</strong>
        <p>Partial dependency</p>
        <div className="landing-bars" aria-hidden="true">
          {taps.map((count, minute) => (
            <div
              key={minute}
              className={minute >= 22 ? 'landing-spike' : undefined}
              style={{ height: `${(count / peak) * 100}%` }}
            />
          ))}
        </div>
        <div className="landing-times">
          {[0, 10, 20].map((minute) => (
            <span key={minute} style={{ gridColumn: minute + 1 }}>
              {clockLabel(LECTURE, minute)}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-header">
        <Logo />
        <nav>
          <button type="button" className="link" onClick={() => scrollToSection('how')}>
            How it works
          </button>
          <button type="button" className="link" onClick={() => scrollToSection('teachers')}>
            For teachers
          </button>
          <ThemeToggle />
        </nav>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-copy">
            <h1>Wait, what was that?</h1>
            <p>Tap once when you're lost. Your name stays private.</p>
            <div className="landing-actions">
              <a className="btn" href="#/demo">Try the demo</a>
              <a className="link" href="#/join">Join a class</a>
            </div>
          </div>
          <div className="landing-art">
            <Art name="hero" width={1400} height={933} />
          </div>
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
                <p>Half the key is enough, so it's a partial dependency.</p>
                <span className="chip">Helped 5</span>
              </div>
              <h3>A classmate explains</h3>
            </div>
            <div>
              <div className="card landing-example">
                <Art name="mascot-peek" width={640} height={400} />
                <div>
                  <strong>Partial dependency</strong>
                  <p>Makes sense now?</p>
                </div>
                <div className="landing-answers">
                  <span className="btn">Yes</span>
                  <span className="btn ghost">Still fuzzy</span>
                </div>
              </div>
              <h3>It comes back before exams</h3>
            </div>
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
        <p>A demo with a simulated class of 31 made-up students. The creature art was made with AI image tools.</p>
        <p>Built for ConstructEd 2026</p>
      </footer>
    </div>
  )
}
