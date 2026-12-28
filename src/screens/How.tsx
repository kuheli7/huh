import { ArrowRight, Bookmark, ChartColumn, MessageSquare, Server } from 'lucide-react'
import { Art, Logo, ThemeToggle } from '../components/ui'
import { config } from '../data/evaluation.json'
import { initialEngine, teacherView } from '../lib/engine'
import { daysBetween, DETECTOR, PRIVACY_FLOOR, reviewDays, WINDOW } from '../lib/lecture'
import { DEFAULT_CODE } from '../lib/scenarios'
import { live } from '../lib/remote'
import './how.css'

// Describe the built-in demos without joining a room or reading a live class.
const demo = initialEngine()
const { lecture, simulated: lectureStudents } = teacherView(demo, DEFAULT_CODE, 0)!
const labStudents = teacherView(demo, 'LAB7', 0)!.simulated
const hallStudents = teacherView(demo, 'ECO1', 0)!.simulated
const [first, second, last] = reviewDays(lecture)
const exam = daysBetween(lecture.date, lecture.examDate)

function TapFlow() {
  return (
    <div
      className="card how-flow"
      role="img"
      aria-label="A phone sends a tap command to the engine. One reducer checks it. The teacher sees class counts and the student sees their own moments."
    >
      <div className="how-phone">
        <span className="bell small"><span>I'm lost</span></span>
      </div>
      <ArrowRight aria-hidden />
      <div className="how-step">
        <MessageSquare aria-hidden />
        Command
      </div>
      <ArrowRight aria-hidden />
      <div className="how-step">
        <Server aria-hidden />
        Engine
        <span className="muted">One reducer</span>
      </div>
      <div className="how-views">
        <div>
          <ChartColumn aria-hidden />
          <strong>Teacher</strong>
          Class counts
        </div>
        <div>
          <Bookmark aria-hidden />
          <strong>Student</strong>
          Own moments
        </div>
      </div>
    </div>
  )
}

function Spike() {
  return (
    <div className="how-spike" aria-hidden="true">
      <svg viewBox="0 0 300 92" fill="none" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M4 72H296" stroke="var(--ink-2)" strokeWidth="2" strokeDasharray="4 6" />
        <path d="M4 76L32 70L54 77L80 64L103 73L123 71L146 79L170 68L187 72M252 71L274 76L296 68" stroke="var(--bar)" />
        <path d="M187 72L201 58L219 10L238 53L252 71" stroke="var(--accent)" />
        <circle cx="219" cy="10" r="6" fill="var(--accent)" />
      </svg>
      <span>Usual level</span>
      <strong>Spike</strong>
    </div>
  )
}

export default function How() {
  return (
    <div className="how-page">
      <header className="how-header">
        <Logo />
        <nav>
          <a className="link" href="#/">Back home</a>
          <ThemeToggle />
        </nav>
      </header>

      <main>
        <h1>How it’s built</h1>
        <section className="how-intro">
          <h2>One tap, one message</h2>
          <p>
            Tap “I’m lost” and the engine checks your tap and saves the topic and time.
            {live ? ' Your tap goes to the class server.' : <>
              The hosted demo runs the engine in your browser with simulated latency.
              A class you start yourself uses the same engine on a real WebSocket server.
            </>}
          </p>
          <Art name="mascot-peek" width={640} height={400} />
          <TapFlow />
        </section>

        <section className="how-row">
          <h2>What the teacher sees</h2>
          <div>
            <p>
              Your tab sends a random ID with your tap. The engine leaves student IDs out of the teacher’s view.
              It sends counts, reason categories, explanations and group results from checks.
              Positive tap, reason and check counts under {PRIVACY_FLOOR} appear as “a few”.
            </p>
            <p>
              In small rooms, timing can give someone away. A detail in an explanation can too.
              Notes stay in this browser profile. {live ? 'The server holds the class in memory.' : 'The hosted demo also stores the room here.'}
            </p>
          </div>
        </section>

        <section className="how-row">
          <div>
            <h2>When the alert fires</h2>
            <Spike />
          </div>
          <div>
            <p>
              The {WINDOW}-minute count must reach at least <strong>{DETECTOR.floor} students</strong>,{' '}
              <strong>{DETECTOR.minShare * 100}% of the room</strong> and <strong>{DETECTOR.lift} times the usual level</strong>.
              That level is the median of earlier {WINDOW}-minute counts, with a minimum of {DETECTOR.prior * 100}% of the class.
              Each student counts once per window. That is the suggested limit. A teacher can keep it or set their own, never below {PRIVACY_FLOOR}.
            </p>
            <p>
              We compared this adaptive rule with a simple rule that skips the usual level
              and a {config.fixedShare * 100}% rule with a minimum of {config.privacyFloor} students.
            </p>
            <a className="link" href="#/evaluation">See how the rules compare</a>
          </div>
        </section>

        <section className="how-row">
          <h2>Did the example help?</h2>
          <p>
            When the teacher chooses “Going over it again”, the engine asks recent tappers “Better now?”
            The teacher sees how the group responded. After class, a classmate can explain the idea in a line
            and the teacher can check it.
          </p>
        </section>

        <section className="how-row">
          <h2>Coming back before the exam</h2>
          <p>
            In the demo lecture, checks fall on day {first}, in week {second / 7} and {exam - last} days before the exam.
            Where a topic has an application question, the engine asks you to use the idea and explains your answer.
            A fuzzy topic comes back sooner if there’s time.
          </p>
        </section>

        <section className="how-row">
          <h2>What is simulated</h2>
          <div>
            <ul className="how-classes" aria-label="Made-up students in each demo">
              <li className="chip">Lecture · {lectureStudents}</li>
              <li className="chip">Lab · {labStudents}</li>
              <li className="chip">Hall · {hallStudents}</li>
            </ul>
            <p>
              These are simulated classmates before you join. The demo explanations are made up and the art is AI-generated.
              The hall simulator uses a fixed seed to repeat the same mix of student ability, topic difficulty, participation, stray taps and tap delays.
              Demo tabs in the same browser share data through <code>localStorage</code> and <code>BroadcastChannel</code>.
            </p>
          </div>
        </section>

        <section className="how-row">
          <h2>Next steps for real use</h2>
          <p>
            Add teacher sign-in, keep classes in a database and get exam dates from the LMS calendar.
            Run a pilot in one course. Measure how much sooner teachers respond and whether fewer moments are still fuzzy before the exam.
          </p>
        </section>
      </main>
    </div>
  )
}
