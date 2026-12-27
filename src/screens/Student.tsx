import {
  BellRing,
  BookOpen,
  Bookmark,
  Check,
  Gauge,
  Lightbulb,
  Lock,
  MessageCircle,
  NotebookPen,
  Spline,
  type LucideIcon,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Art, Bell, Logo, ThemeToggle } from '../components/ui'
import {
  LECTURE,
  REASONS,
  REASON_LABEL,
  agoLabel,
  clockLabel,
  dateLabel,
  daysBetween,
  explainPrompt,
  explanationsFor,
  isClear,
  myMoments,
  nextDue,
  topicAt,
  type Explanation,
  type MyMoment,
  type Reason,
  type Tap,
} from '../lib/lecture'
import {
  addExplanation,
  addReview,
  addTap,
  allExplanations,
  allTaps,
  currentMinute,
  join,
  noteFor,
  reviewsFor,
  setDay,
  setNote,
  setReason,
  shownExplanations,
  toggleHelped,
  undoTap,
  type State,
} from '../lib/state'
import { go, myId, newId, update, useAppState } from '../lib/store'
import { useClass } from '../lib/useClass'
import './student.css'

type Tab = 'class' | 'explain' | 'moments'

const REASON_ICON: Record<Reason, LucideIcon> = {
  fast: Gauge,
  example: Lightbulb,
  word: BookOpen,
  track: Spline,
}

// ---------- Shell ----------

function Shell({
  tab,
  band,
  right,
  children,
}: {
  tab?: Tab
  band?: ReactNode
  right?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="student">
      <header className="s-top">
        <Logo />
        <div className="s-top-right">
          {right}
          <ThemeToggle />
        </div>
      </header>
      {band && <div className="s-band">{band}</div>}
      <main className="sheet">{children}</main>
      {tab && <Tabs tab={tab} />}
    </div>
  )
}

function Tabs({ tab }: { tab: Tab }) {
  const { s, taps, size, minute, over } = useClass()
  const me = myId()
  const canExplain = over && !!explainPrompt(LECTURE, taps, allExplanations(s), me, size, minute)
  const due = dueMoments(s, me).length > 0
  const items: { id: Tab; href: string; label: string; Icon: LucideIcon; dot: boolean }[] = [
    { id: 'class', href: '#/class', label: 'Class', Icon: BellRing, dot: false },
    { id: 'explain', href: '#/explain', label: 'Explain', Icon: MessageCircle, dot: canExplain },
    { id: 'moments', href: '#/moments', label: 'My moments', Icon: Bookmark, dot: due },
  ]
  return (
    <nav className="tabs" aria-label="Student">
      {items.map(({ id, href, label, Icon, dot }) => (
        <a key={id} href={href} className="tab" aria-current={tab === id ? 'page' : undefined}>
          <span className="tab-icon">
            <Icon size={22} aria-hidden />
            {dot && <span className="tab-dot" aria-label="New" />}
          </span>
          {label}
        </a>
      ))}
    </nav>
  )
}

function LiveTag({ running, over }: { running: boolean; over: boolean }) {
  if (over) return <span className="live-tag">Ended</span>
  return running ? (
    <span className="live-tag">
      <span className="live-dot" aria-hidden />
      Live
    </span>
  ) : (
    <span className="live-tag">Paused</span>
  )
}

function dueMoments(s: State, me: string): MyMoment[] {
  return myMoments(LECTURE, allTaps(s), me).filter((m) => {
    const d = nextDue(LECTURE, reviewsFor(s, me, m.topic.name))
    return d !== null && d <= s.day
  })
}

// ---------- Join ----------

function CodeBoxes({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="code">
      <span className="sr-only">Class code</span>
      <input
        value={value}
        onChange={(e) =>
          onChange(
            e.target.value
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, '')
              .slice(0, 4),
          )
        }
        maxLength={4}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="go"
      />
      <span className="code-boxes" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={i === Math.min(value.length, 3) ? 'on' : ''}>
            {value[i] ?? ''}
          </span>
        ))}
      </span>
    </label>
  )
}

