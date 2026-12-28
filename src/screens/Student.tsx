import {
  ArrowLeft,
  BadgeCheck,
  BellRing,
  Bookmark,
  Check,
  ChevronRight,
  FileText,
  ImagePlus,
  Lock,
  MessageCircle,
  Mic,
  NotebookPen,
  Paperclip,
  PenLine,
  Plus,
  Square,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { REASON_ICON } from '../components/reasonIcons'
import { Art, Bell, Logo, ThemeToggle } from '../components/ui'
import type { Command, EarlierMomentView, ExplanationView, Keepsake, StudentMomentView, StudentView } from '../lib/engine'
import { pack } from '../lib/carry'
import { classKey, findKept, hasKept, isStored, keptView, practise, removeKept, useKept } from '../lib/kept'
import { practiceCalendar, remainingDays } from '../lib/calendar'
import { CHECK_LIMITS, MEDIA_COUNT, ASIDE, MEDIA_TYPES, PRIVACY_FLOOR, REASONS, REASON_LABEL, WINDOW, agoLabel, clockLabel, dateLabel, daysBetween, revealLabel, shownCount, validCheck, type Check as Question, type Media, type Reason } from '../lib/lecture'
import { deleteMedia, getMediaUrl, prepareFile, recordVoice, releaseMediaUrl, saveMedia, type Draft } from '../lib/media'
import { changeView } from '../lib/motion'
import { carryNote, setNote, startNote, undoNote, useNote, useRecall } from '../lib/notes'
import { connecting, live, liveAvailable, liveSearch, remote } from '../lib/remote'
import { DEFAULT_CODE, SCENARIOS } from '../lib/scenarios'
import {
  codeExists,
  dispatch,
  go,
  myCode,
  myId,
  newId,
  routeCode,
  setMyCode,
  useNow,
  useStudentView,
} from '../lib/store'
import './student.css'

type Tab = 'class' | 'explain' | 'moments'

// ---------- Shell ----------

function useCommand() {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(''), 6000)
    return () => clearTimeout(timer)
  }, [error])

  async function send(cmd: Command) {
    setSending(true)
    setError('')
    try {
      const result = await dispatch(cmd)
      if (!result.ok) setError(result.note)
      return result.ok
    } catch {
      setError('Could not send. Try again.')
      return false
    } finally {
      setSending(false)
    }
  }

  return { send, sending, error, setError }
}

function ErrorLine({ error }: { error: string }) {
  if (!error) return null
  return (
    <p className="error" role="alert">
      {error}
    </p>
  )
}

// A link may specify a different class from the one saved in this tab.
function routeDate() {
  return new URLSearchParams(window.location.hash?.split('?')[1]).get('date')
}

function studentHref(path: string, topic?: string, v?: StudentView) {
  const code = routeCode() ?? (hasKept() ? myCode() : null)
  const date = v && live && !v.demo ? v.lecture.date : routeDate()
  const query = new URLSearchParams()
  if (code) query.set('code', code)
  if (date && (path === 'moments' || path === 'review')) query.set('date', date)
  if (topic) query.set('topic', topic)
  return query.size ? `#/${path}?${query}` : `#/${path}`
}

function momentHref(v: StudentView, topic?: string, path = 'moments') {
  const params = new URLSearchParams({ code: v.code, date: v.lecture.date, ...(topic && { topic }) })
  return (live || !liveAvailable ? '' : '?live') + `#/${path}?` + params
}

function selectedTopic() {
  return new URLSearchParams(window.location.hash?.split('?')[1]).get('topic')
}

function Shell({
  v,
  tab,
  band,
  right,
  wide,
  children,
}: {
  v?: StudentView
  tab?: Tab
  /** Use the width of a laptop. On a phone it makes no difference. */
  wide?: boolean
  band?: ReactNode
  right?: ReactNode
  children: ReactNode
}) {
  return (
    <div className={wide ? 'student wide' : 'student'}>
      <header className="s-top">
        <Logo />
        <div className="s-top-right">
          {!!v?.simulated && <span className="demo-tag">Demo data</span>}
          {right}
          <ThemeToggle />
        </div>
      </header>
      {band && <div className="s-band">{band}</div>}
      <main className="sheet">{children}</main>
      {tab && v && <Tabs tab={tab} v={v} />}
    </div>
  )
}

function Tabs({ tab, v }: { tab: Tab; v: StudentView }) {
  const items: { id: Tab; label: string; Icon: LucideIcon; dot: boolean }[] = [
    { id: 'class', label: 'Class', Icon: BellRing, dot: v.askBetter },
    { id: 'explain', label: 'Explain', Icon: MessageCircle, dot: v.over && !!v.prompt },
    { id: 'moments', label: 'My moments', Icon: Bookmark, dot: v.moments.some((m) => m.due) },
  ]
  return (
    <nav className="tabs" aria-label="Student">
      {items.map(({ id, label, Icon, dot }) => (
        <a key={id} href={studentHref(id, undefined, v)} className="tab" aria-current={tab === id ? 'page' : undefined}>
          <span className="tab-icon">
            <Icon size={22} aria-hidden />
            {dot && (
              <span className="tab-dot">
                <span className="sr-only">New </span>
              </span>
            )}
          </span>
          {label}
        </a>
      ))}
    </nav>
  )
}

function LiveTag({ running, over, notStarted }: { running: boolean; over: boolean; notStarted?: boolean }) {
  if (notStarted) return <span className="live-tag">Not started</span>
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

// ---------- Join ----------

function cleanCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)
}

function CodeBoxes({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled: boolean }) {
  return (
    <label className="code">
      <span className="sr-only">Class code</span>
      <input
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(cleanCode(e.target.value))}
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
  const initial = routeCode() ?? ''
  return <JoinForm key={initial} initial={cleanCode(initial)} />
}

function JoinForm({ initial }: { initial: string }) {
  const [code, setCode] = useState(initial)
  const { send, sending, error, setError } = useCommand()
  const form = useRef<HTMLFormElement>(null)
  const submitted = useRef(false)
  useEffect(() => {
    if (submitted.current || initial.length !== 4 || !location.hash.startsWith('#/join?')) return
    if (!(live && new URLSearchParams(location.search).has('live')) && !location.hash.includes('&auto=1')) return
    submitted.current = true
    form.current?.requestSubmit()
  }, [initial])

  const changeCode = (value: string) => {
    setCode(value)
    setError('')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (sending || code.length !== 4) return
    if (live && SCENARIOS[code] && !new URLSearchParams(location.search).has('server')) {
      location.replace(location.pathname + '#/join?code=' + code + '&auto=1')
      return
    }
    if (!codeExists(code)) {
      if (liveAvailable && !live) {
        location.assign('?live#/join?code=' + code)
        return
      }
      setError(`No class has the code ${code}. The demo class is ${DEFAULT_CODE}.`)
      return
    }
    if (await send({ type: 'join', code, anonId: myId() })) {
      setMyCode(code)
      go(!live && window.parent === window ? '/class' : `/class?code=${code}`)
    }
  }

  return (
    <Shell band={<Art name="mascot-peek" className="peek" width={640} height={400} />}>
      <form ref={form} className="stack" onSubmit={submit} noValidate>
        <h1>Join a class</h1>
        <p className="muted">Enter the code from your teacher.</p>
        <CodeBoxes value={code} onChange={changeCode} disabled={sending} />
        {live && sending && <p className="muted" role="status">{connecting}</p>}
        <ErrorLine error={error} />
        <button className="btn block" type="submit" disabled={sending || code.length < 4}>
          Join class
        </button>
        <button type="button" className="link center" disabled={sending} onClick={() => changeCode(DEFAULT_CODE)}>
          Use the demo code
        </button>
        {window.parent === window && !SCENARIOS[initial] && <MyMomentsLink />}
        <p className="lock-line">
          <Lock size={16} aria-hidden /> {live ? 'No name. Class data is held on the server.' : 'No name, no sign-up.'}
        </p>
      </form>
    </Shell>
  )
}

