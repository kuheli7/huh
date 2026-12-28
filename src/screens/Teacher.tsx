import { Bookmark, BookmarkCheck, Check, ChevronDown, Copy, Eye, EyeOff, Lightbulb, Lock, Maximize2, Minus, Plus, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Art, Logo, RollingCount, ThemeToggle } from '../components/ui'
import type { Command, RevisitView, StudentView, TeacherView } from '../lib/engine'
import { MAX_LIMIT, TEACHER_ANSWER_MAX } from '../lib/engine'
import { ease, reducedMotion } from '../lib/motion'
import { live, liveSearch } from '../lib/remote'
import { TeacherPhone } from './TeacherPhone'
import { useAlertNotification, useAlertSound } from '../lib/notify'
import { QUIET_CODE, SCENARIOS } from '../lib/scenarios'
import {
  PRIVACY_FLOOR,
  REASONS,
  REASON_LABEL,
  WINDOW,
  clockLabel,
  dateLabel,
  shownCount,
  type Lecture,
  type Reason,
  type ReasonCount,
} from '../lib/lecture'
import { dispatch, go, myCode, newId, useTeacherView } from '../lib/store'
import { ExplanationMedia } from './Student'
import './teacher.css'

const inDemo = new URLSearchParams(window.location.search).get('frame') === 'teacher'

function useTeacherCommand() {
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 3500)
    return () => clearTimeout(timer)
  }, [note])

  async function send(command: Command) {
    setNote('')
    try {
      const result = await dispatch(command)
      if (!result.ok) setNote(result.note)
      return result.ok
    } catch {
      setNote('Could not reach the lecture. Try again.')
      return false
    }
  }

  return { send, note }
}

function NoLecture({ code }: { code: string }) {
  return (
    <main className="summary t-missing">
      <div className="card">
        <h1>No lecture with the code {code}</h1>
        <a className="link" href="#/teacher/new">New lecture</a>
      </div>
    </main>
  )
}

// ---------- The live timeline ----------

