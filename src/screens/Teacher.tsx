import { Bookmark, BookmarkCheck, ChevronDown, Copy, Eye, EyeOff, Lightbulb, Lock, Maximize2, X } from 'lucide-react'
import { useState } from 'react'
import { Art, Logo, ThemeToggle } from '../components/ui'
import {
  LECTURE,
  PRIVACY_FLOOR,
  REASONS,
  REASON_LABEL,
  alertThreshold,
  clockLabel,
  dateLabel,
  explanationsFor,
  isClear,
  lostIn,
  perMinute,
  reasonsIn,
  revisitList,
  shownCount,
  suggestion,
  topicAt,
  type Moment,
  type Reason,
} from '../lib/lecture'
import {
  allExplanations,
  allTaps,
  play,
  setMinute,
  shareRecap,
  toggleHidden,
  toggleMark,
  type State,
} from '../lib/state'
import { go, update } from '../lib/store'
import { useClass } from '../lib/useClass'
import './teacher.css'

// ---------- The live timeline ----------

function Timeline({ taps, minute, size }: { taps: ReturnType<typeof allTaps>; minute: number; size: number }) {
  const upTo = Math.min(minute, LECTURE.length - 1)
  const counts = perMinute(taps, upTo)
  const hot = new Set<number>()
  for (let m = 0; m <= upTo; m++) if (lostIn(taps, m).size >= alertThreshold(size)) [m - 1, m].forEach((x) => hot.add(x))
  const max = Math.max(6, ...counts)
  return (
    <figure className="timeline" aria-label={`Lost students per minute, ${clockLabel(LECTURE, 0)} to ${clockLabel(LECTURE, upTo)}`}>
      <div className="bars">
        {Array.from({ length: LECTURE.length }, (_, m) => (
          <span
            key={m}
            className={`bar ${m > upTo ? 'future' : ''} ${hot.has(m) && m <= upTo ? 'hot' : ''} ${m === upTo ? 'now' : ''}`}
            style={{ height: m > upTo ? undefined : `${Math.max(counts[m] / max, counts[m] ? 0.06 : 0.015) * 100}%` }}
          />
        ))}
      </div>
      <div className="topics" aria-hidden>
        {LECTURE.topics.map((t) => (
          <span
            key={t.name}
            style={{ flexGrow: t.end - t.start }}
            className={minute >= t.start && minute < t.end ? 'on' : ''}
            title={t.name}
          >
            {t.name}
          </span>
        ))}
      </div>
      <div className="ticks" aria-hidden>
        {[0, 10, 20, 30, 40, 50].map((m) => (
          <span key={m} style={{ left: `${(m / LECTURE.length) * 100}%` }}>
            {clockLabel(LECTURE, m)}
          </span>
        ))}
      </div>
    </figure>
  )
}

function ReasonBars({ reasons, total }: { reasons: Record<Reason | 'none', number>; total: number }) {
  const rows = ([...REASONS, 'none'] as (Reason | 'none')[])
    .map((r) => ({ r, n: reasons[r], label: r === 'none' ? 'No reason' : REASON_LABEL[r] }))
    .sort((a, b) => b.n - a.n)
  const top = rows[0]?.n ?? 0
  return (
    <ul className="reason-bars">
      {rows.map(({ r, n, label }) => (
        <li key={r}>
          <span>{label}</span>
          <span className="track">
            <span className={`fill ${n === top && n > 0 && r !== 'none' ? 'top' : ''}`} style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
          </span>
          <strong>{n}</strong>
        </li>
      ))}
    </ul>
  )
}

function JoinCode({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="code-chip" onClick={onOpen} aria-label={`Join code ${LECTURE.code}. Show it big for the projector`}>
      Code <strong>{LECTURE.code}</strong>
      <Maximize2 size={16} aria-hidden />
    </button>
  )
}

function Projector({ onClose }: { onClose: () => void }) {
  return (
    <div className="projector" role="dialog" aria-modal="true" aria-label="Join code">
      <button type="button" className="icon-btn close" onClick={onClose} aria-label="Close">
        <X size={22} aria-hidden />
      </button>
      <p className="pj-line">Open huh and join with</p>
      <p className="pj-code">{LECTURE.code}</p>
      <p className="pj-line muted">No name, no sign-up. Only the count is shared.</p>
    </div>
  )
}