function MyMomentsLink() {
  const classes = useKept()
  const now = useNow(60_000)
  if (!classes.length) return null
  const due = classes.reduce((n, k) => n + keptView(k, now).moments.filter((m) => m.due).length, 0)
  return <a className="link center" href="#/moments">My moments{due > 0 && `, ${due} due`}</a>
}

// ---------- In class ----------

export function InClass() {
  const code = myCode()
  const v = useStudentView(code)
  const [savedId, setSavedId] = useState<string | null>(null)
  const [tapping, setTapping] = useState(false)
  const { send, sending, error } = useCommand()
  const lastId = v?.lastTap?.id
  const lastTopic = v?.lastTap?.topic

  // The student can move their tap, and so can the teacher, with "Still on this". The note goes along.
  useLayoutEffect(() => {
    if (lastId && lastTopic) carryNote(code, lastId, lastTopic)
  }, [code, lastId, lastTopic])

  if (!v?.isJoined) return <Join />
  if (v.over) return <ClassOver v={v} error={error} />
  if (v.lastTap?.id === savedId) {
    return <Saved key={savedId} v={v} tap={v.lastTap} onClose={() => changeView(() => setSavedId(null), true)} />
  }

  const early = v.notStarted && !v.demo

  const tap = async (keep?: true) => {
    const id = newId('t')
    // The updated view can arrive before the response. Keep the original bell
    // in the snapshot until Saved takes over, even if cooldown has begun.
    setTapping(true)
    startNote(code, id, v.topic.name)
    if (await send({ type: 'tap', code, anonId: v.me, id, ...(keep && { private: keep }) })) {
      changeView(() => {
        setSavedId(id)
        setTapping(false)
      })
    } else setTapping(false)
  }

  return (
    <Shell v={v} tab="class" wide right={<LiveTag running={v.running} over={v.over} notStarted={early} />}>
      <div className="in-class">
        {/* On a laptop these two groups sit left of the button. On a phone they make no difference. */}
        <div className="class-now">
          <p className="muted">
            {v.lecture.course}, {v.lecture.room}
          </p>
          <h1 className="topic" aria-live="polite">
            {v.topic.name}
          </h1>
          <Recovery v={v} />
        </div>
        <div className="bell-wrap">
          <Art name="mascot-rim" className="bell-peek" width={640} height={501} />
          <Bell onClick={() => tap()} disabled={sending || tapping || v.coolingDown || early} aria-busy={tapping} />
        </div>
        <div className="class-more">
          <p className="lock-line">
            <Lock size={16} aria-hidden /> Your name is never sent.
          </p>
          {!tapping && v.coolingDown && v.lastTap && (
            <p className="cooling">
              <span role="status">{v.lastTap.private ? 'Saved just for you' : 'Counted'}. Tap again after {clockLabel(v.lecture, v.lastTap.minute + WINDOW)}</span>
              {v.lastTap.movable && (
                <button type="button" className="link" aria-label="Change my last tap" onClick={() => changeView(() => setSavedId(v.lastTap!.id))}>Change</button>
              )}
            </p>
          )}
          {!tapping && v.coolingDown && v.lastTap && v.lastTap.topic !== ASIDE.name && (
            <p className="muted cooling-next">After class, look in My moments for help from classmates and some practice.</p>
          )}
          {early && <p role="status">Opens when your teacher starts the lecture.</p>}
          {!tapping && !v.coolingDown && !early && (
            <button type="button" className="link center" disabled={sending} onClick={() => tap(true)}>Save it just for me</button>
          )}
          {v.holding && <p className="demo-tag">Demo paused here until you tap.</p>}
          <ErrorLine error={error} />
        </div>
        <Topics v={v} />
      </div>
    </Shell>
  )
}

/** Laptops only: where the lecture is. A phone keeps the button alone. */
function Topics({ v }: { v: StudentView }) {
  const { topics } = v.lecture
  const now = topics.findIndex((t) => t.name === v.topic.name)
  const list = useRef<HTMLOListElement>(null)

  // A long list scrolls by itself, so the current topic is always in view.
  useEffect(() => {
    const row = list.current?.children[now] as HTMLElement | undefined
    if (list.current && row) list.current.scrollTop = row.offsetTop - list.current.offsetTop - row.offsetHeight
  }, [now])

  return (
    <section className="class-topics" aria-labelledby="class-topics">
      <h2 id="class-topics">Today's topics</h2>
      <ol ref={list}>
        {topics.map((t, i) => (
          <li key={t.name} aria-current={i === now ? 'step' : undefined} className={i < now ? 'done' : undefined}>
            <span>{clockLabel(v.lecture, t.start)}</span>
            <span>{t.name}</span>
            {i < now ? <Check size={16} aria-label="Done" /> : i === now && <b>Now</b>}
          </li>
        ))}
      </ol>
    </section>
  )
}

function Recovery({ v }: { v: StudentView }) {
  const { send, sending, error } = useCommand()
  const reply = (answer: 'yes' | 'no') => send({ type: 'better', code: v.code, anonId: v.me, answer })
  if (v.askBetter) {
    return (
      <section className="card student-recovery" aria-labelledby="better">
        <h2 id="better" aria-live="polite">Better now?</h2>
        <div className="row two">
          <button type="button" className="btn small" disabled={sending} onClick={() => reply('yes')}>Yes</button>
          <button type="button" className="btn small ghost" disabled={sending} onClick={() => reply('no')}>Still lost</button>
        </div>
        <ErrorLine error={error} />
      </section>
    )
  }
  if (error) return <ErrorLine error={error} />
  if (!v.acked || v.over) return null
  return (
    <p className="toast student-ack" role="status">
      Your teacher is going over it again.
    </p>
  )
}