function Timeline({ v }: { v: TeacherView }) {
  const { lecture, minute, lostBars, threshold, alerts } = v
  const [zoom, setZoom] = useState(1)
  const upTo = Math.min(minute, lecture.length - 1)
  // Match the alert's rolling window, including its privacy-filtered counts.
  const max = Math.max(threshold, ...lostBars.map((n) => n === 'few' ? 0 : n)) * 1.22
  const [plotWidth, setPlotWidth] = useState(0)
  const minuteWidth = plotWidth / lecture.length
  // Keep the end time legible even when the last interval is only a minute long.
  const step = [1, 2, 5, 10, 15, 20, 30, 60].find((n) => n * minuteWidth >= 64) ?? lecture.length
  const ticks = [0]
  for (let m = step; (lecture.length - m) * minuteWidth >= 60; m += step) ticks.push(m)
  ticks.push(lecture.length)
  const scroll = useRef<HTMLDivElement>(null)
  const heights = useRef<number[]>([])

  useLayoutEffect(() => {
    const bars = scroll.current!.querySelectorAll<HTMLElement>('.bar')
    const next = Array.from(bars, (bar) => bar.offsetHeight)
    const previous = heights.current
    heights.current = next
    if (!previous.length || reducedMotion()) return
    bars.forEach((bar, minute) => {
      if (next[minute] === previous[minute]) return
      const scale = (previous[minute] ?? 0) / next[minute]
      bar.animate([{ transform: `scaleY(${scale})` }, { transform: 'scaleY(1)' }], { duration: 400, easing: ease })
    })
  }, [upTo, max, v.lost])

  useLayoutEffect(() => {
    const chart = scroll.current!
    function followMinute() {
      setPlotWidth(chart.scrollWidth)
      const width = chart.scrollWidth / lecture.length
      const x = upTo * width
      if (x + width > chart.scrollLeft + chart.clientWidth || x < chart.scrollLeft) {
        chart.scrollLeft = x - chart.clientWidth * 0.65
      }
    }
    followMinute()
    const observer = new ResizeObserver(followMinute)
    observer.observe(chart)
    return () => observer.disconnect()
  }, [upTo, lecture.length, zoom])

  return (
    <>
      <div className="t-head">
        <h2 id="tl">Live timeline</h2>
        <span className="muted">{clockLabel(lecture, minute)}</span>
        <div className="t-zoom" role="group" aria-label="Timeline zoom">
          <button type="button" aria-label="Zoom out" disabled={zoom === 1} onClick={() => setZoom(zoom / 2)}>
            <Minus size={18} aria-hidden />
          </button>
          <button type="button" aria-label="Fit whole lecture" aria-pressed={zoom === 1} onClick={() => setZoom(1)}>Fit</button>
          <button type="button" aria-label="Zoom in" disabled={zoom === 8} onClick={() => setZoom(zoom * 2)}>
            <Plus size={18} aria-hidden />
          </button>
          <span className="sr-only" role="status">{zoom}×</span>
        </div>
      </div>
      <div className="t-scroll" ref={scroll} role="region" aria-label="Lecture timeline" tabIndex={zoom > 1 ? 0 : undefined}>
        <figure
          className="timeline"
          style={{ width: `${zoom * 100}%` }}
          aria-label={`Students lost in ${WINDOW}-minute windows, ${clockLabel(lecture, 0)} to ${clockLabel(lecture, lecture.length)}`}
        >
          <div className="bars" style={{ gridTemplateColumns: `repeat(${lecture.length}, 1fr)` }}>
            <div className="t-future" style={{ left: `${100 * (upTo + 1) / lecture.length}%` }} />
            {lostBars.map((count, m) => {
              const hot = alerts[m]
              const height = `${100 * (count === 'few' ? 1.5 : count) / max}%`
              const label = `${clockLabel(lecture, m)}, ${count === 'few' ? 'a few' : count} lost`
              return (
                <span
                  key={m}
                  className={`bar ${hot ? 'hot' : ''} ${m === upTo ? 'now' : ''}`}
                  style={{ height }}
                  title={label}
                  role="img"
                  aria-label={label}
                />
              )
            })}
            <div className="t-level" style={{ bottom: `${100 * threshold / max}%` }}>
              <span>Alert · {threshold} in {WINDOW} min</span>
            </div>
          </div>
          <div className="ticks" aria-hidden>
            {ticks.map((m) => (
              <span key={m} style={m === lecture.length ? { right: 0 } : { left: `${(m / lecture.length) * 100}%` }}>
                {clockLabel(lecture, m)}
              </span>
            ))}
          </div>
        </figure>
      </div>
    </>
  )
}

function ReasonBars({ reasons, total }: { reasons: ReasonCount | null; total: number }) {
  const rows = ([...REASONS, 'none'] as (Reason | 'none')[])
    .map((r) => ({ r, n: reasons?.[r] ?? 0, label: r === 'none' ? 'No reason' : REASON_LABEL[r] }))
    .sort((a, b) => b.n - a.n)
  const top = rows[0]?.n ?? 0
  return (
    <ul className={reasons ? 'reason-bars' : 'reason-bars muted'} aria-live="polite">
      {rows.map(({ r, n, label }) => (
        <li key={r}>
          <span>{label}</span>
          <span className="track">
            <span
              className={`fill ${n === top && n >= PRIVACY_FLOOR && r !== 'none' ? 'top' : ''}`}
              style={{ translate: n > 0 && n < PRIVACY_FLOOR ? 'calc(12px - 100%)' : `${(total ? n / total : 0) * 100 - 100}%` }}
            />
          </span>
          <strong>{reasons ? shownCount(n) : '—'}</strong>
        </li>
      ))}
    </ul>
  )
}

