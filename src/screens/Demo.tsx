import { Maximize2, Minimize2, Users } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Logo, ThemeToggle } from '../components/ui'
import { scenarioFor, type TeacherView } from '../lib/engine'
import { ease, reducedMotion } from '../lib/motion'
import { ALERT_DEMOS, QUIET_CODE, SCENARIOS, type Board, type Scenario } from '../lib/scenarios'
import { go, myCode, myId, setMyCode, useEngine, useNow, useServerLog, useStudentView, useTeacherView, type LogEntry } from '../lib/store'
import { useClassSize } from './useClassSize'
import DemoTimeline from './DemoTimeline'
import { DemoGuide } from './Teacher'
import { whatsHappening } from './whatsHappening'
import './demo.css'

const base = import.meta.env.BASE_URL
const server = new URLSearchParams(window.location.search).get('server')
const serverQuery = server ? `&server=${encodeURIComponent(server)}` : ''
const classes = [...ALERT_DEMOS, SCENARIOS[QUIET_CODE]]

function Screen({ title, src, phone, onLoad }: {
  title: string
  src: string
  phone?: boolean
  onLoad?: (frame: HTMLIFrameElement) => void
}) {
  const screen = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  // The teacher app is laid out at 1120x720: the same space then shows it larger and easier to read.
  const [width, height] = phone ? [390, 844] : [1120, 720]
  useLayoutEffect(() => {
    const container = screen.current!
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const scale = Math.min(contentRect.width / width, contentRect.height / height)
      container.style.setProperty('--scale', String(scale))
    })
    observer.observe(container)
    if (phone) return () => observer.disconnect()

    // The stacked teacher view grows with its contents so the page owns vertical scrolling.
    const frame = container.querySelector('iframe')!
    const content = new ResizeObserver(([entry]) => {
      container.style.setProperty('--content-h', `${Math.ceil(entry.contentRect.height)}px`)
    })
    function measureTeacher() {
      content.disconnect()
      const root = frame.contentDocument?.getElementById('root')
      if (root) content.observe(root)
    }
    frame.addEventListener('load', measureTeacher)
    measureTeacher()
    return () => {
      frame.removeEventListener('load', measureTeacher)
      observer.disconnect()
      content.disconnect()
    }
  }, [width, height, phone])

  return (
    <figure className={phone ? 'frame phone' : 'frame laptop'} data-expanded={expanded}>
      <figcaption>
        {title}
        <button type="button" className="icon-btn" aria-label={`${expanded ? 'Shrink' : 'Expand'} ${title}`}
          aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Minimize2 size={17} aria-hidden /> : <Maximize2 size={17} aria-hidden />}
        </button>
      </figcaption>
      <div className="demo-screen" ref={screen}>
        <iframe width={width} height={height} title={title} src={src} onLoad={(e) => onLoad?.(e.currentTarget)} />
      </div>
    </figure>
  )
}

function useSimulatedLog(code: string, view: TeacherView | null) {
  const t = useNow()
  const minute = view?.minute
  const [last, setLast] = useState({ code, minute, rows: [] as LogEntry[] })
  if (code === last.code && minute === last.minute) return last.rows
  // The first poll after resuming can predate the new clock start. Only a restart rewinds it.
  if (code === last.code && view?.running && last.minute != null && view.minute < last.minute) return last.rows

  const scenario = SCENARIOS[code]
  const rows = [...last.rows]
  if (scenario && code === last.code && last.minute != null && minute != null && minute > last.minute) {
    // A jump can cross several minutes. Seed taps are local, with no network delay.
    for (let m = last.minute + 1; m <= minute; m++) {
      const count = scenario.seedTaps.filter((tap) => tap.minute === m).length
      if (count) rows.push({ id: -m, t, line: `POST /tap ${code} x${count} from simulated students`, ok: true, ms: 0 })
    }
  }
  setLast({ code, minute, rows: rows.slice(-60) })
  return rows
}

const flightTime = 600