function Saved({
  v,
  tap,
  onClose,
}: {
  v: StudentView
  tap: NonNullable<StudentView['lastTap']>
  onClose: () => void
}) {
  const [picked, setPicked] = useState(tap.reason)
  // A reason in the student's own words is their private note on the topic. It never leaves the device.
  const note = useNote(v.code, tap.topic)
  const [draft, setDraft] = useState<{ topic: string; text: string | null }>()
  const [moving, setMoving] = useState(false)
  const asked = tap.topic === ASIDE.name
  // What the line says while they write, or null while it is closed.
  const own = draft?.topic === tap.topic ? draft.text : note || (asked ? '' : null)
  const setOwn = (text: string | null) => setDraft({ topic: tap.topic, text })
  const { send, sending, error } = useCommand()
  const target = { code: v.code, anonId: v.me, id: tap.id }

  const undo = async () => {
    if (!(await send({ type: 'undo', ...target }))) return
    undoNote(v.code, tap.id)
    onClose()
  }
  const keepPrivate = () => send({ type: 'private', ...target, on: !tap.private })
  const choose = async (reason: Reason) => {
    setPicked(reason)
    if (!(await send({ type: 'reason', ...target, reason }))) setPicked(tap.reason)
  }

  const move = async (topic: string) => {
    if (topic !== tap.topic) {
      if (!(await send({ type: 'topic', ...target, topic }))) return
      setDraft(undefined)
    }
    setMoving(false)
  }

  const undoLink = (
    <button type="button" className="link" disabled={sending} onClick={undo}>
      Undo
    </button>
  )
  const head = (
    <div className="saved-band">
      <Art name="badge-saved" className="badge" width={640} height={640} />
      <div>
        <h1>Saved at {clockLabel(v.lecture, tap.minute)}</h1>
        <p className="muted" aria-live="polite">{tap.topic}{tap.private && '. Not counted: only you see it.'}</p>
        {tap.movable && (
          <button type="button" className="link not-this" aria-expanded={moving} disabled={sending} onClick={() => setMoving(!moving)}>
            Not this?
          </button>
        )}
      </div>
    </div>
  )

  return (
    <Shell v={v} wide right={undoLink} band={head}>
      {/* On a laptop the heading moves into the card, and the one above is hidden. */}
      <div className="wide-card saved-card">
        {head}
        {undoLink}
      </div>
      <div className="stack saved-reasons">
        <Recovery v={v} />
        {moving && tap.movable ? (
          <section className="move-topic">
            <h2>What lost you?</h2>
            <ul>
              {[...v.lecture.topics, ASIDE].map(({ name }) => (
                <li key={name}>
                  <button type="button" aria-pressed={name === tap.topic} disabled={sending} onClick={() => move(name)}>
                    {name}{name === tap.topic && <Check size={18} strokeWidth={3} aria-hidden />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <>
          <div>
            <h2>What happened?</h2>
            <p className="muted">Optional</p>
          </div>
          <div className="reasons" role="group" aria-label="What happened?">
            {REASONS.map((r) => {
              const Icon = REASON_ICON[r]
              const on = picked === r
              return (
                <button
                  key={r}
                  type="button"
                  className="reason"
                  aria-pressed={on}
                  disabled={sending}
                  onClick={() => choose(r)}
                >
                  <Icon size={34} strokeWidth={1.8} aria-hidden />
                  <span>{REASON_LABEL[r]}</span>
                  {on && <Check className="tick" size={18} strokeWidth={3} aria-hidden />}
                </button>
              )
            })}
            <button type="button" className="reason own" aria-expanded={own !== null} aria-controls="own-reason"
              onClick={() => setOwn(own === null ? note : null)}>
              <PenLine size={24} strokeWidth={1.8} aria-hidden />
              <span>Something else</span>
            </button>
          </div>
          {own === null && !tap.private && <p className="muted reason-note">Your teacher sees the reason, never your name.</p>}
          {own !== null && (
            <form className="own-reason" id="own-reason" onSubmit={(e) => {
              e.preventDefault()
              onClose()
            }}>
              <input value={own} maxLength={120} autoFocus={!note} enterKeyHint="done" placeholder={asked ? 'What was the question?' : 'What lost you?'}
                aria-label={asked ? 'What was the question?' : 'What lost you?'} aria-describedby="own-privacy"
                onChange={(e) => {
                  setOwn(e.target.value)
                  setNote(v.code, tap.topic, e.target.value)
                }} />
              <p className="muted"><span id="own-privacy">Only you see this. Saved in My moments.</span> <span>{own.length}/120</span></p>
            </form>
          )}
          </>
        )}
        <ErrorLine error={error} />
        <button type="button" className="link center" aria-pressed={!!tap.private} disabled={sending} onClick={keepPrivate}>
          {tap.private ? 'Count me too' : 'Save it just for me'}
        </button>
        {picked || own !== null ? (
          <button type="button" className="btn block" disabled={sending} onClick={onClose}>
            Done
          </button>
        ) : (
          <button type="button" className="link center" disabled={sending} onClick={onClose}>
            Skip
          </button>
        )}
      </div>
    </Shell>
  )
}

function Recap({ topics }: { topics: string[] }) {
  return (
    <section className="card student-recap">
      <h2>Next class goes over</h2>
      <ol>
        {topics.map((topic) => (
          <li key={topic}>{topic}</li>
        ))}
      </ol>
    </section>
  )
}

function ClassOver({ v, error }: { v: StudentView; error: string }) {
  const mine = v.moments.length > 0
  return (
    <Shell
      v={v}
      tab="class"
      wide
      right={<LiveTag running={v.running} over={v.over} />}
      band={<Art name="mascot-book" className="band-art" width={640} height={640} />}
    >
      <div className="stack wide-card over-card">
        <h1>Class is over</h1>
        <Recovery v={v} />
        <p className="muted">
          {!mine ? 'Help a classmate with a part you followed.'
            // The live server forgets a class once every phone has left, so this can't promise "later tonight".
            : v.demo ? 'Look back at what lost you, or help a classmate.' : 'New explanations reach this phone while Huh is open.'}
        </p>
        <ErrorLine error={error} />
        {v.recap && <Recap topics={v.recap} />}
        {/* A student who got lost comes for their own moment first. */}
        <a className={mine ? 'btn block' : 'btn ghost block'} href={studentHref('moments', undefined, v)}>
          My lost moments
        </a>
        <a className={mine ? 'btn ghost block' : 'btn block'} href={studentHref('explain')}>
          Explain a moment
        </a>
        <Art name="mascot-book" className="practise-art" width={640} height={640} />
      </div>
      {mine && (
        <section className="over-moments" aria-labelledby="over-moments">
          <h2 id="over-moments">Your moments today</h2>
          {v.moments.map((m) => <MomentRow key={m.topic.name} v={v} m={m} />)}
        </section>
      )}
    </Shell>
  )
}

// ---------- Explain ----------

function duration(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function Attachment({ item, blob }: { item: Media; blob?: Blob }) {
  const { id, src, kind, name, bytes, seconds } = item
  const [url, setUrl] = useState<string | null>(() => src ? import.meta.env.BASE_URL + src.slice(1) : null)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const player = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    const audio = player.current
    return () => audio?.pause()
  }, [url])

  useEffect(() => {
    if (src) return
    let active = true
    let current: string | undefined
    const load = blob ? Promise.resolve(URL.createObjectURL(blob)) : getMediaUrl(id)
    load.then((value) => {
      if (!active) return releaseMediaUrl(value)
      current = value
      setUrl(value)
    }, () => {
      if (active) setUrl('')
    })
    return () => {
      active = false
      if (current) releaseMediaUrl(current)
    }
  }, [id, src, blob])

  if (url === null) return <span className="media-hint muted">Opening attachment…</span>
  if (!url) return <span className="media-hint muted">{name} is unavailable on this device.</span>
  if (kind === 'image') {
    return (
      <>
        <button ref={trigger} type="button" className="media-photo" aria-label={'Enlarge ' + name}
          onClick={() => dialog.current?.showModal()}>
          <img src={url} alt={name} />
        </button>
        <dialog ref={dialog} className="media-dialog" aria-label={name} onClose={() => trigger.current?.focus()}>
          <button type="button" className="link" onClick={() => dialog.current?.close()}>
            <X size={18} aria-hidden /> Close
          </button>
          <img src={url} alt={name} />
        </dialog>
      </>
    )
  }
  if (kind === 'audio') {
    return (
      <div className="media-audio">
        <audio ref={player} src={url} aria-label={name} controls preload="metadata" />
        {seconds && <span>{duration(Math.ceil(seconds))}</span>}
      </div>
    )
  }
  return (
    <a className="media-file" href={url} target="_blank" rel="noopener noreferrer">
      <FileText size={18} aria-hidden /> <span>{name}</span> <small>{fileSize(bytes)}</small>
      <span className="sr-only">Opens in a new tab</span>
    </a>
  )
}

export function ExplanationMedia({ explanation }: { explanation: ExplanationView }) {
  if (explanation.hidden) return null
  if (explanation.mediaPending) {
    return <span className="media-hint muted">Attachment waiting for your teacher's check</span>
  }
  if (!explanation.media?.length) return null
  return (
    <div className="media-list">
      {explanation.media.map((item) => <Attachment key={item.id} item={item} />)}
    </div>
  )
}

function SentExplanations({ v }: { v: StudentView }) {
  if (!v.myExplanations?.length) return null
  return (
    <section className="stack">
      <h2>Your explanations</h2>
      {v.myExplanations.map((e) => (
        <div className="expl" key={e.id}>
          <strong>{e.topic}</strong>
          <p>{e.text}</p>
          <ExplanationMedia explanation={e} />
          {!!e.media?.length && !e.checked && <span className="media-hint muted">Only you and your teacher can see these attachments.</span>}
          {(e.helped > 0 || e.checked) && (
            <p className="expl-credit" aria-live="polite">
              {e.helped > 0 && <span>Helped {shownCount(e.helped).toLowerCase()} {e.helped >= PRIVACY_FLOOR ? 'classmates' : 'so far'}</span>}
              {e.checked && <Checked />}
            </p>
          )}
        </div>
      ))}
    </section>
  )
}

export function Explain() {
  const code = myCode()
  const v = useStudentView(code)
  if (!v?.isJoined) return <Join />
  return <ExplainScreen key={code} v={v} />
}

function ExplainScreen({ v }: { v: StudentView }) {
  const [sentTopic, setSentTopic] = useState<string | null>(null)
  const { prompt, over } = v

  if (!over || !prompt) {
    return (
      <Shell v={v} tab="explain" wide band={<Art name="mascot-sit" className="band-art" width={640} height={640} />}>
        <div className="stack ex-none">
          <section className="stack wide-card" aria-label="Explain">
            {!over ? (
              <>
                <h1>Explaining opens after class</h1>
                <p className="muted">Then you can help with a moment you understood.</p>
              </>
            ) : (
              <>
                <h1 aria-live="polite">{sentTopic ? 'Sent. Thank you.' : 'Nothing to explain right now'}</h1>
                <p className="muted">
                  {sentTopic ? 'It goes to the classmates who got lost there.' : 'New moments show up after each class.'}
                </p>
                <a className="btn ghost block" href={studentHref('moments', undefined, v)}>
                  My lost moments
                </a>
              </>
            )}
            <Art name="mascot-sit" className="practise-art" width={640} height={640} />
          </section>
          {over && <SentExplanations v={v} />}
        </div>
      </Shell>
    )
  }

  return (
    <Shell v={v} tab="explain" wide>
      <div className="stack">
        <ExplainForm key={prompt.topic.name} v={v} prompt={prompt} sentTopic={sentTopic} setSentTopic={setSentTopic} />
        <SentExplanations v={v} />
      </div>
    </Shell>
  )
}

type Pending = Draft & { key: string }

const NO_SUGGESTION = { question: '', right: '', wrong: '', wrong2: '' }

/** Empty is fine (undefined). Half filled in is null. The right answer lands in a random place. */
function suggestedCheck(s: typeof NO_SUGGESTION): Question | null | undefined {
  const [question, right, ...wrong] = [s.question, s.right, s.wrong, s.wrong2].map((line) => line.trim())
  const others = wrong.filter(Boolean)
  if (!question && !right && !others.length) return undefined
  const answer = Math.floor(Math.random() * (others.length + 1))
  const options = [...others.slice(0, answer), right, ...others.slice(answer)]
  const check = { question, options, answer }
  return validCheck(check) ? check : null
}

function ExplainForm({ v, prompt, sentTopic, setSentTopic }: {
  v: StudentView
  prompt: NonNullable<StudentView['prompt']>
  sentTopic: string | null
  setSentTopic: (topic: string | null) => void
}) {
  const [text, setText] = useState('')
  const [drafts, setDrafts] = useState<Pending[]>([])
  const [suggestion, setSuggestion] = useState(NO_SUGGESTION)
  const [suggestionError, setSuggestionError] = useState('')
  const [busy, setBusy] = useState<'' | 'preparing' | 'microphone' | 'recording' | 'sending'>('')
  const [mediaError, setMediaError] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [adding, setAdding] = useState(false)
  const recorder = useRef<AbortController | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const photo = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const { send, sending, error, setError } = useCommand()
  const minimum = drafts.length ? 3 : 4
  const locked = sending || !!busy
  const full = drafts.length >= MEDIA_COUNT
  const ready = !locked && text.trim().replace(/\s+/g, ' ').length >= minimum

  useEffect(() => () => recorder.current?.abort(), [])

  // When the phone's keyboard opens, bring the whole box and Send above it.
  useEffect(() => {
    const view = window.visualViewport
    let height = view?.height ?? 0
    const keepInView = () => {
      if (!view) return
      const field = document.activeElement
      if (view.scale === 1 && view.height < height && field?.id === 'explanation') field.parentElement?.scrollIntoView({ block: 'start' })
      height = view.height
    }
    view?.addEventListener('resize', keepInView)
    return () => view?.removeEventListener('resize', keepInView)
  }, [])

  async function add(selected?: File, photoOnly = false) {
    if (locked || full) return
    setMediaError('')
    setBusy(selected ? 'preparing' : 'microphone')
    const controller = new AbortController()
    recorder.current = controller
    try {
      const draft = selected
        ? await prepareFile(selected, photoOnly)
        : await recordVoice(controller.signal, (finish) => {
          stop.current = finish
          setElapsed(0)
          setBusy('recording')
        }, setElapsed)
      const key = newId('draft')
      setDrafts((items) => [...items, { ...draft, key }])
      setAdding(false)
    } catch (err) {
      if (!controller.signal.aborted) {
        setMediaError(err instanceof Error && !(err instanceof DOMException) ? err.message : 'Could not add the attachment.')
      }
    } finally {
      recorder.current = null
      stop.current = null
      setBusy('')
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    const check = prompt.canSuggest ? suggestedCheck(suggestion) : undefined
    if (check === null) {
      setSuggestionError('Add a question, its right answer and at least one different wrong answer, or clear all four.')
      return
    }
    setBusy('sending')
    setMediaError('')
    const media: Media[] = []
    let sent = false
    try {
      for (const { blob, info } of drafts) media.push({ ...info, id: await saveMedia(blob) })
      sent = await send({
        type: 'explain', code: v.code, anonId: v.me, id: newId('x'),
        topic: prompt.topic.name, text, media: media.length ? media : undefined, check,
      })
      if (sent) {
        setDrafts([])
        setText('')
        setSuggestion(NO_SUGGESTION)
        setSentTopic(prompt.topic.name)
      }
    } catch {
      setMediaError('Could not save attachments. Check storage on this device.')
    } finally {
      if (!sent) await Promise.allSettled(media.map((item) => deleteMedia(item.id)))
      setBusy('')
    }
  }

  return (
    <form className="stack ex-form" onSubmit={submit}>
      {sentTopic && sentTopic !== prompt.topic.name && (
        <p className="toast" role="status">
          Sent. Here is one more.
        </p>
      )}
      {/* On a laptop this is the card on the left. On a phone the wrapper makes no difference. */}
      <div className="ex-topic wide-card">
        <div className="ex-head" aria-live="polite">
          <h1>{prompt.topic.name}</h1>
          <span className="muted">at {clockLabel(v.lecture, prompt.at)}</span>
          <p className="ex-need muted">
            <Users size={17} aria-hidden /> {prompt.peakLabel} classmates need help with this
          </p>
        </div>
        {prompt.topic.slide && (
          <div>
            <p className="muted ex-label">Your teacher’s key idea</p>
            <blockquote className="quote ex-idea">{prompt.topic.slide}</blockquote>
          </div>
        )}
      </div>
      <div className="stack ex-answer">
        <div className="ex-box">
          <label className="sr-only" htmlFor="explanation">Explain it in your words</label>
          <textarea
            id="explanation"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setError('')
              setSentTopic(null)
            }}
            maxLength={160}
            rows={4}
            required
            placeholder="Explain it in your words"
            readOnly={busy === 'sending'}
            aria-invalid={!!error}
            aria-describedby={live ? 'explanation-count' : 'explanation-count explanation-short'}
          />
          <span className="muted student-counter" id="explanation-count">{text.length}/160</span>
          {!live && <div className="ex-tools" role="group" aria-label="Attachments">
            <button type="button" className="ex-add" disabled={locked || full} aria-expanded={adding} aria-controls="ex-choices"
              aria-label="Add a photo or file" onClick={() => setAdding(!adding)}>
              <Plus size={24} aria-hidden />
            </button>
            <span className="muted ex-short" id="explanation-short">
              {text && text.trim().length < minimum ? `At least ${minimum} characters` : ''}
            </span>
            {busy === 'recording' ? (
              <button type="button" className="media-stop" onClick={() => stop.current?.()}>
                <Square size={16} fill="currentColor" aria-hidden /> Stop <span role="timer">{duration(elapsed)} / 1:00</span>
              </button>
            ) : (
              <button type="button" disabled={locked || full} onClick={() => void add()} aria-describedby="attach-privacy">
                <Mic size={20} aria-hidden /> Voice note
              </button>
            )}
          </div>}
        </div>
        <ErrorLine error={error} />
        {!live && <div className="media-picker">
          <input hidden type="file" ref={photo} aria-label="Photo" accept={MEDIA_TYPES.image.join(',')}
            onChange={(e) => {
              const selected = e.target.files?.[0]
              e.target.value = ''
              if (selected) void add(selected, true)
            }} />
          <input hidden type="file" ref={file} aria-label="PDF or file"
            accept={[...MEDIA_TYPES.pdf, ...MEDIA_TYPES.file, ...MEDIA_TYPES.audio, '.docx', '.pptx', '.webm', '.m4a', '.mp4'].join(',')}
            onChange={(e) => {
              const selected = e.target.files?.[0]
              e.target.value = ''
              if (selected) void add(selected)
            }} />
          <div className="media-actions" id="ex-choices" hidden={!adding || full}>
            <button type="button" disabled={locked} onClick={() => photo.current?.click()}>
              <ImagePlus size={18} aria-hidden /> Photo
            </button>
            <button type="button" disabled={locked} onClick={() => file.current?.click()}>
              <Paperclip size={18} aria-hidden /> PDF or file
            </button>
          </div>
          <ErrorLine error={mediaError} />
          <p className="media-hint muted" id="attach-privacy" hidden={!adding && !busy && !drafts.length}>
            A voice, or a name in a photo, can identify you. Classmates get attachments only after your teacher verifies them.
          </p>
          <p className="media-hint muted" role="status">
            {busy ? { preparing: 'Preparing file…', microphone: 'Starting microphone…', recording: 'Recording', sending: 'Sending…' }[busy]
              : full ? 'That is the most you can add: 3.' : ''}
          </p>
          {drafts.map(({ info, blob, key }) => (
            <div className="media-draft" key={key}>
              <Attachment item={{ ...info, id: key }} blob={blob} />
              <button className="link" type="button" disabled={locked} aria-label={'Remove ' + info.name}
                onClick={() => {
                  setDrafts(drafts.filter((d) => d.key !== key))
                  setMediaError('')
                }}>
                Remove
              </button>
            </div>
          ))}
        </div>}
      </div>
      {prompt.canSuggest && (
        <details className="suggest">
          <summary>Suggest a practice question (optional)</summary>
          <div className="suggest-fields">
            <label className="field">
              Question
              <textarea value={suggestion.question} maxLength={CHECK_LIMITS.question} rows={2} readOnly={busy === 'sending'}
                onChange={(e) => {
                  setSuggestion({ ...suggestion, question: e.target.value.replace(/\s*\n\s*/g, ' ') })
                  setSuggestionError('')
                }} />
            </label>
            {([
              ['right', 'Right answer', CHECK_LIMITS.option],
              ['wrong', 'Wrong answer', CHECK_LIMITS.option],
              ['wrong2', 'Another wrong answer (optional)', CHECK_LIMITS.option],
            ] as const).map(([key, label, maxLength]) => (
              <label className="field" key={key}>
                {label}
                <input value={suggestion[key]} maxLength={maxLength} readOnly={busy === 'sending'}
                  onChange={(e) => {
                    setSuggestion({ ...suggestion, [key]: e.target.value })
                    setSuggestionError('')
                  }} />
              </label>
            ))}
            <p className="media-hint muted">Classmates get it only after your teacher verifies it.</p>
          </div>
        </details>
      )}
      <ErrorLine error={suggestionError} />
      <button className="btn block" type="submit" disabled={!ready}>
        Send
      </button>
      <p className="muted ex-who">Classmates and your teacher can read this. Your name isn’t shown.</p>
    </form>
  )
}

// ---------- My moments ----------

type ListedMoment = StudentMomentView | EarlierMomentView

function topicName(m: ListedMoment) {
  return 'date' in m ? m.topic : m.topic.name
}

function when(v: StudentView, m: ListedMoment) {
  return 'date' in m
    ? dateLabel(v.lecture, daysBetween(v.lecture.date, m.date))
    : `${agoLabel(v.day)} · ${clockLabel(v.lecture, m.minute)}`
}

// Earlier demo classes only need ids and choices.
function readProgress(v: StudentView, m: EarlierMomentView): number[] {
  try {
    const data = JSON.parse(localStorage.getItem(practiceKey(v, m)) ?? '[]')
    return Array.isArray(data) && data.every((i) => Number.isInteger(i) && m.check.options[i]) ? data : []
  } catch {
    return []
  }
}

function saveProgress(key: string, attempts: number[]) {
  try {
    localStorage.setItem(key, JSON.stringify(attempts))
  } catch {
    // Practice still works in memory with storage disabled.
  }
}

function practiceKey(v: StudentView, m: EarlierMomentView) {
  return `huh:practice:${v.code}:${v.me}:${m.date}`
}

function seenKey(v: StudentView, id: string) {
  return `huh:opened:${v.code}:${v.me}:${id}`
}

function useOpened(key?: string) {
  useEffect(() => {
    if (!key) return
    try {
      localStorage.setItem(key, '1')
    } catch {
      // Storage may be unavailable.
    }
  }, [key])
}

function answeredEarlier(v: StudentView, m: EarlierMomentView) {
  return m.answered || readProgress(v, m).length > 0
}

function hasNew(v: StudentView, m: ListedMoment) {
  try {
    return 'date' in m
      ? !m.answered && !localStorage.getItem(seenKey(v, m.date))
      : m.explanations.some((e) => !localStorage.getItem(seenKey(v, e.id)))
  } catch {
    return false
  }
}

function dueDate(v: StudentView, m: StudentMomentView) {
  return Date.parse(v.lecture.date) + (m.nextDue ?? 0) * 86_400_000
}

/** On a laptop, the one thing to do next gets the large card. A phone has the row above the list instead. */
function PractiseNow({ v, m, more, next, href, details }: {
  v?: StudentView
  m?: ListedMoment
  more: number
  next?: { v: StudentView; m: StudentMomentView }
  href?: string
  details?: string
}) {
  return (
    <section className="practise-now" aria-label="Practice">
      <div>
        <p>{v && m ? 'Practise now' : 'My moments'}</p>
        <h1>{v && m ? topicName(m) : next ? 'Nothing due today' : 'All quiet here'}</h1>
        <p>{v && m ? `${v.lecture.course} · ${when(v, m)}`
          : next ? `Next: ${next.m.topic.name}, ${dateLabel(next.v.lecture, next.m.nextDue!)}`
            : "Tap I'm lost in class when something doesn't click."}</p>
        {v && m && <MomentHints v={v} m={m} />}
      </div>
      {v && m && (
        <div className="practise-actions">
          <a className="btn" href={href}>{'date' in m ? 'Start practice' : 'Check now'}</a>
          <a className="link" href={details}>See this moment</a>
          {more > 0 && <span>{more} more due</span>}
        </div>
      )}
      <Art name="mascot-book" className="practise-art" width={640} height={640} />
    </section>
  )
}

export function KeptMoments() {
  const classes = useKept()
  const now = useNow(60_000)
  const [confirm, setConfirm] = useState('')
  const views = classes.map((k) => keptView(k, now))
  const due = views.flatMap((v) => v.moments.filter((m) => m.due).map((m) => ({ v, m })))
  const next = views.flatMap((v) => v.moments.filter((m) => m.nextDue !== null).map((m) => ({ v, m })))
    .sort((a, b) => dueDate(a.v, a.m) - dueDate(b.v, b.m))[0]
  return (
    <Shell wide right={<a className="link" href="#/join">Join a class</a>}>
      <div className="stack moment-list">
        <div className="moment-heading">
          <h1>My moments</h1>
          <Art name="mascot-book" className="moment-art" width={640} height={640} />
        </div>
        <PractiseNow v={due[0]?.v} m={due[0]?.m} more={due.length - 1} next={next}
          details={due[0] && momentHref(due[0].v, due[0].m.topic.name)} href={due[0] && momentHref(due[0].v, undefined, 'review')} />
        {!classes.length && <p className="muted">No moments on this device.</p>}
        {classes.map((k, i) => {
          const v = views[i]
          const key = classKey(k)
          return (
            <section key={key}>
              <h2>{v.lecture.course} · {dateLabel(v.lecture, 0)} {v.lecture.date.slice(0, 4)}</h2>
              {v.moments.map((m) => <MomentRow key={m.topic.name} v={v} m={m} href={momentHref(v, m.topic.name)} />)}
              {confirm !== key ? (
                <button type="button" className="link" onClick={() => setConfirm(key)}>Remove from this device</button>
              ) : (
                <div className="card stack">
                  <p>Remove this class and its practice history?</p>
                  <div className="row two">
                    <button type="button" className="btn small ghost" onClick={() => setConfirm('')}>Cancel</button>
                    <button type="button" className="btn small" onClick={() => {
                      removeKept(k)
                      setConfirm('')
                      if (classes.length === 1) go('/join')
                    }}>Remove</button>
                  </div>
                </div>
              )}
            </section>
          )
        })}
      </div>
    </Shell>
  )
}

export function KeptRoom({ kept, review }: { kept: Keepsake; review: boolean }) {
  const now = useNow(60_000)
  const server = remote.useConnectedStudent(kept.lecture.code, myId())
  // Don't replace feedback mid-retry if a sleeping server wakes up.
  const [startedLocally, setStartedLocally] = useState(false)
  const online = !(review && startedLocally) && server?.isJoined && server.me === kept.me && server.lecture.date === kept.lecture.date
  const v = online ? server : keptView(kept, now)
  function practiseHere(cmd: PracticeCommand) {
    setStartedLocally(true)
    return practise(kept, cmd, Date.now())
  }
  return review
    ? <ReviewFor v={v} local={online ? undefined : practiseHere} />
    : <MomentsFor v={v} local={!online} />
}

export function Moments() {
  const v = useStudentView(myCode())
  if (!v?.isJoined) return <Join />
  return <MomentsFor v={v} />
}

// Only WebKit has this property. It is true in an app opened from the home screen, which keeps its storage.
const clearsStorage = (navigator as { standalone?: boolean }).standalone === false

function MomentsFor({ v, local }: { v: StudentView; local?: boolean }) {
  const topic = selectedTopic()
  const selected = [...v.moments, ...v.earlierMoments].find((m) => topicName(m) === topic)
  const checks = v.moments.filter((m) => m.due)
  const waiting = [...checks, ...v.earlierMoments.filter((m) => !answeredEarlier(v, m))]
  const lead = waiting.at(0)
  const next = v.moments.filter((m) => m.nextDue !== null).sort((a, b) => a.nextDue! - b.nextDue!).map((m) => ({ v, m }))[0]

  return (
    <Shell v={v} tab={local ? undefined : 'moments'} wide={!selected}>
      {selected ? <MomentDetails key={topic} v={v} m={selected} local={local} /> : (
        <div className="stack moment-list">
          {local && <BackToMoments all />}
          <div className="moment-heading">
            <div>
              <h1>My moments</h1>
              <p className="muted">{v.lecture.course}</p>
            </div>
            <Art name="mascot-book" className="moment-art" width={640} height={640} />
          </div>
          {(live || local) && <small className="muted">
            {!isStored(v.code, v.lecture.date) ? 'Test class. It may be cleared after a day.'
              : clearsStorage ? 'Saved on this device. Safari can clear it after a week away, so open a moment and add it to your calendar.'
                : 'Saved on this device.'}
          </small>}
          <PractiseNow v={lead && v} m={lead} more={waiting.length - 1} next={next}
            details={lead && studentHref('moments', topicName(lead))}
            href={lead && studentHref('review', 'date' in lead ? lead.topic : undefined)} />
          {waiting.length > 0 && (
            <div className="due">
              <strong aria-live="polite">{waiting.length} {waiting.length === 1 ? 'moment' : 'moments'} to check</strong>
              <a className="btn" href={studentHref('review', lead && 'date' in lead ? lead.topic : undefined)}>Check now</a>
            </div>
          )}
          {v.moments.length > 0 && (
            <section>
              <h2>{v.lecture.title}</h2>
              {v.moments.map((m) => <MomentRow key={m.topic.name} v={v} m={m} next={checks[0] === m} lead={m === lead} />)}
            </section>
          )}
          {v.earlierMoments.length > 0 && (
            <section>
              <h2>Earlier classes</h2>
              {v.earlierMoments.map((m) => <MomentRow key={m.date} v={v} m={m} lead={m === lead} />)}
            </section>
          )}
          {!v.moments.length && !v.earlierMoments.length && (
            <p className="muted">Tap I'm lost in class when something doesn't click.</p>
          )}
          {v.recap && <Recap topics={v.recap} />}
        </div>
      )}
    </Shell>
  )
}

function MomentRow({ v, m, next, lead, href }: { v: StudentView; m: ListedMoment; next?: boolean; lead?: boolean; href?: string }) {
  const answered = 'date' in m && answeredEarlier(v, m)
  const due = 'date' in m ? !answered : m.due
  return (
    <a className={`moment${next ? ' next-check' : ''}${lead ? ' lead' : ''}`} href={href ?? studentHref('moments', topicName(m))}>
      <span className="moment-meta">
        {when(v, m)}
        {due && <span className="practice-due">Practice due</span>}
        {answered && <span><Check size={15} aria-hidden /> Answered</span>}
        {!due && 'checks' in m && m.checks > 0 && <span>{m.clear ? 'Clear' : 'Still fuzzy'}</span>}
      </span>
      <strong className="h3">{topicName(m)}</strong>
      <MomentHints v={v} m={m} />
      <ChevronRight className="moment-arrow" size={20} aria-hidden />
    </a>
  )
}

function MomentHints({ v, m }: { v: StudentView; m: ListedMoment }) {
  const count = m.explanations.length
  return (
    <span className="moment-hints">
      {count ? (
        <>
          <span><MessageCircle size={15} aria-hidden />{count} {count === 1 ? 'explanation' : 'explanations'}</span>
          {m.explanations.some((e) => e.checked) && <span><BadgeCheck size={16} aria-hidden />Verified by teacher</span>}
          {hasNew(v, m) && <span className="moment-new">New</span>}
        </>
      ) : !v.over && topicName(m) !== ASIDE.name ? 'Explanations after class'
        : topicName(m) === ASIDE.name ? 'Saved for you' : !('date' in m) && !m.topic.slide && !m.check ? noMaterials : 'No explanations yet'}
    </span>
  )
}

function BackToMoments({ all }: { all?: boolean }) {
  return <a className="moment-back" href={all ? '#/moments' : studentHref('moments')}><ArrowLeft size={18} aria-hidden />My moments</a>
}

function Checked({ own }: { own?: boolean }) {
  return <span className="student-checked"><BadgeCheck size={17} aria-hidden /> {own ? 'From your teacher' : 'Verified by your teacher'}</span>
}

/** Who wrote an explanation, and whether the teacher verified it. */
function WrittenBy({ teacher, checked }: { teacher?: boolean; checked?: boolean }) {
  if (teacher) return <Checked own />
  return (
    <span className="written-by muted">
      <span>By a classmate ·</span> {checked ? <Checked /> : <span>Not verified yet</span>}
    </span>
  )
}

function CalendarLink({ v, m }: { v: StudentView; m: StudentMomentView }) {
  const days = remainingDays(v.lecture, v.day, m.nextDue)
  if (!days.length) return null
  async function download() {
    const url = new URL(location.origin + location.pathname)
    if (live) url.search = liveSearch
    const kept = findKept(v.code, v.lecture.date)
    const packed = kept?.lecture.topics.some((t) => t.name === m.topic.name) && await pack(kept, m.topic.name)
    url.hash = momentHref(v, m.topic.name).split('#')[1] + (packed ? '&keep=' + packed : '')
    const text = practiceCalendar(v.lecture, m.topic.name, days, url.href, new Date())
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }))
    a.download = 'huh-practice.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return <button type="button" className="link" onClick={download}>Add to calendar</button>
}