// ---------- Live ----------

export function TeacherLive() {
  const { s, minute, taps, size, over } = useClass()
  const [projector, setProjector] = useState(false)
  const topic = topicAt(LECTURE, minute)
  const lost = lostIn(taps, minute).size
  const alert = lost >= alertThreshold(size)
  const reasons = reasonsIn(taps, minute)
  const marked = s.marks.includes(topic.name)
  const notStarted = !s.clock.running && !over && s.taps.length === 0 && minute === s.clock.startMinute

  return (
    <div className="teacher">
      <aside className="t-side">
        <header className="t-top">
          <Logo />
          <span className="live-tag">
            {over ? 'Ended' : s.clock.running ? <><span className="live-dot" aria-hidden />Live, {LECTURE.room}</> : `Paused, ${LECTURE.room}`}
          </span>
        </header>
        <div className="t-now">
          <h1 aria-live="polite">{over ? 'Lecture over' : topic.name}</h1>
          <p className="big-count" aria-live="polite">
            <span className={alert ? 'hot' : ''}>{shownCount(lost)}</span>
            {lost >= PRIVACY_FLOOR || lost === 0 ? <> of {size}</> : null}
          </p>
          <p className="count-line">
            {lost > 0 && lost < PRIVACY_FLOOR ? 'lost in the last 2 minutes' : 'students lost in the last 2 minutes'}
          </p>
        </div>
        <Art name="mascot-teacher" className="t-art" width={640} height={640} />
        {over ? (
          <a className="btn block" href="#/teacher/summary">
            See what to revisit
          </a>
        ) : (
          <button type="button" className={`btn block ${marked ? 'ghost' : ''}`} aria-pressed={marked} onClick={() => update((st) => toggleMark(st, topic.name))}>
            {marked ? <BookmarkCheck size={20} aria-hidden /> : <Bookmark size={20} aria-hidden />}
            {marked ? 'Marked for recap' : 'Mark for recap'}
          </button>
        )}
      </aside>

      <main className="t-main">
        <div className="t-bar">
          <p className="t-title">
            {LECTURE.course}: {LECTURE.title}
          </p>
          <div className="t-bar-right">
            <span className="muted">{size} joined</span>
            <JoinCode onOpen={() => setProjector(true)} />
            <ThemeToggle />
            {notStarted ? (
              <button type="button" className="btn small" onClick={() => update((st) => play(st, Date.now()))}>
                Start lecture
              </button>
            ) : over ? null : (
              <button
                type="button"
                className="btn ghost small"
                onClick={() => {
                  update((st) => setMinute(st, LECTURE.length, Date.now()))
                  go('/teacher/summary')
                }}
              >
                End lecture
              </button>
            )}
          </div>
        </div>

        <section className="t-section" aria-labelledby="tl">
          <div className="t-head">
            <h2 id="tl">Live timeline</h2>
            <span className="muted">
              {clockLabel(LECTURE, 0)} to {clockLabel(LECTURE, Math.min(minute, LECTURE.length))}
            </span>
          </div>
          <Timeline taps={taps} minute={minute} size={size} />
        </section>

        <section className="t-section" aria-labelledby="why">
          <h2 id="why">Why students tapped</h2>
          {lost >= PRIVACY_FLOOR ? (
            <>
              <ReasonBars reasons={reasons} total={lost} />
              {alert && (
                <p className="hint">
                  <Lightbulb size={26} aria-hidden /> {suggestion(reasons)}
                </p>
              )}
            </>
          ) : (
            <p className="muted">Reasons show once {PRIVACY_FLOOR} or more students are lost.</p>
          )}
        </section>

        <footer className="t-foot">
          <span className="lock-line">
            <Lock size={16} aria-hidden /> Anonymous counts only
          </span>
          <span className="demo-tag">Demo data, 31 simulated students</span>
        </footer>
      </main>
      {projector && <Projector onClose={() => setProjector(false)} />}
    </div>
  )
}

// ---------- After class ----------

function fuzzyCount(s: State, topic: string): number {
  // Students whose check on this moment last said "still fuzzy". Counts only.
  const ids = new Set(s.reviews.filter((r) => r.topic === topic).map((r) => r.anonId))
  let n = 0
  for (const id of ids) {
    const mine = s.reviews.filter((r) => r.anonId === id && r.topic === topic)
    if (!isClear(mine)) n++
  }
  return n
}

