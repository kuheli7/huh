import {
  BellRing,
  BookOpen,
  Bookmark,
  Check,
  FileText,
  Gauge,
  ImagePlus,
  Lightbulb,
  Lock,
  MessageCircle,
  Mic,
  NotebookPen,
  Paperclip,
  Spline,
  Square,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Art, Bell, Logo, ThemeToggle } from '../components/ui'
import type { Command, ExplanationView, StudentMomentView, StudentView } from '../lib/engine'
import { MEDIA_COUNT, MEDIA_TYPES, REASONS, REASON_LABEL, WINDOW, agoLabel, clockLabel, dateLabel, type Media, type Reason } from '../lib/lecture'
import { deleteMedia, getMediaUrl, prepareFile, recordVoice, releaseMediaUrl, saveMedia, type Draft } from '../lib/media'
import { changeView } from '../lib/motion'
import { setNote, useNote, useRecall } from '../lib/notes'
import { DEFAULT_CODE } from '../lib/scenarios'
import {
  codeExists,
  dispatch,
  go,
  myCode,
  myId,
  newId,
  routeCode,
  setMyCode,
  useStudentView,
} from '../lib/store'
import './student.css'

type Tab = 'class' | 'explain' | 'moments'

const REASON_ICON: Record<Reason, LucideIcon> = {
  fast: Gauge,
  example: Lightbulb,
  word: BookOpen,
  track: Spline,
}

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
function studentHref(path: string) {
  const code = routeCode()
  return code ? `#/${path}?code=${encodeURIComponent(code)}` : `#/${path}`
}