function flyTap(frames: HTMLDivElement) {
  const origin = frames.getBoundingClientRect()
  const phone = frames.querySelector('iframe')!
  const student = phone.getBoundingClientRect()
  const bell = phone.contentDocument?.querySelector('.bell-wrap .bell')?.getBoundingClientRect()
  const laptop = frames.querySelector('.laptop .demo-screen')?.getBoundingClientRect()
  if (!laptop) return
  const sideBySide = laptop.left > student.right
  const scale = student.width / phone.offsetWidth
  const x = student.left - origin.left + (bell ? (bell.x + bell.width / 2) * scale : student.width / 2)
  const y = student.top - origin.top + (bell ? (bell.y + bell.height / 2) * scale : student.height * .55)
  const dx = laptop.left - origin.left + (sideBySide ? -5 : laptop.width * .3) - x
  const dy = laptop.top - origin.top + (sideBySide ? laptop.height * .39 : -5) - y
  const point = (t: number) => {
    const arc = 4 * t * (1 - t)
    const left = x + dx * t + (sideBySide ? 0 : arc * 100)
    const top = y + dy * t - (sideBySide ? arc * 104 : 0)
    return `translate(${left}px, ${top}px) translate(-50%, -50%)`
  }

  const dot = frames.querySelector('.message-dot')!
  const ring = frames.querySelector('.message-ring')!
  const path = Array.from({ length: 31 }, (_, i) => ({
    transform: point(i / 30),
    opacity: Math.min(1, i / 3, (30 - i) / 2),
  }))
  dot.animate(path, { duration: flightTime, easing: 'cubic-bezier(.28,.04,.42,.96)' })
  ring.animate([
    { transform: point(1) + ' scale(.18)', opacity: .9 },
    { transform: point(1) + ' scale(.7)', opacity: .7, offset: .45 },
    { transform: point(1) + ' scale(1.2)', opacity: 0 },
  ], { duration: 440, delay: flightTime - 40, easing: 'ease-out' })
}

function ServerLog({ code, frames, v }: { code: string; frames: React.RefObject<HTMLDivElement | null>; v: TeacherView | null }) {
  const entries = useServerLog()
  const previous = useRef(entries)
  const list = useRef<HTMLOListElement>(null)
  const state = useEngine()
  const simulated = useSimulatedLog(code, v)
  const rows = [...entries, ...simulated].sort((a, b) => a.t - b.t).reverse().slice(0, 60)
  const payload = v && JSON.stringify(v)
  const ids = new Set([myId(), ...(scenarioFor(state, code)?.sim ?? []), ...Object.values(state.rooms).flatMap((room) => room.joined)])
  const exposed = [...ids].filter((id) => payload?.includes(id)).length

  useLayoutEffect(() => {
    const fresh = entries.filter((entry) => !previous.current.includes(entry))
    previous.current = entries
    if (reducedMotion()) return
    for (const { id, ok, line } of fresh) {
      const tap = ok && line.startsWith(`POST /tap ${code} `)
      if (tap && frames.current) flyTap(frames.current)
      list.current?.querySelector(`[data-entry="${id}"]`)?.animate([
        { transform: 'translateY(-12px)', opacity: 0 },
        { transform: 'translateY(0)', opacity: 1 },
      ], { duration: 300, delay: tap ? flightTime - 40 : 0, fill: 'backwards', easing: ease })
    }
  }, [entries, code, frames])

  return (
    <details className="demo-log">
      <summary>Under the hood</summary>
      <p>One engine runs here in your browser and on a Node WebSocket server. The teacher's screen gets counts, never student ids.</p>
      <h2>Simulated server log</h2>
      <ol ref={list} className="demo-entries" aria-label="Latest messages" aria-live="polite" tabIndex={0}>
        {!rows.length && <li className="muted">Waiting for a message</li>}
        {rows.map(({ id, t, line, ok, ms }) => (
          <li key={`${t}-${id}`} data-entry={id} className={ok ? undefined : 'refused'}>
            <time>{new Date(t).toTimeString().slice(0, 8)}</time>
            <span>{line}</span>
            <span>{ms} ms</span>
          </li>
        ))}
      </ol>
      {payload && (
        <p aria-live="polite" aria-atomic="true">
          Teacher payload: {new TextEncoder().encode(payload).length} bytes. Student ids in it: {exposed}.
        </p>
      )}
    </details>
  )
}