function JoinCode({ code }: { code: string }) {
  const projector = useRef<HTMLDialogElement>(null)
  function project(chip: HTMLButtonElement) {
    const dialog = projector.current!
    const start = chip.querySelector('strong')!.getBoundingClientRect()
    dialog.showModal()
    if (reducedMotion()) return
    const text = dialog.querySelector('.pj-code')!
    const end = text.getBoundingClientRect()
    const x = start.x + start.width / 2 - end.x - end.width / 2
    const y = start.y + start.height / 2 - end.y - end.height / 2
    text.animate([
      { transform: `translate(${x}px, ${y}px) scale(${start.width / end.width})` },
      { transform: 'translate(0, 0) scale(1)' },
    ], { duration: 440, easing: ease })
  }
  return (
    <>
      <button
        type="button"
        className="code-chip"
        onClick={(e) => project(e.currentTarget)}
        aria-label={`Join code ${code}. Show it big for the projector`}
        aria-haspopup="dialog"
      >
        Code <strong>{code}</strong>
        <Maximize2 size={16} aria-hidden />
      </button>
      <dialog className="projector" ref={projector} aria-label="Join code">
        <button type="button" className="icon-btn close" onClick={() => projector.current?.close()} aria-label="Close">
          <X size={22} aria-hidden />
        </button>
        <p className="pj-line">Open huh and join with</p>
        <p className="pj-code">{code}</p>
        <p className="pj-line muted">No name, no sign-up. Your name is never sent.</p>
        {live ? <p className="muted">{location.origin}{location.pathname}{liveSearch}#/join</p> : <p className="muted">
          This demo runs in one browser.{' '}
          <a href={`#/join?code=${code}`} target="_blank" rel="noopener">Open the student view in another tab.</a>
        </p>}
      </dialog>
    </>
  )
}

function DemoTag({ simulated }: { simulated: number }) {
  return simulated > 0 ? (
    <span className="demo-tag">Demo data, {shownCount(simulated).toLowerCase()} simulated students</span>
  ) : null
}

// ---------- Live ----------

// Allow time to reach the button after the alert fades. Once a poll has
// opened, only a live alert should offer another one.
function canRespond(v: TeacherView) {
  return !v.over && !v.acked && (v.alert || (!v.recovery && v.bars.slice(-6).some((bar) => bar.hot)))
}

// Keep the demo's prompt in sync with the action on both teacher layouts.
export function DemoGuide({ student, teacher, phonePath, revealed }: {
  student: StudentView | null
  teacher: TeacherView | null
  phonePath: string
  revealed?: boolean
}) {
  if (!student?.isJoined) return 'Press Join class on the phone'
  if (student.over) {
    if (student.day >= student.examDay) return 'Press Restart the demo to play again'
    const moment = student.moments.find((m) => m.due) ?? student.moments[0]
    if (!moment) return 'Press Restart the demo to save a moment'
    if (moment.checks && !moment.due) {
      return moment.check ? 'See Right first time in the teacher summary' : 'Review saved. Only you see your recall line.'
    }
    if (moment.due && phonePath === '/review') {
      if (!moment.check) return revealed ? 'Answer Makes sense now?' : 'Write one line, then tap Show the key idea'
      if (!moment.attempts || revealed === false) return 'Answer the question on the phone'
      return moment.lastCorrect ? 'Answer Makes sense now?' : 'Read why, then Try again'
    }
    const row = teacher && [...teacher.revisit, ...teacher.quiet].find((m) => m.topic.name === moment.topic.name)
    const explanations = row?.explanations.filter((e) => !e.hidden) ?? []
    // Once practice is due, only a question that still needs approval should hold it up.
    const waiting = !moment.check && explanations.some((e) => e.suggested) && !explanations.some((e) => e.checked)
    if (moment.due && !waiting) return phonePath === '/moments' ? 'Tap Check now on the phone' : 'Open My moments on the phone'
    const rollNo = explanations.find((e) => e.id === 'db-x2')
    if (rollNo && !rollNo.checked) return 'Press Verify on the roll no explanation'
    if (explanations.length && !explanations.some((e) => e.checked)) {
      return explanations.some((e) => e.suggested) ? 'Press Verify to approve the explanation and its question' : 'Press Verify in Revisit next class'
    }
    if (phonePath !== '/moments' && phonePath !== '/review') return 'Open My moments on the phone'
    return 'Press Next: 3 weeks later'
  }
  if (student.askBetter) return 'Answer Better now? on the phone'
  if (student.holding) return "Tap I'm lost now"
  const next = student.lecture.topics.find((topic) => topic.start > student.minute)
  const advance = `Press Next: ${next?.name ?? 'End class'}`
  if (student.code === QUIET_CODE && student.lastTap) return advance
  if (teacher && canRespond(teacher)) return 'The alert fired. Tap Going over it again'
  if (teacher?.recovery && !teacher.acked) return advance
  if (!student.running) return 'Press Play to continue'
  if (teacher?.recovery) return 'Watch the replies on the teacher screen'
  if (student.lastTap) return student.inGrace ? 'Press Continue live' : advance
  const holdAt = SCENARIOS[student.code]?.holdAt
  return holdAt !== undefined && student.minute < holdAt ? 'Wait for the demo to pause' : "Tap I'm lost now"
}