export function Join() {
  const me = myId()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (code === LECTURE.code) {
      update((s) => join(s, me))
      go('/class')
    } else {
      setError(`No class has the code ${code || 'you typed'}. The demo class is ${LECTURE.code}.`)
    }
  }

  return (
    <Shell band={<Art name="mascot-peek" className="peek" width={640} height={400} />}>
      <form className="stack" onSubmit={submit} noValidate>
        <h1>Join a class</h1>
        <p className="muted">Enter the code from your teacher.</p>
        <CodeBoxes
          value={code}
          onChange={(v) => {
            setCode(v)
            setError('')
          }}
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn block" type="submit" disabled={code.length < 4}>
          Join class
        </button>
        <button type="button" className="link center" onClick={() => setCode(LECTURE.code)}>
          Use the demo code
        </button>
        <p className="lock-line">
          <Lock size={16} aria-hidden /> No name, no sign-up.
        </p>
      </form>
    </Shell>
  )
}

// ---------- In class ----------

export function InClass() {
  const { s, minute, over } = useClass()
  const me = myId()
  const [savedId, setSavedId] = useState<string | null>(null)

  if (!s.joined.includes(me)) return <Join />

  const saved = savedId ? s.taps.find((t) => t.id === savedId) : undefined
  if (saved) return <Saved tap={saved} onClose={() => setSavedId(null)} />
  if (over) return <ClassOver />

  const topic = topicAt(LECTURE, minute)
  const tap = () => {
    const id = newId('t')
    update((st) => addTap(st, { id, anonId: me, minute: currentMinute(st.clock, Date.now()) }))
    setSavedId(id)
  }

  return (
    <Shell tab="class" right={<LiveTag running={s.clock.running} over={over} />}>
      <div className="in-class">
        <p className="muted">
          {LECTURE.course}, {LECTURE.room}
        </p>
        <h1 className="topic" aria-live="polite">
          {topic.name}
        </h1>
        <div className="bell-wrap">
          <Art name="mascot-peek" className="bell-peek" width={640} height={400} />
          <Bell onClick={tap} />
        </div>
        <p className="lock-line">
          <Lock size={16} aria-hidden /> Only the count is shared.
        </p>
      </div>
    </Shell>
  )
}

function Saved({ tap, onClose }: { tap: Tap; onClose: () => void }) {
  const undo = () => {
    update((s) => undoTap(s, tap.id))
    onClose()
  }
  return (
    <Shell
      right={
        <button type="button" className="link" onClick={undo}>
          Undo
        </button>
      }
      band={
        <div className="saved-band">
          <Art name="badge-saved" className="badge" width={640} height={640} />
          <div>
            <h1>Saved at {clockLabel(LECTURE, tap.minute)}</h1>
            <p className="muted">{topicAt(LECTURE, tap.minute).name}</p>
          </div>
        </div>
      }
    >
      <div className="stack">
        <div>
          <h2>What happened?</h2>
          <p className="muted">Optional</p>
        </div>
        <div className="reasons" role="group" aria-label="What happened?">
          {REASONS.map((r) => {
            const Icon = REASON_ICON[r]
            const on = tap.reason === r
            return (
              <button
                key={r}
                type="button"
                className="reason"
                aria-pressed={on}
                onClick={() => update((s) => setReason(s, tap.id, r))}
              >
                <Icon size={34} strokeWidth={1.8} aria-hidden />
                <span>{REASON_LABEL[r]}</span>
                {on && <Check className="tick" size={18} strokeWidth={3} aria-hidden />}
              </button>
            )
          })}
        </div>
        {tap.reason ? (
          <button type="button" className="btn block" onClick={onClose}>
            Done
          </button>
        ) : (
          <button type="button" className="link center" onClick={onClose}>
            Skip
          </button>
        )}
      </div>
    </Shell>
  )
}

function ClassOver() {
  return (
    <Shell tab="class" band={<Art name="mascot-book" className="band-art" width={640} height={640} />}>
      <div className="stack">
        <h1>Class is over</h1>
        <p className="muted">Help a classmate, or look back at what lost you.</p>
        <a className="btn block" href="#/explain">
          Explain a moment
        </a>
        <a className="btn ghost block" href="#/moments">
          My lost moments
        </a>
      </div>
    </Shell>
  )
}