function MomentDetails({ v, m, local }: { v: StudentView; m: ListedMoment; local?: boolean }) {
  const earlier = 'date' in m
  const name = topicName(m)
  const available = earlier || v.over
  const answered = earlier && answeredEarlier(v, m)
  // Retrieval first: when practice is due, the material waits for a try unless the student asks for it.
  const [peek, setPeek] = useState(false)
  const waiting = !peek && (earlier ? !answered : m.due && !m.attempts && hasMaterials(m))
  useOpened(earlier ? seenKey(v, m.date) : undefined)

  return (
    <article className="stack moment-detail">
      <BackToMoments all={local || (v.over && !!routeDate())} />
      <div>
        <h1>{name}</h1>
        <p className="muted">{when(v, m)}{m.reason && <> · You said: {REASON_LABEL[m.reason].toLowerCase()}</>}</p>
      </div>
      {earlier || m.due ? (
        <a className="btn block" href={studentHref('review', name)}>
          {answered ? 'See practice answer' : earlier ? 'Start practice' : 'Check now'}
        </a>
      ) : available && m.nextDue !== null && <p className="muted">Practice on {dateLabel(v.lecture, m.nextDue)}</p>}
      {!earlier && !v.demo && (live || local) && <CalendarLink v={v} m={m} />}
      {available && waiting && (
        <div>
          <p className="muted">Try it first. The key idea and explanations open after.</p>
          <button type="button" className="link" onClick={() => setPeek(true)}>Show them now</button>
        </div>
      )}
      {available && !waiting && (
        <>
          {earlier || m.topic.slide?.trim() ? (
            <section>
              <h2>From your teacher</h2>
              <blockquote className="quote">{earlier ? m.idea : m.topic.slide}</blockquote>
            </section>
          ) : !m.explanations.length && <KeyIdea moment={m} />}
          {!!m.explanations.length && (
            <section>
              <h2>{!earlier && m.explanations.some((e) => e.teacher) ? 'Explained for you' : 'From classmates'}</h2>
              {earlier ? m.explanations.map((e, i) => (
                <div className="expl" key={i}>
                  <p>{e.text}</p>
                  <WrittenBy checked={e.checked} />
                </div>
              )) : m.explanations.map((e) => <ExplanationRow key={e.id} v={v} e={e} local={local} />)}
            </section>
          )}
          {!earlier && !m.explanations.length && m.topic.slide && <p className="muted">No explanations yet.</p>}
        </>
      )}
      {!available && name !== ASIDE.name && <p className="muted">Classmates explain it after class.</p>}
      <NoteBox code={v.code} topic={name} />
    </article>
  )
}