export function TeacherResponse({ v }: { v: TeacherView }) {
  const { note, send } = useTeacherCommand()
  const [pending, setPending] = useState(false)
  const { recovery, suggestion, acked } = v
  async function acknowledge() {
    if (!canRespond(v) || pending) return
    setPending(true)
    await send({ type: 'ack', code: v.code })
    setPending(false)
  }

  return (
    <>
      {!v.over && (acked || canRespond(v)) && (
        <div className="t-suggestion">
          {suggestion && <p className="hint"><Lightbulb size={26} aria-hidden /> {suggestion}</p>}
          <button
            type="button"
            className={`btn small t-ack ${acked ? 'ghost' : ''}`}
            aria-pressed={acked}
            aria-disabled={acked || pending}
            onClick={acknowledge}
          >
            {acked ? 'Told the class' : 'Going over it again'}
          </button>
        </div>
      )}
      {recovery && (
        <p className="t-recovery" aria-live="polite" aria-atomic="true">
          Asked {recovery.askedLabel === 'A few' ? '' : 'the '}<strong>{recovery.askedLabel.toLowerCase()}</strong> who tapped in the last 6 minutes:{' '}
          <strong><RollingCount label={recovery.betterLabel.toLowerCase()} /></strong> clearer,{' '}
          <strong><RollingCount label={recovery.stillLabel.toLowerCase()} /></strong> still lost
        </p>
      )}
      {note && <p role="alert" className="error">{note}</p>}
    </>
  )
}

/** How many students set off the alert. Huh suggests a number for the class; the teacher can keep it or choose their own. */
function AlertLimit({ v, send }: { v: TeacherView; send: (command: Command) => Promise<boolean> }) {
  const { threshold, suggested, ownLimit, code } = v
  const set = (students: number | null) => send({ type: 'limit', code, students })
  return (
    <div className="t-limit" role="group" aria-label="Alert limit">
      <span>Alert me at</span>
      <div className="t-zoom">
        <button type="button" aria-label="Fewer students" disabled={threshold <= PRIVACY_FLOOR} onClick={() => set(threshold - 1)}>
          <Minus size={18} aria-hidden />
        </button>
        <output aria-live="polite">{threshold}</output>
        <button type="button" aria-label="More students" disabled={threshold >= Math.min(MAX_LIMIT, Math.max(v.size, suggested))} onClick={() => set(threshold + 1)}>
          <Plus size={18} aria-hidden />
        </button>
      </div>
      <span>students in {WINDOW} minutes</span>
      {ownLimit
        ? <button type="button" className="link" onClick={() => set(null)}>Use suggested ({suggested})</button>
        : <span className="muted">Suggested</span>}
    </div>
  )
}