function RevisitRow({ m, s, size }: { m: Moment; s: State; size: number }) {
  const [open, setOpen] = useState(false)
  const exps = explanationsFor(allExplanations(s), m.topic.name)
  const fuzzy = fuzzyCount(s, m.topic.name)
  const marked = s.marks.includes(m.topic.name)
  return (
    <li className="card revisit">
      <div className="rv-top">
        <h2 className="h3">
          {m.topic.name}
          {marked && <BookmarkCheck size={20} aria-label="Marked for recap" className="rv-mark" />}
        </h2>
        <button type="button" className="icon-btn" aria-expanded={open} aria-label={`Explanations for ${m.topic.name}`} onClick={() => setOpen(!open)}>
          <ChevronDown size={20} aria-hidden style={{ transform: open ? 'rotate(180deg)' : undefined }} />
        </button>
      </div>
      <p className="rv-stats">
        <span>
          <strong>{shownCount(m.peak)}</strong> of {size} lost
        </span>
        <span>at {clockLabel(LECTURE, m.at)}</span>
        <span>{exps.length === 1 ? '1 explanation' : `${exps.length} explanations`}</span>
        {fuzzy > 0 && <span className="fuzzy">{fuzzy} still fuzzy</span>}
      </p>
      {open && (
        <div className="rv-more">
          <blockquote className="quote">{m.topic.slide}</blockquote>
          {exps.length === 0 && <p className="muted">No explanations yet.</p>}
          <ul className="rv-expls">
            {exps.map((e) => {
              const hidden = s.hidden.includes(e.id)
              return (
                <li key={e.id} className={hidden ? 'is-hidden' : ''}>
                  <p>{e.text}</p>
                  <span className="chip">Helped {e.helped.length}</span>
                  <button type="button" className="link" onClick={() => update((st) => toggleHidden(st, e.id))}>
                    {hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />} {hidden ? 'Show' : 'Hide'}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </li>
  )
}

export function TeacherSummary() {
  const { s, taps, size, minute, over } = useClass()
  const list = revisitList(LECTURE, taps, size, minute, s.marks)
  const [copied, setCopied] = useState(false)
  const fuzzyTotal = list.reduce((n, m) => n + fuzzyCount(s, m.topic.name), 0)
  const lostAny = new Set(taps.map((t) => t.anonId)).size
  const shared = s.recapDay !== null

  const share = async () => {
    const text = [
      `${LECTURE.course}: ${LECTURE.title}, ${dateLabel(LECTURE, 0)}. Next class we revisit:`,
      ...list.map((m) => `- ${m.topic.name} (${m.peak} of ${size} lost at ${clockLabel(LECTURE, m.at)})`),
    ].join('\n')
    update(shareRecap)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="summary">
      <header className="t-top wide">
        <Logo />
        <div className="t-bar-right">
          <a className="link" href="#/teacher">
            Live view
          </a>
          <ThemeToggle />
        </div>
      </header>
      <main className="sum-main">
        <div className="sum-list">
          <h1>Revisit next class</h1>
          <p className="muted sum-sub">
            {LECTURE.course}: {LECTURE.title}, {dateLabel(LECTURE, 0)}.{' '}
            {over ? `${lostAny} of ${size} students got lost at least once.` : `Lecture still running, ${clockLabel(LECTURE, minute)}.`}
          </p>
          {list.length === 0 ? (
            <p className="card">No moment lost more than a few students yet.</p>
          ) : (
            <ol className="rv-list">
              {list.map((m) => (
                <RevisitRow key={m.topic.name} m={m} s={s} size={size} />
              ))}
            </ol>
          )}
          <div className="row">
            <button type="button" className="btn" onClick={share} disabled={list.length === 0}>
              <Copy size={18} aria-hidden /> {shared ? 'Share recap again' : 'Share recap'}
            </button>
            {shared && (
              <span role="status" className="muted">
                {copied ? 'Copied, and sent to the class.' : 'Sent to the class.'}
              </span>
            )}
          </div>
          {fuzzyTotal > 0 && <p className="muted">Still fuzzy counts come from students' own checks before the exam.</p>}
        </div>
        <Art name="mascot-book" className="sum-art" width={640} height={640} />
      </main>
    </div>
  )
}