const noMaterials = 'No key idea or explanation yet. Ask your teacher about this topic.'
const hasMaterials = (m: StudentMomentView) => !!m.topic.slide?.trim() || !!m.explanations.length || !!m.check

function KeyIdea({ moment }: { moment: StudentMomentView }) {
  if (moment.topic.name === ASIDE.name) return <p className="muted">This wasn’t in the plan, so classmates aren’t asked about it. Ask your teacher, and note the answer.</p>
  const idea = moment.topic.slide?.trim()
  if (idea) return <blockquote className="quote">{idea}</blockquote>
  if (moment.explanations.length) return <h3>Classmate explanation</h3>
  return <p className="muted">{noMaterials}</p>
}

function ExplanationRow({ v, e, local }: { v: StudentView; e: ExplanationView; local?: boolean }) {
  const { send, sending, error } = useCommand()
  useOpened(seenKey(v, e.id))
  return (
    <div className="expl">
      <p>{e.text}</p>
      <ExplanationMedia explanation={e} />
      <WrittenBy teacher={e.teacher} checked={e.checked} />
      {!local && <div className="expl-row">
        <span className="chip" aria-live="polite" aria-atomic="true">
          Helped {e.helped}
        </span>
        <button
          type="button"
          className={`btn small ${e.helpedByMe ? '' : 'ghost'}`}
          aria-pressed={e.helpedByMe}
          disabled={sending}
          onClick={() => send({ type: 'helped', code: v.code, anonId: v.me, id: e.id })}
        >
          {e.helpedByMe && <Check size={16} aria-hidden />} This helped
        </button>
      </div>}
      <ErrorLine error={error} />
    </div>
  )
}