function AlertSound({ v }: { v: TeacherView }) {
  const { on, toggle } = useAlertSound(v)
  return (
    <>
      <button type="button" className="link" aria-pressed={on} onClick={toggle}>{on ? 'Sound on' : 'Sound off'}</button>
      {on && <span className="muted">The class may hear it.</span>}
    </>
  )
}

function NotifyMe({ v }: { v: TeacherView }) {
  const { state, failed, toggle } = useAlertNotification(v)
  if (state === 'unsupported') return null
  if (state === 'blocked') return <span className="muted">Notifications are blocked in this browser's settings.</span>
  return (
    <>
      <button type="button" className="link" aria-pressed={state === 'on'} onClick={toggle}>
        {state === 'on' ? 'Notifications on' : 'Notifications off'}
      </button>
      {failed && <span role="alert">Could not turn on notifications.</span>}
    </>
  )
}

export function TeacherLive() {
  const code = myCode()
  const v = useTeacherView(code)
  const { note, send } = useTeacherCommand()
  if (!v) return <NoLecture code={code} />

  const { lecture, topic, over } = v
  const marked = v.marks.includes(topic.name)
  const showSize = v.lost === 0 || v.lost >= PRIVACY_FLOOR
  const summary = `/teacher/summary?code=${code}`

  async function endLecture() {
    if (await send({ type: 'clock', action: 'end', code })) go(summary)
  }

  return (
    <div className="teacher">
      <aside className="t-side">
        <header className="t-top">
          <Logo />
          <span className="live-tag">
            {v.running && <span className="live-dot" aria-hidden />}
            {over ? 'Ended' : v.running ? 'Live' : 'Paused'}
            {!over && lecture.room && `, ${lecture.room}`}
          </span>
        </header>
        <div className="t-now">
          <h1 aria-live="polite">{over ? 'Lecture over' : topic.name}</h1>
          <Art name="mascot-teacher" className="t-art" width={640} height={640} />
          <p className={inDemo ? 'big-count framed' : 'big-count'} aria-live="polite" aria-atomic="true">
            <span className={v.alert ? 'hot' : ''}><RollingCount label={v.lostLabel} /></span>
            {showSize && <> of {shownCount(v.size).toLowerCase()}</>}
          </p>
          <p className="count-line">
            {showSize && 'students '}lost in the last {WINDOW} minutes
          </p>
        </div>
        {v.holding && <span className="demo-tag">Demo waits here for a student's tap</span>}
        <section className="t-agenda" aria-labelledby="agenda" style={{ '--topics': lecture.topics.length } as CSSProperties}>
          <div className="t-head">
            <h2 id="agenda">Today's topics</h2>
            {!over && topic.end < lecture.length && (
              <button type="button" className="btn ghost small t-next" onClick={() => send({ type: 'nextTopic', code })}>
                Next topic
              </button>
            )}
          </div>
          <ol>
            {lecture.topics.map(({ start, end, name }) => {
              const status = v.minute >= end ? 'Done' : v.minute >= start ? 'Now' : 'Next'
              return (
                <li key={start} aria-current={status === 'Now' ? 'step' : undefined}>
                  <span>{clockLabel(lecture, start)}</span>
                  {name}
                  {name === v.stayOn
                    ? <button type="button" className="link" onClick={(e) => {
                      e.currentTarget.closest('section')?.querySelector<HTMLElement>('.t-next')?.focus()
                      send({ type: 'stay', code })
                    }}>Still on this</button>
                    : <span>{status}</span>}
                </li>
              )
            })}
          </ol>
        </section>
        {over ? (
          <a className="btn block" href={`#${summary}`}>See what to revisit</a>
        ) : (
          <button
            type="button"
            className={`btn block ${marked ? 'ghost' : ''}`}
            aria-pressed={marked}
            onClick={() => send({ type: 'mark', code, topic: topic.name })}
          >
            {marked ? <BookmarkCheck size={20} aria-hidden /> : <Bookmark size={20} aria-hidden />}
            {marked ? 'Marked for recap' : 'Mark for recap'}
          </button>
        )}
      </aside>

      <main className="t-main">
        <div className="t-bar">
          <p className="t-title">{lecture.course}: {lecture.title}</p>
          <div className="t-bar-right">
            <span className="muted" aria-live="polite">{shownCount(v.size)} in class</span>
            <JoinCode code={code} />
            {live && <TeacherPhone code={code} running={v.running && !over} />}
            <a className="link" href="#/teacher/new">New lecture</a>
            <ThemeToggle />
            {v.notStarted ? (
              <button type="button" className="btn small" onClick={() => send({ type: 'clock', code, action: 'play' })}>
                Start lecture
              </button>
            ) : !over && (
              <button type="button" className="btn ghost small" onClick={endLecture}>End lecture</button>
            )}
          </div>
        </div>

        <section className="t-section" aria-labelledby="tl">
          <Timeline key={code} v={v} />
          {!over && (
            <div className="t-threshold">
              <AlertLimit v={v} send={send} />
              {!inDemo && <div className="t-tell"><AlertSound v={v} /><NotifyMe v={v} /></div>}
            </div>
          )}
        </section>

        <section className="t-section" aria-labelledby="why">
          <TeacherResponse key={code} v={v} />
          <div className="t-head">
            <h2 id="why">Why students tapped</h2>
            {!v.reasons && <span className="muted">Shown at {PRIVACY_FLOOR}+ students</span>}
          </div>
          <ReasonBars reasons={v.reasons} total={v.lost} />
        </section>

        <footer className="t-foot">
          <span className="lock-line"><Lock size={16} aria-hidden /> Counts, reasons and explanations. No names.</span>
          <DemoTag simulated={v.simulated} />
        </footer>
      </main>
      {note && <p role="alert" className="card t-notice">{note}</p>}
    </div>
  )
}

// ---------- After class ----------

/** For a moment no classmate explained, or when the teacher would rather say it themselves. */
function TeacherAnswer({ m, code, send }: { m: RevisitView; code: string; send: (command: Command) => Promise<boolean> }) {
  const [open, setOpen] = useState(m.explanations.length === 0)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  if (m.explanations.some((e) => e.teacher && !e.hidden)) return null
  if (!open) return <button type="button" className="link rv-own" onClick={() => setOpen(true)}>Answer it yourself</button>
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending || text.trim().length < 4) return
    setSending(true)
    if (await send({ type: 'teach', code, id: newId('teach'), topic: m.topic.name, text })) setText('')
    setSending(false)
  }
  return (
    <form className="rv-answer-form" onSubmit={submit}>
      <label>
        Your answer
        <textarea rows={2} maxLength={TEACHER_ANSWER_MAX} value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <button type="submit" className="btn small" disabled={sending || text.trim().length < 4}>Send to students who got lost</button>
    </form>
  )
}