function Shell({
  v,
  tab,
  band,
  right,
  children,
}: {
  v?: StudentView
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
        <a key={id} href={studentHref(id)} className="tab" aria-current={tab === id ? 'page' : undefined}>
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

  const changeCode = (value: string) => {
    setCode(value)
    setError('')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (sending || code.length !== 4) return
    if (!codeExists(code)) {
      setError(`No class has the code ${code}. The demo class is ${DEFAULT_CODE}.`)
      return
    }
    if (await send({ type: 'join', code, anonId: myId() })) {
      setMyCode(code)
      go(window.parent === window ? '/class' : `/class?code=${code}`)
    }
  }

  return (
    <Shell band={<Art name="mascot-peek" className="peek" width={640} height={400} />}>
      <form className="stack" onSubmit={submit} noValidate>
        <h1>Join a class</h1>
        <p className="muted">Enter the code from your teacher.</p>
        <CodeBoxes value={code} onChange={changeCode} disabled={sending} />
        <ErrorLine error={error} />
        <button className="btn block" type="submit" disabled={sending || code.length < 4}>
          Join class
        </button>
        <button type="button" className="link center" disabled={sending} onClick={() => changeCode(DEFAULT_CODE)}>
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
  const code = myCode()
  const v = useStudentView(code)
  const [savedId, setSavedId] = useState<string | null>(null)
  const [tapping, setTapping] = useState(false)
  const { send, sending, error } = useCommand()

  if (!v?.isJoined) return <Join />
  if (v.over) return <ClassOver v={v} error={error} />
  if (v.lastTap?.id === savedId) {
    return <Saved key={savedId} v={v} tap={v.lastTap} onClose={() => changeView(() => setSavedId(null), true)} />
  }

  const tap = async () => {
    const id = newId('t')
    // The updated view can arrive before the response. Keep the original bell
    // in the snapshot until Saved takes over, even if cooldown has begun.
    setTapping(true)
    if (await send({ type: 'tap', code, anonId: v.me, id })) {
      changeView(() => {
        setSavedId(id)
        setTapping(false)
      })
    } else setTapping(false)
  }

  return (
    <Shell v={v} tab="class" right={<LiveTag running={v.running} over={v.over} />}>
      <div className="in-class">
        <p className="muted">
          {v.lecture.course}, {v.lecture.room}
        </p>
        <h1 className="topic" aria-live="polite">
          {v.topic.name}
        </h1>
        <Recovery v={v} />
        <div className="bell-wrap">
          <Art name="mascot-peek" className="bell-peek" width={640} height={400} />
          <Bell onClick={tap} disabled={sending || tapping || v.coolingDown} aria-busy={tapping} />
        </div>
        <p className="lock-line">
          <Lock size={16} aria-hidden /> Your name is never sent.
        </p>
        {!tapping && v.coolingDown && v.lastTap && (
          <p role="status">Counted. Tap again after {clockLabel(v.lecture, v.lastTap.minute + WINDOW)}</p>
        )}
        {v.holding && <p className="demo-tag">Demo paused here until you tap.</p>}
        <ErrorLine error={error} />
      </div>
    </Shell>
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
  const { send, sending, error } = useCommand()
  const target = { code: v.code, anonId: v.me, id: tap.id }

  const undo = async () => {
    if (await send({ type: 'undo', ...target })) onClose()
  }
  const choose = async (reason: Reason) => {
    setPicked(reason)
    if (!(await send({ type: 'reason', ...target, reason }))) setPicked(tap.reason)
  }

  return (
    <Shell
      v={v}
      right={
        <button type="button" className="link" disabled={sending} onClick={undo}>
          Undo
        </button>
      }
      band={
        <div className="saved-band">
          <Art name="badge-saved" className="badge" width={640} height={640} />
          <div>
            <h1>Saved at {clockLabel(v.lecture, tap.minute)}</h1>
            <p className="muted">{tap.topic}</p>
          </div>
        </div>
      }
    >
      <div className="stack">
        <Recovery v={v} />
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
        </div>
        <ErrorLine error={error} />
        {picked ? (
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
      right={<LiveTag running={v.running} over={v.over} />}
      band={<Art name="mascot-book" className="band-art" width={640} height={640} />}
    >
      <div className="stack">
        <h1>Class is over</h1>
        <Recovery v={v} />
        <p className="muted">{mine ? 'Look back at what lost you, or help a classmate.' : 'Help a classmate with a part you followed.'}</p>
        <ErrorLine error={error} />
        {v.recap && <Recap topics={v.recap} />}
        {/* A student who got lost comes for their own moment first. */}
        <a className={mine ? 'btn block' : 'btn ghost block'} href={studentHref('moments')}>
          My lost moments
        </a>
        <a className={mine ? 'btn ghost block' : 'btn block'} href={studentHref('explain')}>
          Explain a moment
        </a>
      </div>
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
          {!!e.media?.length && <span className="media-hint muted">
            {e.checked ? 'Checked by your teacher' : 'Only you and your teacher can see these attachments.'}
          </span>}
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
      <Shell v={v} tab="explain" band={<Art name="mascot-sit" className="band-art" width={640} height={640} />}>
        <div className="stack">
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
              <a className="btn ghost block" href={studentHref('moments')}>
                My lost moments
              </a>
              <SentExplanations v={v} />
            </>
          )}
        </div>
      </Shell>
    )
  }

  return (
    <Shell v={v} tab="explain">
      <div className="stack">
        <ExplainForm key={prompt.topic.name} v={v} prompt={prompt} sentTopic={sentTopic} setSentTopic={setSentTopic} />
        <SentExplanations v={v} />
      </div>
    </Shell>
  )
}

type Pending = Draft & { key: string }

function ExplainForm({ v, prompt, sentTopic, setSentTopic }: {
  v: StudentView
  prompt: NonNullable<StudentView['prompt']>
  sentTopic: string | null
  setSentTopic: (topic: string | null) => void
}) {
  const [text, setText] = useState('')
  const [drafts, setDrafts] = useState<Pending[]>([])
  const [busy, setBusy] = useState<'' | 'preparing' | 'microphone' | 'recording' | 'sending'>('')
  const [mediaError, setMediaError] = useState('')
  const [elapsed, setElapsed] = useState(0)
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
    setBusy('sending')
    setMediaError('')
    const media: Media[] = []
    let sent = false
    try {
      for (const { blob, info } of drafts) media.push({ ...info, id: await saveMedia(blob) })
      sent = await send({
        type: 'explain', code: v.code, anonId: v.me, id: newId('x'),
        topic: prompt.topic.name, text, media: media.length ? media : undefined,
      })
      if (sent) {
        setDrafts([])
        setText('')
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
    <form className="stack" onSubmit={submit}>
      {sentTopic && sentTopic !== prompt.topic.name && (
        <p className="toast" role="status">
          Sent. Here is one more.
        </p>
      )}
      <div aria-live="polite">
        <h1>{prompt.peakLabel} got lost here</h1>
        <p className="muted">
          {prompt.topic.name}, {clockLabel(v.lecture, prompt.at)}
        </p>
      </div>
      {prompt.topic.slide && <blockquote className="quote">{prompt.topic.slide}</blockquote>}
      <div className="field">
        <label htmlFor="explanation">Explain it in a line, your way</label>
        <textarea
          id="explanation"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setError('')
            setSentTopic(null)
          }}
          maxLength={160}
          rows={3}
          required
          readOnly={busy === 'sending'}
          aria-invalid={!!error}
          aria-describedby="explanation-count"
        />
        <span className="muted student-counter" id="explanation-count" aria-live="polite" aria-atomic="true">
          At least {minimum} characters · {text.length}/160
        </span>
        <ErrorLine error={error} />
      </div>
      <div className="media-picker" role="group" aria-label="Attachments">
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
        <div className="media-actions">
          <button type="button" disabled={locked || full} onClick={() => photo.current?.click()}>
            <ImagePlus size={18} aria-hidden /> Add a photo
          </button>
          <button type="button" disabled={locked || full} onClick={() => file.current?.click()}>
            <Paperclip size={18} aria-hidden /> Add a PDF or file
          </button>
          {busy === 'recording' ? (
            <button type="button" className="media-stop" onClick={() => stop.current?.()}>
              <Square size={16} fill="currentColor" aria-hidden /> Stop <span role="timer">{duration(elapsed)} / 1:00</span>
            </button>
          ) : (
            <button type="button" disabled={locked || full} onClick={() => void add()} aria-describedby="voice-privacy">
              <Mic size={18} aria-hidden /> Record a voice note
            </button>
          )}
        </div>
        <ErrorLine error={mediaError} />
        <p className="media-hint muted" id="voice-privacy">Up to 3. Classmates see them after your teacher checks. A voice or a name in a photo can identify you.</p>
        <p className="media-hint muted" role="status">
          {busy ? { preparing: 'Preparing file…', microphone: 'Starting microphone…', recording: 'Recording', sending: 'Sending…' }[busy]
            : full ? '3 attachments added' : ''}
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
      </div>
      <button className="btn block" type="submit" disabled={!ready}>
        Send
      </button>
    </form>
  )
}

// ---------- My lost moments ----------

export function Moments() {
  const code = myCode()
  const v = useStudentView(code)
  if (!v?.isJoined) return <Join />
  const checks = v.moments.filter((m) => m.due)
  const due = checks.length

  return (
    <Shell v={v} tab="moments">
      <div className="stack">
        <h1>My lost moments</h1>
        {v.recap && <Recap topics={v.recap} />}
        {due > 0 && (
          <div className="due">
            <p aria-live="polite">
              <strong>{due} {due === 1 ? 'moment' : 'moments'} to check</strong>
            </p>
            <a className="btn" href={studentHref('review')}>
              Check now
            </a>
          </div>
        )}
        {v.moments.length === 0 ? (
          <div className="empty">
            <Art name="mascot-sit" className="empty-art" width={640} height={640} />
            <p>
              <strong>No lost moments yet.</strong>
            </p>
            <p className="muted">Tap I'm lost in class when something doesn't click.</p>
          </div>
        ) : (
          v.moments.map((m) => <MomentCard key={`${code}:${m.topic.name}`} v={v} m={m} next={checks[0] === m} />)
        )}
      </div>
    </Shell>
  )
}

function MomentCard({ v, m, next }: { v: StudentView; m: StudentMomentView; next: boolean }) {
  return (
    <article className={`card moment ${next ? 'next-check' : ''}`}>
      <h2 className="h3">{m.topic.name}</h2>
      <div className="student-meta">
        <p className="muted">
          {agoLabel(v.day)}, {clockLabel(v.lecture, m.minute)}
        </p>
        {(m.clear || m.checks > 0) && <span className="chip">{m.clear ? 'Clear' : 'Still fuzzy'}</span>}
      </div>
      {m.reason && <p>You said: {REASON_LABEL[m.reason].toLowerCase()}</p>}
      {m.due ? (
        <details className="moment-details">
          <summary>Notes and explanations</summary>
          <MomentDetails v={v} m={m} />
        </details>
      ) : <MomentDetails v={v} m={m} />}
    </article>
  )
}

function KeyIdea({ moment }: { moment: StudentMomentView }) {
  const idea = moment.topic.slide?.trim()
  if (idea) return <blockquote className="quote">{idea}</blockquote>
  if (moment.explanations.length) return <h3>Classmate explanation</h3>
  return <p className="muted">No key idea or explanation yet. Ask your teacher about this topic.</p>
}

function MomentDetails({ v, m }: { v: StudentView; m: StudentMomentView }) {
  const [more, setMore] = useState(false)
  const list = m.explanations
  return (
    <>
      {v.over && !m.check && <KeyIdea moment={m} />}
      {!v.over ? (
        <p className="muted">Classmates explain it after class.</p>
      ) : list.length === 0 ? (
        m.check && <p className="muted">No explanations yet.</p>
      ) : (
        <>
          {(more ? list : list.slice(0, 1)).map((e) => (
            <ExplanationRow key={e.id} v={v} e={e} />
          ))}
          {list.length > 1 && (
            <button type="button" className="link" aria-expanded={more} onClick={() => setMore(!more)}>
              {more ? 'Show fewer' : `${list.length - 1} more ${list.length === 2 ? 'explanation' : 'explanations'}`}
            </button>
          )}
        </>
      )}
      <NoteBox code={v.code} topic={m.topic.name} />
    </>
  )
}

function ExplanationRow({ v, e }: { v: StudentView; e: ExplanationView }) {
  const { send, sending, error } = useCommand()
  return (
    <div className="expl">
      <p>{e.text}</p>
      <ExplanationMedia explanation={e} />
      {e.checked && (
        <span className="chip student-checked">
          <Check size={16} aria-hidden /> Checked by your teacher
        </span>
      )}
      <div className="expl-row">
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
      </div>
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
  const { send, sending, error } = useCommand()
  if (!v?.isJoined) return <Join />

  const current = v.moments.find((m) => m.due)
  const upcoming = v.moments
    .map((m) => m.nextDue)
    .filter((day): day is number => day !== null && day > v.day)
    .sort((a, b) => a - b)[0]
  const hasMoments = v.moments.length > 0

  return (
    <Shell v={v} tab="moments" band={<Art name="mascot-sit" className={current ? 'band-art check-art' : 'band-art'} width={640} height={640} />}>
      <div className="stack">
        {current ? (
          <>
            <h1>{current.check ? 'Quick check' : 'Quick recall'}</h1>
            <ReviewCard
              key={`${code}:${current.topic.name}:${v.day}:${current.checks}`}
              v={v}
              current={current}
              sending={sending}
              onChoice={(choice) => send({ type: 'answer', code, anonId: v.me, topic: current.topic.name, choice })}
              onAnswer={(answer) => send({ type: 'review', code, anonId: v.me, topic: current.topic.name, answer })}
            />
          </>
        ) : (
          <>
            <h1>{hasMoments ? 'All caught up' : 'Nothing to check yet'}</h1>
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
        {hasMoments && v.day < 21 && (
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
  const question = useRef<HTMLParagraphElement>(null)
  const feedback = useRef<HTMLElement>(null)
  const wasRevealed = useRef(revealed)

  // The side-by-side guide only needs to know which controls are visible.
  useEffect(() => {
    if (window.parent !== window) window.dispatchEvent(new CustomEvent('huh:reveal', { detail: revealed }))
  }, [revealed])

  // The tapped button disappears on both answer and retry. Keep the next step in reach.
  useLayoutEffect(() => {
    if (wasRevealed.current === revealed) return
    wasRevealed.current = revealed
    const target = revealed ? feedback.current : question.current
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }, [revealed])

  return (
    <div className="card review">
      <h2 className="h3">{current.topic.name}</h2>
      <p className="muted">{agoLabel(v.day)}</p>
      {check ? (
        <p className="check-question" ref={question} tabIndex={-1}>{check.question}</p>
      ) : <Recall code={v.code} moment={current} revealed={revealed} />}
      <div className={`student-reveal ${revealed ? 'revealed' : ''}`} aria-live={check ? undefined : 'polite'}>
        {check && !revealed ? (
          check.options.map((option, i) => (
            <button
              key={i}
              type="button"
              className="btn ghost block check-option"
              disabled={sending}
              onClick={async () => {
                if (await onChoice(i)) setPicked(i)
              }}
            >
              {option}
            </button>
          ))
        ) : !revealed ? (
          <button type="button" className="btn block" onClick={() => setShowExplanation(true)}>
            Show the key idea
          </button>
        ) : (
          <>
            {check && (
              <>
                <strong ref={feedback} tabIndex={-1} className="check-result">{lastCorrect ? 'That’s right.' : 'Not quite.'}</strong>
                <ul className="check-feedback">
                  {check.options.map((option, i) => (
                    <li key={i}>
                      <strong>{option}</strong>
                      {i === check.answer && <span className="chip"><Check size={15} aria-hidden /> Correct</span>}
                      {i === picked && !lastCorrect && <span className="muted"> Your pick</span>}
                      {check.why?.[i] && <p className="muted">{check.why[i]}</p>}
                    </li>
                  ))}
                </ul>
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
                {top.checked && <span className="chip student-checked"><Check size={16} aria-hidden /> Checked by your teacher</span>}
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