function NoteBox({ code, topic }: { code: string; topic: string }) {
  const note = useNote(code, topic)
  const [draft, setDraft] = useState<string | null>(null)

  if (draft === null) {
    return note ? (
      <div className="note">
        <NotebookPen size={18} aria-hidden />
        <p>{note}</p>
        <button type="button" className="link" onClick={() => setDraft(note)}>
          Edit
        </button>
      </div>
    ) : (
      <button type="button" className="link" onClick={() => setDraft(note)}>
        Add a note
      </button>
    )
  }

  return (
    <form
      className="note-form"
      onSubmit={(e) => {
        e.preventDefault()
        setNote(code, topic, draft)
        setDraft(null)
      }}
    >
      <label className="field">
        <span>Your note. Only this device sees it.</span>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} autoFocus />
      </label>
      <div className="row">
        <button className="btn small" type="submit">
          Save note
        </button>
        <button type="button" className="link" onClick={() => setDraft(null)}>
          Cancel
        </button>
      </div>
    </form>
  )
}

// ---------- Makes sense now? ----------

export function Review() {
  const code = myCode()
  const v = useStudentView(code)
  if (!v?.isJoined) return <Join />
  return <ReviewFor v={v} />
}

type PracticeCommand = Extract<Command, { type: 'answer' | 'review' }>