interface RevisitRowProps {
  over: boolean
  m: RevisitView
  lecture: Lecture
  size: string
  initiallyOpen: boolean
  send: (command: Command) => Promise<boolean>
}

function RevisitRow({ over, m, lecture, size, send, initiallyOpen }: RevisitRowProps) {
  const [open, setOpen] = useState(initiallyOpen)
  const { explanations, topic } = m
  return (
    <li className="card revisit">
      <div className="rv-top">
        <h2 className="h3">
          {topic.name}
          {m.marked && <BookmarkCheck size={20} aria-label="Marked for recap" className="rv-mark" />}
        </h2>
        <button type="button" className="icon-btn" aria-expanded={open} aria-label={`Explanations for ${topic.name}`} onClick={() => setOpen(!open)}>
          <ChevronDown size={20} aria-hidden style={{ transform: open ? 'rotate(180deg)' : undefined }} />
        </button>
      </div>
      <p className="rv-stats" aria-live="polite">
        {m.alerted && <span className="sr-only">Set off the alert</span>}
        <span><strong>{m.peakLabel}</strong>{size !== 'a few' && ` of ${size}`} lost</span>
        <span>at {clockLabel(lecture, m.at)}</span>
        <span>{explanations.length} {explanations.length === 1 ? 'explanation' : 'explanations'}</span>
        {m.fuzzyLabel && <span className="fuzzy">{m.fuzzyLabel} still fuzzy</span>}
        {m.questionResults.map((result, i) => result.answeredLabel !== '0' && (
          <span key={i}>
            {m.questionResults.length > 1 && `Question ${i + 1} · `}
            Right first time: <strong><RollingCount label={result.firstCorrectLabel.toLowerCase()} /></strong> of {result.answeredLabel === 'A few' ? '' : 'the '}<RollingCount label={result.answeredLabel.toLowerCase()} /> who answered
          </span>
        ))}
      </p>
      {open && (
        <div className="rv-more">
          {topic.slide && <blockquote className="quote">{topic.slide}</blockquote>}
          {explanations.length === 0 && <p className="muted">No explanations yet.</p>}
          <ul className="rv-expls">
            {explanations.map((e) => (
              <li key={e.id} className={e.hidden ? 'is-hidden' : ''}>
                <div className="rv-explanation">
                  <p>{e.text}</p>
                  <ExplanationMedia explanation={e} />
                  {e.suggested && (
                    <div className="rv-suggested">
                      <p><strong>Suggested practice question:</strong> {e.suggested.question}</p>
                      <ul>
                        {e.suggested.options.map((option, i) => (
                          <li key={option}>
                            {option}{i === e.suggested!.answer && <span className="rv-answer"> (right answer)</span>}
                          </li>
                        ))}
                      </ul>
                      {!e.checked && <p className="muted">Verifying it also sends out the question.</p>}
                    </div>
                  )}
                </div>
                <span className="chip" aria-live="polite">Helped {shownCount(e.helped).toLowerCase()}</span>
                {e.teacher ? <span className="chip">Your answer</span> : (
                  <button
                    type="button"
                    className="link rv-check"
                    aria-pressed={e.checked}
                    onClick={() => send({ type: 'check', code: lecture.code, id: e.id })}
                  >
                    <Check size={16} aria-hidden /> {e.checked ? 'Verified' : 'Verify'}
                  </button>
                )}
                <button
                  type="button"
                  className="link"
                  aria-pressed={e.hidden}
                  onClick={() => send({ type: 'hide', code: lecture.code, id: e.id })}
                >
                  {e.hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />} {e.hidden ? 'Show' : 'Hide'}
                </button>
              </li>
            ))}
          </ul>
          {over && m.peakLabel !== '0' && <TeacherAnswer m={m} code={lecture.code} send={send} />}
        </div>
      )}
    </li>
  )
}