/** What the made-up teacher has on the board while the demo waits for a tap. It stands outside both screens: Huh never needs the slides. */
function OnTheBoard({ board }: { board: Board }) {
  return (
    <aside className="demo-board" aria-label="On the board">
      <h2>On the board</h2>
      <table>
        <thead><tr>{board.columns.map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
        <tbody>
          {board.rows.map((row, y) => (
            <tr key={y}>
              {row.map((cell, x) => <td key={x}>{board.marks.some(([r, c]) => r === y && c === x) ? <mark>{cell}</mark> : cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p>{board.question}</p>
    </aside>
  )
}

/** One demo class: its name and size. The purpose shows on hover or focus, and to screen readers. */
function ClassOption({ sc, pressed }: { sc: Scenario; pressed: boolean }) {
  const size = useClassSize(sc.code)
  const about = `demo-about-${sc.code}`
  return (
    <button type="button" aria-pressed={pressed} aria-describedby={about}
      onClick={() => {
        setMyCode(sc.code)
        go(`/demo?code=${sc.code}`)
      }}>
      <strong>{sc.lecture.course}: {sc.lecture.title}</strong>
      {size !== undefined && (
        <span className="demo-size"><Users size={14} aria-hidden />{size}</span>
      )}
      <span className="demo-tip" id={about} role="tooltip">
        {size !== undefined && `${size} students. `}{sc.purpose}.
      </span>
    </button>
  )
}

export default function Demo() {
  const code = myCode()
  return <DemoRoom key={code} code={code} />
}

function DemoRoom({ code }: { code: string }) {
  const frames = useRef<HTMLDivElement>(null)
  const frameCode = encodeURIComponent(code)
  const student = useStudentView(code)
  const teacher = useTeacherView(code)
  const lecture = teacher?.lecture ?? SCENARIOS[code]?.lecture
  const [session, restart] = useState(0)
  const [phonePath, setPhonePath] = useState('/class')
  const [phoneTopic, setPhoneTopic] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)
  const story = whatsHappening(student, teacher, phonePath, phoneTopic)
  // From the start of the topic the demo waits on, until the visitor taps there or moves on.
  const board = student?.isJoined && !student.over && student.holdAt !== null && student.minute <= student.holdAt
    && student.holdAt < student.topic.end && student.lastTap?.topic !== student.topic.name && SCENARIOS[code]?.board

  // Opening My moments changes only the phone's route, not the shared room.
  function watchPhone(frame: HTMLIFrameElement) {
    const phone = frame.contentWindow
    if (!phone) return
    const update = () => {
      const [path, query] = phone.location.hash.slice(1).split('?')
      setPhonePath(path)
      setPhoneTopic(new URLSearchParams(query).get('topic'))
      setRevealed(false)
    }
    update()
    phone.addEventListener('hashchange', update)
    phone.addEventListener('huh:reveal', (e) => setRevealed((e as CustomEvent<boolean>).detail))
  }

  return (
    <div className="demo">
      <header className="demo-top">
        <Logo />
        <h1><span className="live-dot" aria-hidden />Live demo</h1>
        {lecture && <strong>{lecture.course}: {lecture.title}</strong>}
        <span className="chip">Demo data</span>
        <ThemeToggle />
      </header>
      <div className="demo-scenarios" role="group" aria-labelledby="demo-picker">
        <span id="demo-picker">Pick a demo class</span>
        {classes.map((sc) => (
          <ClassOption key={sc.code} sc={sc} pressed={code === sc.code} />
        ))}
      </div>
      <div className="frames" ref={frames}>
        <Screen key={`phone-${session}`} phone title="You: the student" onLoad={watchPhone}
          src={`${base}?frame=phone${serverQuery}#/class?code=${frameCode}`} />
        {board && <OnTheBoard board={board} />}
        <Screen key={`teacher-${session}`} title="What your teacher sees"
          src={`${base}?frame=teacher${serverQuery}#/teacher${teacher?.over ? '/summary' : ''}?code=${frameCode}`} />
        <span className="message-dot" aria-hidden />
        <span className="message-ring" aria-hidden />
      </div>
      {teacher && <DemoTimeline student={student} teacher={teacher} onRestart={() => restart((s) => s + 1)} />}
      <section className="demo-story" aria-labelledby="demo-story-title">
        <h2 id="demo-story-title">What's happening</h2>
        <div>
          <h3 className="chip">Your move</h3>
          <p role="status"><DemoGuide student={student} teacher={teacher} phonePath={phonePath} phoneTopic={phoneTopic} revealed={revealed} /></p>
        </div>
        <div><h3>Student sees</h3><p>{story.student}</p></div>
        <div><h3>Teacher sees</h3><p>{story.teacher}</p></div>
      </section>
      <ServerLog code={code} frames={frames} v={teacher} />
    </div>
  )
}