function ReviewFor({ v, local }: { v: StudentView; local?: (cmd: PracticeCommand) => boolean }) {
  const { send, sending, error } = useCommand()
  const code = v.code
  const practice = async (cmd: PracticeCommand) => local ? local(cmd) : send(cmd)
  const topic = selectedTopic()
  const earlier = topic
    ? v.earlierMoments.find((m) => m.topic === topic)
    : !v.moments.length && v.earlierMoments.find((m) => !m.answered)
  if (earlier) return <EarlierReview key={practiceKey(v, earlier)} v={v} m={earlier} />

  const current = v.moments.find((m) => m.due && m.topic.name === topic) ?? v.moments.find((m) => m.due)
  const upcoming = v.moments
    .map((m) => m.nextDue)
    .filter((day): day is number => day !== null && day > v.day)
    .sort((a, b) => a - b)[0]
  const hasMoments = v.moments.length > 0
  const pending = v.earlierMoments.find((m) => !answeredEarlier(v, m))

  return (
    <Shell v={v} tab={local ? undefined : 'moments'} band={<Art name="mascot-sit" className={current ? 'band-art check-art' : 'band-art'} width={640} height={640} />}>
      <div className="stack">
        {local && <BackToMoments all />}
        {current ? (
          <>
            <h1>{current.check ? 'Quick check' : 'Quick recall'}</h1>
            <ReviewCard
              key={`${code}:${current.topic.name}:${v.day}:${current.checks}`}
              v={v}
              current={current}
              sending={sending}
              onChoice={(choice) => practice({ type: 'answer', code, anonId: v.me, topic: current.topic.name, choice })}
              onAnswer={(answer) => practice({ type: 'review', code, anonId: v.me, topic: current.topic.name, answer })}
            />
          </>
        ) : (
          <>
            <h1>{pending ? 'Earlier practice due' : hasMoments ? 'All caught up' : 'Nothing to check yet'}</h1>
            {pending && <a className="btn block" href={studentHref('moments', pending.topic)}>{pending.topic}</a>}
            <p className="muted">
              {!hasMoments
                ? "Tap I'm lost in class, and each moment comes back here."
                : upcoming !== undefined
                  ? `Next check on ${dateLabel(v.lecture, upcoming)}.`
                  : v.fuzzy
                    ? 'No more checks before the exam.'
                    : 'Every moment is clear. Good luck in the exam.'}
            </p>
          </>
        )}
        <ErrorLine error={error} />
        {hasMoments && v.day < 21 && (v.demo || (!live && !local)) && (
          <button
            type="button"
            className="btn ghost block"
            disabled={sending}
            onClick={() => send({ type: 'day', code, day: 21 })}
          >
            Demo: jump 3 weeks ahead
          </button>
        )}
        {hasMoments && (
          <p className="foot" aria-live="polite">
            Exam on {dateLabel(v.lecture, v.examDay)}. {v.fuzzy} still fuzzy.
          </p>
        )}
      </div>
    </Shell>
  )
}