// ---------- Explain ----------

export function Explain() {
  const { s, minute, over, taps, size } = useClass()
  const me = myId()
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const prompt = over ? explainPrompt(LECTURE, taps, allExplanations(s), me, size, minute) : undefined

  if (!over || !prompt) {
    return (
      <Shell tab="explain" band={<Art name="mascot-sit" className="band-art" width={640} height={640} />}>
        <div className="stack">
          {!over ? (
            <>
              <h1>Explaining opens after class</h1>
              <p className="muted">Then you can help with a moment you understood.</p>
            </>
          ) : (
            <>
              <h1>{sent ? 'Sent. Thank you.' : 'Nothing to explain right now'}</h1>
              <p className="muted">
                {sent ? 'It goes to the classmates who got lost there.' : 'New moments show up after each class.'}
              </p>
              <a className="btn ghost block" href="#/moments">
                My lost moments
              </a>
            </>
          )}
        </div>
      </Shell>
    )
  }

  const send = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    update((st) => addExplanation(st, { id: newId('x'), anonId: me, topic: prompt.topic.name, text: t, helped: [] }))
    setText('')
    setSent(true)
  }

  return (
    <Shell tab="explain">
      <form className="stack" onSubmit={send}>
        {sent && (
          <p className="toast" role="status">
            Sent. Here is one more.
          </p>
        )}
        <div>
          <h1>{prompt.peak} got lost here</h1>
          <p className="muted">
            {prompt.topic.name}, {clockLabel(LECTURE, prompt.at)}
          </p>
        </div>
        <blockquote className="quote">{prompt.topic.slide}</blockquote>
        <label className="field">
          <span>Explain it in a line, your way</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={160} rows={3} />
        </label>
        <button className="btn block" type="submit" disabled={!text.trim()}>
          Send
        </button>
        <p className="lock-line">
          <Lock size={16} aria-hidden /> Anonymous
        </p>
      </form>
    </Shell>
  )
}

// ---------- My lost moments ----------

export function Moments() {
  const { s } = useClass()
  const me = myId()
  const mine = myMoments(LECTURE, allTaps(s), me)
  const due = dueMoments(s, me)

  return (
    <Shell tab="moments">
      <div className="stack">
        <h1>My lost moments</h1>
        {due.length > 0 && (
          <div className="due">
            <p>
              <strong>{due.length === 1 ? '1 moment' : `${due.length} moments`} to check</strong>
            </p>
            <a className="btn" href="#/review">
              Check now
            </a>
          </div>
        )}
        {mine.length === 0 ? (
          <div className="empty">
            <Art name="mascot-sit" className="empty-art" width={640} height={640} />
            <p>
              <strong>No lost moments yet.</strong>
            </p>
            <p className="muted">Tap I'm lost in class when something doesn't click.</p>
          </div>
        ) : (
          mine.map((m) => <MomentCard key={m.topic.name} m={m} />)
        )}
      </div>
    </Shell>
  )
}

function MomentCard({ m }: { m: MyMoment }) {
  const { s, over } = useClass()
  const me = myId()
  const [more, setMore] = useState(false)
  const list = explanationsFor(shownExplanations(s), m.topic.name).filter((e) => e.anonId !== me)

  return (
    <article className="card moment">
      <h2 className="h3">{m.topic.name}</h2>
      <p className="muted">
        {agoLabel(s.day)}, {clockLabel(LECTURE, m.minute)}
      </p>
      {!over ? (
        <p className="muted">Classmates explain it after class.</p>
      ) : list.length === 0 ? (
        <p className="muted">No explanations yet.</p>
      ) : (
        <>
          <ExplanationRow e={list[0]} />
          {list.length > 1 &&
            (more ? (
              list.slice(1).map((e) => <ExplanationRow key={e.id} e={e} />)
            ) : (
              <button type="button" className="link" onClick={() => setMore(true)}>
                {list.length - 1} more {list.length === 2 ? 'explanation' : 'explanations'}
              </button>
            ))}
        </>
      )}
      <NoteBox topic={m.topic.name} />
    </article>
  )
}

