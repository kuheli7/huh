import { BadgeCheck, Bookmark, BookmarkCheck, Check, ChevronDown, ChevronRight, CircleHelp, Copy, Eye, EyeOff, Lightbulb, Lock, Maximize2, Minus, Plus, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { encode } from 'uqr'
import { REASON_ICON } from '../components/reasonIcons'
import { Art, Logo, RollingCount, ThemeToggle } from '../components/ui'
import type { Command, ExplanationView, RevisitView, StudentView, TeacherView } from '../lib/engine'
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

function QrCode({ text }: { text: string }) {
  // Two modules of white around it: the projector page is light blue or navy, and phones need the contrast.
  const { data, size } = encode(text, { border: 2 })
  const path = data.flatMap((row, y) => row.map((on, x) => on ? `M${x} ${y}h1v1h-1z` : '')).join('')
  return (
    <svg className="pj-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code that opens the join page" shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#0d1838" />
    </svg>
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
        <p className="pj-line">{live ? 'Scan, or open huh and type' : 'Open huh and join with'}</p>
        <p className="pj-code">{code}</p>
        {live && <QrCode text={`${location.origin}${location.pathname}${liveSearch}#/join?code=${code}`} />}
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
    if (rollNo && !rollNo.checked) return 'Press Verify both on the roll no explanation'
    if (explanations.length && !explanations.some((e) => e.checked)) {
      return explanations.some((e) => e.suggested) ? 'Press Verify both to approve the explanation and its question' : 'Press Verify in Revisit next class'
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
            {!v.demo && v.simulated > 0 && <small>Simulated students are in this count.</small>}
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
function TeacherAnswer({ m, code, draft, onDraft, send }: {
  m: RevisitView
  code: string
  draft: string
  onDraft: (text: string) => void
  send: (command: Command) => Promise<boolean>
}) {
  const [open, setOpen] = useState(m.explanations.length === 0 || !!draft)
  const [sending, setSending] = useState(false)
  if (m.explanations.some((e) => e.teacher && !e.hidden)) return null
  if (!open) return <button type="button" className="link after-own" onClick={() => setOpen(true)}>Answer it yourself</button>
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending || draft.trim().length < 4) return
    setSending(true)
    if (await send({ type: 'teach', code, id: newId('teach'), topic: m.topic.name, text: draft })) onDraft('')
    setSending(false)
  }
  return (
    <form className="after-answer" onSubmit={submit}>
      <label>
        Your answer
        <textarea rows={2} maxLength={TEACHER_ANSWER_MAX} value={draft} onChange={(event) => onDraft(event.target.value)} />
      </label>
      <button type="submit" className="btn small" disabled={sending || draft.trim().length < 4}>Send to students who got lost</button>
    </form>
  )
}

function Explanation({ e, label, code, send }: {
  e: ExplanationView
  label?: string
  code: string
  send: (command: Command) => Promise<boolean>
}) {
  return (
    <li className={`${label ? 'best' : ''} ${e.hidden ? 'is-hidden' : ''}`}>
      {label && <h3>{label}</h3>}
      <p className="after-text">{e.text}</p>
      <ExplanationMedia explanation={e} />
      {e.suggested && (
        <div className="after-question">
          <p><strong>Their practice question:</strong> {e.suggested.question}</p>
          <ul>
            {e.suggested.options.map((option, i) => (
              <li key={option}>{option}{i === e.suggested!.answer && <strong> (right answer)</strong>}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="after-actions">
        {!e.teacher && (
          <button type="button" className="btn small verify" aria-pressed={e.checked}
            onClick={() => send({ type: 'check', code, id: e.id })}>
            <Check size={18} aria-hidden /> {e.checked ? 'Verified' : e.suggested ? 'Verify both' : 'Verify'}
          </button>
        )}
        <button type="button" className="link" aria-pressed={e.hidden} onClick={() => send({ type: 'hide', code, id: e.id })}>
          {e.hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />} {e.hidden ? 'Show' : 'Hide'}
        </button>
        {e.helped > 0 && <span className="muted">Helped {shownCount(e.helped).toLowerCase()}</span>}
      </div>
    </li>
  )
}

/** Why students got lost on this topic, counted without names. */
function WhyLost({ why, nextTime }: { why: ReasonCount; nextTime?: string | null }) {
  const rows = ([...REASONS, 'none'] as (Reason | 'none')[]).filter((r) => why[r]).sort((a, b) => why[b] - why[a])
  return (
    <section className="after-why" aria-label="Why students got lost">
      <h3>Why they got lost</h3>
      <ul>
        {rows.map((r) => {
          const Icon = r === 'none' ? CircleHelp : REASON_ICON[r]
          return <li key={r}><Icon size={18} aria-hidden /> {r === 'none' ? 'No reason' : REASON_LABEL[r]} <strong>{shownCount(why[r]).toLowerCase()}</strong></li>
        })}
      </ul>
      {nextTime && <p><Lightbulb size={18} aria-hidden /> Next time, {nextTime}</p>}
    </section>
  )
}

function TopicDetail({ m, over, code, draft, onDraft, send }: {
  m: RevisitView
  over: boolean
  code: string
  draft: string
  onDraft: (text: string) => void
  send: (command: Command) => Promise<boolean>
}) {
  const [more, setMore] = useState(false)
  // A hidden explanation makes way for the next best one.
  const explanations = [...m.explanations].sort((a, b) => Number(a.hidden) - Number(b.hidden))
  const [best, ...rest] = explanations
  const results = m.questionResults.filter((result) => result.answeredLabel !== '0')
  return (
    <>
      <h2>{m.topic.name}</h2>
      {m.topic.slide && <p className="muted">{m.topic.slide}</p>}
      {(results.length > 0 || m.fuzzyLabel) && (
        <p className="after-results" aria-live="polite">
          {results.map((result, i) => (
            <span key={i}>
              {results.length > 1 && `Question ${i + 1}. `}
              Right first time: <strong><RollingCount label={result.firstCorrectLabel.toLowerCase()} /></strong> of {result.answeredLabel === 'A few' ? '' : 'the '}<RollingCount label={result.answeredLabel.toLowerCase()} /> who answered
            </span>
          ))}
          {m.fuzzyLabel && <span>{m.fuzzyLabel} still fuzzy</span>}
        </p>
      )}
      {best ? (
        <ul className="after-explanations">
          {(more ? explanations : [best]).map((e) => (
            <Explanation key={e.id} e={e} code={code} send={send}
              label={e !== best ? undefined : e.teacher ? 'Your answer' : e.helped && rest.length ? 'Best explanation' : 'Explanation'} />
          ))}
        </ul>
      ) : <p>No explanations yet.</p>}
      <div className="after-foot">
        {rest.length > 0 && (
          <button type="button" className="after-more" aria-expanded={more} onClick={() => setMore(!more)}>
            <ChevronDown size={20} aria-hidden /> {more ? 'Show less' : `${rest.length} more ${rest.length === 1 ? 'explanation' : 'explanations'}`}
          </button>
        )}
        {over && m.peakLabel !== '0' && <TeacherAnswer m={m} code={code} draft={draft} onDraft={onDraft} send={send} />}
      </div>
      {m.why && <WhyLost why={m.why} nextTime={m.nextTime} />}
    </>
  )
}

export function TeacherSummary() {
  const code = myCode()
  const v = useTeacherView(code)
  const { note, send } = useTeacherCommand()
  const [copied, setCopied] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [picked, setPicked] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [showWaiting, setShowWaiting] = useState(false)
  if (!v) return <NoLecture code={code} />

  const { lecture, revisit, quiet, waiting } = v
  const size = shownCount(v.size).toLowerCase()
  const of = size === 'a few' ? '' : ` of ${size}`
  const title = `${lecture.course}: ${lecture.title}, ${dateLabel(lecture, 0)}.`
  const shown = [...revisit, ...quiet, ...(v.over ? waiting : [])]
  // Without a pick, open the first topic. The list for topics nobody explained opens itself when there is nothing else.
  const current = shown.find((m) => m.topic.name === picked) ?? shown[0]
  const waitingOpen = showWaiting || (current && waiting.includes(current))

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

  const topics = (list: RevisitView[]) => (
    <ul>
      {list.map((m) => {
        const { name } = m.topic
        const open = m === current
        const verified = m.explanations.some((e) => !e.hidden && (e.checked || e.teacher))
        return (
          <li key={name}>
            <button type="button" className="after-topic" aria-expanded={open} aria-controls={open ? 'after-detail' : undefined}
              onClick={() => setPicked(name)}>
              <strong>
                {name}
                {m.marked && <BookmarkCheck size={18} aria-label="Marked for recap" />}
                {verified && <BadgeCheck size={18} aria-label="Verified" />}
              </strong>
              <span>{m.alerted && <span className="sr-only">Set off the alert. </span>}{m.peakLabel}{of} lost at {clockLabel(lecture, m.at)}</span>
              <ChevronRight size={20} aria-hidden />
            </button>
            {open && (
              <section className="card after-detail" id="after-detail" aria-label={name}>
                <TopicDetail key={name} m={m} over={v.over} code={code} send={send}
                  draft={drafts[name] ?? ''} onDraft={(text) => setDrafts((all) => ({ ...all, [name]: text }))} />
              </section>
            )}
          </li>
        )
      })}
    </ul>
  )

  return (
    <div className="summary after">
      <header className="after-band">
        <div className="t-top">
          <Logo />
          <div className="t-bar-right">
            <a className="link" href={`#/teacher?code=${code}`}>Live view</a>
            {live && <small className="muted">Test class. It may be cleared after a day.</small>}
            <ThemeToggle />
          </div>
        </div>
        <div className="after-head">
          <h1>Revisit next class</h1>
          <Art name="mascot-book" className="after-art" width={640} height={640} />
          <div className="after-share">
            <button type="button" className="btn" onClick={share} disabled={sharing || revisit.length === 0}>
              <Copy size={18} aria-hidden /> {v.shared ? 'Share recap again' : 'Share recap'}
            </button>
            <span role="status">{v.shared && !sharing && (copied ? 'Copied, and sent to the class.' : 'Sent to the class.')}</span>
          </div>
          <p className="after-sub" aria-live="polite">
            {title}{' '}
            {v.over
              ? `${v.lostAnyLabel}${of}${of && ' students'} got lost at least once.`
              : `Lecture still running, ${clockLabel(lecture, v.minute)}.`}
          </p>
        </div>
      </header>
      <main className="after-main">
        <div className="after-list">
          {revisit.length ? topics(revisit) : <p className="after-group">No moment set off the alert{v.over ? '' : ' yet'}.</p>}
          {quiet.length > 0 && (
            <>
              {/* A lecture with more alerts than fit above keeps the rest here, so the title has to cover both. */}
              <h2 className="after-group">{quiet.some((m) => m.alerted) ? 'Also explained' : 'Explained without an alert'}</h2>
              {topics(quiet)}
            </>
          )}
          {v.over && waiting.length > 0 && (
            <>
              <button type="button" className="after-group after-more" aria-expanded={waitingOpen} onClick={() => setShowWaiting(!waitingOpen)}>
                <ChevronDown size={20} aria-hidden /> Nobody has explained these yet ({waiting.length})
              </button>
              {waitingOpen && topics(waiting)}
            </>
          )}
        </div>
        <p className="after-note muted">
          {v.over && shown.length > 0 && 'Students can already read the explanations. Verifying is optional.'}
          <DemoTag simulated={v.simulated} />
        </p>
        {note && <p role="alert" className="card t-notice">{note}</p>}
      </main>
    </div>
  )
}