export function TeacherSummary({ compact = false }: { compact?: boolean }) {
  const code = myCode()
  const v = useTeacherView(code)
  const { note, send } = useTeacherCommand()
  const [copied, setCopied] = useState(false)
  const [sharing, setSharing] = useState(false)
  if (!v) return <NoLecture code={code} />

  const { lecture, revisit } = v
  const size = shownCount(v.size).toLowerCase()
  const posted = [...revisit, ...v.quiet].flatMap((m) => m.explanations).filter((e) => !e.hidden && !e.teacher)
  const title = `${lecture.course}: ${lecture.title}, ${dateLabel(lecture, 0)}.`

  const share = async () => {
    const text = [
      `${title} Next class we revisit:`,
      ...revisit.map((m) => `- ${m.topic.name} (${m.peakLabel} of ${size} lost at ${clockLabel(lecture, m.at)})`),
    ].join('\n')
    setSharing(true)
    setCopied(false)
    if (await send({ type: 'recap', code })) {
      try {
        await navigator.clipboard.writeText(text)
        setCopied(true)
      } catch {
        // The class still received the recap if clipboard access was denied.
      }
    }
    setSharing(false)
  }

  return (
    <div className={compact ? 'compact-summary' : 'summary'}>
      {!compact && <header className="t-top wide">
        <Logo />
        <div className="t-bar-right">
          <a className="link" href={`#/teacher?code=${code}`}>Live view</a>
          {live && <small className="muted">Test class. It may be cleared after a day.</small>}
          <ThemeToggle />
        </div>
      </header>}
      <main className="sum-main">
        <div className="sum-list">
          <h1>Revisit next class</h1>
          <p className="muted sum-sub" aria-live="polite">
            {title}{' '}
            {v.over
              ? size === 'a few' ? `${v.lostAnyLabel} got lost at least once.` : `${v.lostAnyLabel} of ${size} students got lost at least once.`
              : `Lecture still running, ${clockLabel(lecture, v.minute)}.`}
          </p>
          <DemoTag simulated={v.simulated} />
          {revisit.length === 0 ? (
            <p className="card">No moment set off the alert yet.</p>
          ) : (
            <>
              {v.over && <p className="muted">Students can already read the explanations. Verifying is optional.</p>}
              <ol className="rv-list">
                {revisit.map((m, i) => (
                  <RevisitRow key={`${code}-${m.topic.start}-${m.topic.name}`} over={v.over} m={m} lecture={lecture} size={size}
                    initiallyOpen={(compact || inDemo) && i === 0} send={send} />
                ))}
              </ol>
            </>
          )}
          <p className="muted">Moments you marked are added even when few were lost.</p>
          {v.quiet.length > 0 && (
            <section className="sum-quiet" aria-labelledby="sum-quiet">
              {/* A lecture with more alerts than fit above keeps the rest here, so the title has to cover both. */}
              <h2 id="sum-quiet">{v.quiet.some((m) => m.alerted) ? 'Also explained' : 'Explained without an alert'}</h2>
              <p className="muted">{v.quiet.some((m) => m.alerted) ? 'Fewer students tapped these.' : 'Only a few tapped these, and a classmate explained them.'} Verifying is optional.</p>
              <ol className="rv-list">
                {v.quiet.map((m, i) => (
                  <RevisitRow key={`quiet-${code}-${m.topic.start}-${m.topic.name}`} over={v.over} m={m} lecture={lecture} size={size}
                    initiallyOpen={(compact || inDemo) && !revisit.length && i === 0} send={send} />
                ))}
              </ol>
            </section>
          )}
          {v.over && v.waiting.length > 0 && (
            <details className="sum-waiting">
              <summary>Nobody has explained these yet ({v.waiting.length})</summary>
              <p className="muted">Classmates are still being asked. You can answer any of them yourself.</p>
              <ol className="rv-list">
                {v.waiting.map((m) => (
                  <RevisitRow key={`waiting-${code}-${m.topic.start}-${m.topic.name}`} over m={m} lecture={lecture} size={size}
                    initiallyOpen={false} send={send} />
                ))}
              </ol>
            </details>
          )}
          {note && <p role="alert" className="card t-notice">{note}</p>}
        </div>
        <aside className="sum-side" aria-label="This lecture at a glance">
          <Art name="mascot-book" className="sum-art" width={640} height={640} />
          <dl className="sum-stats">
            <div><dt>Got lost at least once</dt><dd>{v.lostAnyLabel}{size !== 'a few' && <span> of {size}</span>}</dd></div>
            <div><dt>Topics to revisit</dt><dd>{revisit.length}</dd></div>
            <div><dt>Verified explanations</dt><dd>{posted.filter((e) => e.checked).length}<span> of {posted.length}</span></dd></div>
          </dl>
          <button type="button" className="btn block" onClick={share} disabled={sharing || revisit.length === 0}>
            <Copy size={18} aria-hidden /> {v.shared ? 'Share recap again' : 'Share recap'}
          </button>
          <span role="status" className="muted">
            {v.shared && !sharing && (copied ? 'Copied, and sent to the class.' : 'Sent to the class.')}
          </span>
        </aside>
      </main>
    </div>
  )
}
