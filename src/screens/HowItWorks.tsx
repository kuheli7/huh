import { Bookmark, Check, Lightbulb, Pause, Play, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Art } from '../components/ui'
import { clockLabel, perMinute } from '../lib/lecture'
import { reducedMotion } from '../lib/motion'
import { SCENARIOS } from '../lib/scenarios'
import './howitworks.css'

const { lecture, seedTaps, sim } = SCENARIOS.DB4K
// The story's tap lands where the demo waits for one, not where its run-up starts.
const startMinute = SCENARIOS.DB4K.holdAt ?? SCENARIOS.DB4K.startMinute
const topic = lecture.topics.find((t) => t.name === 'Partial dependency')!
// A story-only example: the demo's own practice questions stay unseen until the visitor reaches them.
const question = { key: '(member_id, book_id)', options: ['due_date', 'book_title'], answer: 1 }
const explanation = 'If the key is (roll no, subject), name only needs roll no.'
const minutes = perMinute(seedTaps, startMinute)
// Include the visitor's tap in the last minute, just as in the hero preview.
minutes[startMinute] += 1
const lost = minutes[startMinute - 1] + minutes[startMinute]

function Tap() {
  return (
    <div className="story-phone">
      <strong>{topic.name}</strong>
      <div className="story-dome">
        <span className="bell">I'm lost<span className="bell-ripple" /></span>
        <span className="story-plus" aria-hidden>+1</span>
      </div>
      <span className="chip story-saved">
        <Bookmark size="1.1em" aria-hidden />Saved at {clockLabel(lecture, startMinute)}
      </span>
    </div>
  )
}

function Count() {
  return (
    <div className="story-screen">
      <p>{topic.name}</p>
      <strong>
        <span className="odometer" role="img" aria-label={String(lost)}>
          <span className="reel"><span data-old={lost - 1}>{lost}</span></span>
        </span> of {sim.length + 1} lost
      </strong>
      <div className="story-chart" aria-hidden>
        <span>Alert level</span>
        {minutes.map((count, minute) => (
          <i key={minute} style={{ height: `${Math.max(10, count * 20)}%` }} />
        ))}
      </div>
      <div className="story-hint">
        <Lightbulb size="1.4em" aria-hidden />Try a different example
      </div>
    </div>
  )
}

function Explanation() {
  return (
    <div className="story-note">
      <p>
        {explanation.split(' ').map((word, i) => (
          <span key={i} style={{ animationDelay: `${340 + i * 125}ms` }}>{word} </span>
        ))}
      </p>
      <img
        src={`${import.meta.env.BASE_URL}demo/marks-table.svg`}
        alt="Roll no 17 has different marks in maths and history, but the name is Mira in both rows."
        width={640}
        height={310}
      />
      <span className="chip story-checked">
        <Check size="1.2em" strokeWidth={3} aria-hidden />Verified by your teacher
      </span>
    </div>
  )
}

function Practice() {
  return (
    <div className="story-practice">
      <span className="muted">3 weeks later</span>
      <strong>{topic.name}</strong>
      <p>Key: {question.key}. Which column needs only part of it?</p>
      <div className="story-answers">
        {question.options.map((option, i) => (
          <span key={option} className={i === question.answer ? 'story-right' : 'story-wrong'}>{option}</span>
        ))}
      </div>
      <div className="story-result">
        <span aria-hidden><X size="1.15em" />Not quite</span>
        <span>
          <Check size="1.15em" strokeWidth={3} aria-hidden />
          <span className="sr-only">{question.options[question.answer]}. </span>That's right
        </span>
      </div>
    </div>
  )
}

const steps = [
  { label: 'Tap when lost', detail: 'Your name is never sent.', Scene: Tap },
  { label: 'Your teacher sees the count', detail: 'Counts, never names.', Scene: Count },
  { label: 'A classmate explains', detail: 'Your teacher ticks the right ones.', Scene: Explanation },
  { label: 'It comes back as practice', detail: 'Only your first try counts.', Scene: Practice },
]

export default function HowItWorks() {
  const section = useRef<HTMLElement>(null)
  const [reduced, setReduced] = useState(reducedMotion)
  const [visible, setVisible] = useState(false)
  const [playback, setPlayback] = useState<'playing' | 'paused' | 'still'>('playing')
  const [{ step, previous, run }, setFrame] = useState({ step: 0, previous: -1, run: 0 })
  const paused = playback !== 'playing'
  const animate = !reduced && playback !== 'still'
  const Scene = steps[step].Scene
  const Previous = steps[previous]?.Scene

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(preference.matches)
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (reduced || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(([entry]) => {
      const inView = entry.intersectionRatio >= 0.4
      setVisible(inView)
      if (inView) setFrame((frame) => ({ step: 0, previous: -1, run: frame.run + 1 }))
    }, { threshold: 0.4 })
    observer.observe(section.current!)
    return () => observer.disconnect()
  }, [reduced])

  function show(next: number) {
    // A paused reader can inspect any complete scene without starting the clock.
    if (paused) setPlayback('still')
    setFrame({ step: next, previous: !paused && !reduced && visible ? step : -1, run: run + 1 })
  }

  return (
    <section id="how" className="landing-how" ref={section} data-motion={animate} data-running={visible && !paused}>
      <h2>How it works</h2>
      <div className="story">
        <figure className="story-example">
          <div className="story-stage">
            <Art className="story-mascot" name="mascot-peek" width={640} height={400} />
            {Previous && animate && (
              <div
                key={run - 1}
                className="story-scene"
                aria-hidden
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) setFrame({ step, previous: -1, run })
                }}
              >
                <Previous />
              </div>
            )}
            <div key={run} className="story-scene">
              <Scene />
            </div>
          </div>
          <figcaption>
            Simulated class
            {!reduced && (
              <button
                type="button"
                className="icon-btn story-toggle"
                aria-label={paused ? 'Play the story' : 'Pause the story'}
                onClick={() => setPlayback(paused ? 'playing' : 'paused')}
              >
                {paused ? <Play fill="currentColor" aria-hidden /> : <Pause fill="currentColor" aria-hidden />}
              </button>
            )}
          </figcaption>
        </figure>
        <div className="story-controls">
          <ol>
            {steps.map(({ label, detail }, i) => (
              <li key={label}>
                <button
                  type="button"
                  className="story-step"
                  aria-label={label}
                  aria-describedby={step === i ? 'story-detail' : undefined}
                  aria-current={step === i ? 'step' : undefined}
                  onClick={() => show(i)}
                >
                  <span className="story-number">{i + 1}</span>
                  <span className="story-copy">
                    {label}
                    {step === i && (
                      <>
                        <span id="story-detail" className="story-detail">{detail}</span>
                        {!reduced && (
                          <span className="story-track" aria-hidden>
                            <span key={run} onAnimationEnd={() => {
                              if (visible && !paused) show((step + 1) % steps.length)
                            }} />
                          </span>
                        )}
                      </>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <span className="sr-only" aria-live="polite" aria-atomic="true">{steps[step].label}</span>
        </div>
      </div>
    </section>
  )
}