function ExplanationRow({ e }: { e: Explanation }) {
  const me = myId()
  const mine = e.helped.includes(me)
  return (
    <div className="expl">
      <p>{e.text}</p>
      <div className="expl-row">
        <span className="chip">Helped {e.helped.length}</span>
        <button
          type="button"
          className={`btn small ${mine ? '' : 'ghost'}`}
          aria-pressed={mine}
          onClick={() => update((s) => toggleHelped(s, e.id, me))}
        >
          {mine ? 'Helped you' : 'This helped'}
        </button>
      </div>
    </div>
  )
}

function NoteBox({ topic }: { topic: string }) {
  const s = useAppState()
  const me = myId()
  const note = noteFor(s, me, topic)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(note)

  if (!open) {
    return note ? (
      <div className="note">
        <NotebookPen size={18} aria-hidden />
        <p>{note}</p>
        <button
          type="button"
          className="link"
          onClick={() => {
            setText(note)
            setOpen(true)
          }}
        >
          Edit
        </button>
      </div>
    ) : (
      <button type="button" className="link" onClick={() => setOpen(true)}>
        Add a note
      </button>
    )
  }

  return (
    <form
      className="note-form"
      onSubmit={(e) => {
        e.preventDefault()
        update((st) => setNote(st, { anonId: me, topic, text }))
        setOpen(false)
      }}
    >
      <label className="field">
        <span>Your note. Only you see it.</span>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={120} autoFocus />
      </label>
      <div className="row">
        <button className="btn small" type="submit">
          Save note
        </button>
        <button type="button" className="link" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  )
}

// ---------- Makes sense now? ----------

export function Review() {
  const { s } = useClass()
  const me = myId()
  const mine = myMoments(LECTURE, allTaps(s), me)
  const due = dueMoments(s, me)
  const current = due[0]
  const fuzzy = mine.filter((m) => !isClear(reviewsFor(s, me, m.topic.name))).length
  const examDay = daysBetween(LECTURE.date, LECTURE.examDate)
  const upcoming = mine
    .map((m) => nextDue(LECTURE, reviewsFor(s, me, m.topic.name)))
    .filter((d): d is number => d !== null && d > s.day)
    .sort((a, b) => a - b)[0]

  const answer = (a: 'yes' | 'fuzzy') =>
    current && update((st) => addReview(st, { anonId: me, topic: current.topic.name, day: st.day, answer: a }))

  const top = current ? explanationsFor(shownExplanations(s), current.topic.name)[0] : undefined
  const note = current ? noteFor(s, me, current.topic.name) : ''

  return (
    <Shell tab="moments" band={<Art name="mascot-sit" className="band-art" width={640} height={640} />}>
      <div className="stack">
        {current ? (
          <>
            <h1>Makes sense now?</h1>
            <div className="card review">
              <h2 className="h3">{current.topic.name}</h2>
              <p className="muted">{agoLabel(s.day)}</p>
              <blockquote className="quote">{current.topic.slide}</blockquote>
              {top && <p className="expl-line">{top.text}</p>}
              {note && (
                <p className="note">
                  <NotebookPen size={18} aria-hidden /> {note}
                </p>
              )}
              <div className="row two">
                <button type="button" className="btn" onClick={() => answer('yes')}>
                  Yes
                </button>
                <button type="button" className="btn ghost" onClick={() => answer('fuzzy')}>
                  Still fuzzy
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <h1>{mine.length === 0 ? 'Nothing to check yet' : 'All caught up'}</h1>
            <p className="muted">
              {mine.length === 0
                ? "Tap I'm lost in class, and each moment comes back here."
                : upcoming !== undefined
                  ? `Next check on ${dateLabel(LECTURE, upcoming)}.`
                  : 'Every moment is clear. Good luck in the exam.'}
            </p>
            {mine.length > 0 && s.day < 21 && (
              <button type="button" className="btn ghost block" onClick={() => update((st) => setDay(st, 21))}>
                Demo: jump 3 weeks ahead
              </button>
            )}
          </>
        )}
        {mine.length > 0 && (
          <p className="foot">
            Exam on {dateLabel(LECTURE, examDay)}. {fuzzy} still fuzzy.
          </p>
        )}
      </div>
    </Shell>
  )
}