function Options({ options, disabled, choose }: {
  options: readonly string[]
  disabled?: boolean
  choose: (choice: number) => void
}) {
  return options.map((option, i) => (
    <button key={i} type="button" className="btn ghost block check-option" disabled={disabled} onClick={() => choose(i)}>
      {option}
    </button>
  ))
}

function Feedback({ check, picked }: { check: NonNullable<StudentMomentView['check']>; picked: number }) {
  return (
    <ul className="check-feedback">
      {check.options.map((option, i) => (
        <li key={i}>
          <strong>{option}</strong>
          {i === check.answer && <span className="chip"><Check size={15} aria-hidden /> Correct</span>}
          {i === picked && i !== check.answer && <span className="muted"> Your pick</span>}
          {check.why?.[i] && <p className="muted">{check.why[i]}</p>}
        </li>
      ))}
    </ul>
  )
}

function EarlierReview({ v, m }: { v: StudentView; m: EarlierMomentView }) {
  // Only built-in examples have a local answer key. Live answers always go to the engine.
  const check = SCENARIOS[v.code].earlierMoments!.find((seed) => seed.date === m.date)!.check
  const key = practiceKey(v, m)
  const [attempts, setAttempts] = useState(() => m.answered ? [check.answer] : readProgress(v, m))
  const [retrying, setRetrying] = useState(false)
  const picked = retrying ? undefined : attempts.at(-1)
  const correct = picked === check.answer
  const { question, feedback } = useReviewFocus(picked !== undefined)
  const top = m.explanations.find((e) => e.checked)
  useOpened(picked !== undefined && m.explanations.length === 1 ? seenKey(v, m.date) : undefined)

  function choose(choice: number) {
    const answers = attempts.length ? [attempts[0], choice] : [choice]
    setAttempts(answers)
    saveProgress(key, answers)
    setRetrying(false)
  }

  return (
    <Shell v={v} tab="moments">
      <div className="stack earlier-review">
        <BackToMoments />
        <h1>Quick check</h1>
        <div className="card review">
          <h2 className="h3">{m.topic}</h2>
          <p className="check-question" ref={question} tabIndex={-1}>{m.check.question}</p>
          <div className="student-reveal">
            {picked === undefined ? (
              <>
                <Options options={m.check.options} choose={choose} />
                <p className="muted">{retrying ? 'Your first try still counts.' : 'Only your first try counts.'}</p>
              </>
            ) : (
              <>
                <strong ref={feedback} tabIndex={-1} className="check-result">
                  {correct ? 'That’s right.' : 'Not quite.'}
                  {attempts.length > 1 && <span className="muted"> First try: {m.check.options[attempts[0]]}</span>}
                </strong>
                <Feedback check={check} picked={picked} />
                {top && <><p className="expl-line">{top.text}</p><WrittenBy checked /></>}
                {correct
                  ? <a className="btn block" href={studentHref('moments')}>Done</a>
                  : <button className="btn block" type="button" onClick={() => setRetrying(true)}>Try again</button>}
              </>
            )}
          </div>
        </div>
      </div>
    </Shell>
  )
}

function Recall({ code, moment, revealed }: { code: string; moment: StudentMomentView; revealed: boolean }) {
  const [draft, edit] = useRecall(code, moment.topic.name, moment.nextDue)
  if (revealed) return draft.trim() && <p className="muted">You wrote: {draft}</p>
  return (
    <label className="field">
      Before you look: in one line, what was this about?
      <input value={draft} maxLength={160} autoComplete="off" onChange={(e) => edit(e.target.value)} />
      <span className="muted field-hint">Only on this device.</span>
    </label>
  )
}

function useReviewFocus(revealed: boolean) {
  const question = useRef<HTMLParagraphElement>(null)
  const feedback = useRef<HTMLElement>(null)
  const wasRevealed = useRef(revealed)

  // The tapped button disappears on both answer and retry. Keep the next step in reach.
  useLayoutEffect(() => {
    if (wasRevealed.current === revealed) return
    wasRevealed.current = revealed
    const target = revealed ? feedback.current : question.current
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }, [revealed])
  return { question, feedback }
}

function ReviewCard({
  v,
  current,
  sending,
  onChoice,
  onAnswer,
}: {
  v: StudentView
  current: StudentMomentView
  sending: boolean
  onChoice: (choice: number) => Promise<boolean>
  onAnswer: (answer: 'yes' | 'fuzzy') => Promise<boolean>
}) {
  const [showExplanation, setShowExplanation] = useState(false)
  // A later check-in starts with a fresh question, even if the view already has the key.
  const [attemptsBefore, setAttemptsBefore] = useState(current.attempts)
  const [picked, setPicked] = useState<number | null>(null)
  const note = useNote(v.code, current.topic.name)
  const top = current.explanations[0]
  const { check, lastCorrect } = current
  const revealed = check ? picked !== null && current.attempts > attemptsBefore : showExplanation
  const { question, feedback } = useReviewFocus(revealed)
  useOpened(revealed && top ? seenKey(v, top.id) : undefined)

  // The side-by-side guide only needs to know which controls are visible.
  useEffect(() => {
    if (window.parent !== window) window.dispatchEvent(new CustomEvent('huh:reveal', { detail: revealed }))
  }, [revealed])

  return (
    <div className="card review">
      <h2 className="h3">{current.topic.name}</h2>
      <p className="muted">{agoLabel(v.day)}</p>
      {check && current.fromClassmate && <p className="check-source"><BadgeCheck size={18} aria-hidden /> A classmate’s question, verified by your teacher</p>}
      {check ? (
        <p className="check-question" ref={question} tabIndex={-1}>{check.question}</p>
      ) : <Recall code={v.code} moment={current} revealed={revealed} />}
      <div className={`student-reveal ${revealed ? 'revealed' : ''}`} aria-live={check ? undefined : 'polite'}>
        {check && !revealed ? (
          <Options options={check.options} disabled={sending} choose={async (i) => {
            if (await onChoice(i)) setPicked(i)
          }} />
        ) : !revealed ? (
          <button type="button" className="btn block" onClick={() => setShowExplanation(true)}>
            {revealLabel(current.topic, !!top)}
          </button>
        ) : (
          <>
            {check && (
              <>
                <strong ref={feedback} tabIndex={-1} className="check-result">{lastCorrect ? 'That’s right.' : 'Not quite.'}</strong>
                <Feedback check={check} picked={picked!} />
              </>
            )}
            {!check && (
              <section ref={feedback} tabIndex={-1} className="check-result">
                <KeyIdea moment={current} />
              </section>
            )}
            {top ? (
              <>
                <p className="expl-line">{top.text}</p>
                <ExplanationMedia explanation={top} />
                <WrittenBy teacher={top.teacher} checked={top.checked} />
              </>
            ) : check && <p className="muted">No explanations yet.</p>}
            {note && (
              <p className="note">
                <NotebookPen size={18} aria-hidden /> {note}
              </p>
            )}
            {check && lastCorrect === false && (
              <button
                type="button"
                className="link"
                disabled={sending}
                onClick={() => {
                  setPicked(null)
                  setAttemptsBefore(current.attempts)
                }}
              >
                Try again
              </button>
            )}
            <h3>Makes sense now?</h3>
            <div className="row two">
              <button type="button" className="btn" disabled={sending} onClick={() => onAnswer('yes')}>
                Yes
              </button>
              <button type="button" className="btn ghost" disabled={sending} onClick={() => onAnswer('fuzzy')}>
                Still fuzzy
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
