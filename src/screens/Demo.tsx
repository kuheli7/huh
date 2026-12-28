import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Logo, RollingCount, ThemeToggle } from '../components/ui'
import { scenarioFor, type TeacherView } from '../lib/engine'
import { shownCount } from '../lib/lecture'
import { ease, reducedMotion } from '../lib/motion'
import { ALERT_DEMOS, QUIET_CODE, SCENARIOS } from '../lib/scenarios'
import { go, myCode, myId, routeCode, setMyCode, useEngine, useNow, useServerLog, useStudentView, useTeacherView, type LogEntry } from '../lib/store'
import { DemoClassSize, DemoControls } from './DemoBar'
import { DemoGuide, TeacherResponse, TeacherSummary } from './Teacher'
import './demo.css'

const base = import.meta.env.BASE_URL
const server = new URLSearchParams(window.location.search).get('server')
const serverQuery = server ? `&server=${encodeURIComponent(server)}` : ''
const narrow = window.matchMedia('(width < 900px)')

function subscribeWidth(listener: () => void) {
  narrow.addEventListener('change', listener)
  return () => narrow.removeEventListener('change', listener)
}

function CompactTeacher({ v }: { v: TeacherView }) {
  return (
    <section className="card compact-teacher" aria-label="Teacher">
      <div className="compact-heading">
        <h2>Teacher</h2>
        <span className="chip" aria-live="polite">
          {v.alert && <span className="live-dot" aria-hidden />}
          {v.over ? 'Class over' : v.alert ? 'Alert' : 'No alert'}
        </span>
      </div>
      <p className="big-count framed" aria-live="polite" aria-atomic="true">
        <span className={v.alert ? 'hot' : ''}><RollingCount label={v.lostLabel} /></span>
        {' '}of {shownCount(v.size).toLowerCase()} lost
      </p>
      <TeacherResponse v={v} />
      <a className="link" href={`#/teacher?code=${encodeURIComponent(v.code)}`}>Open the full teacher screen</a>
    </section>
  )
}

function TeacherScreen({ code, over }: { code: string; over: boolean }) {
  const screen = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const container = screen.current!
    const observer = new ResizeObserver(([entry]) => {
      container.style.setProperty('--scale', String(entry.contentRect.width / 1280))
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="demo-screen" ref={screen}>
      <iframe width={1280} height={800} src={`${base}?frame=teacher${serverQuery}#/teacher${over ? '/summary' : ''}?code=${code}`} title="Teacher's screen" />
    </div>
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
  const laptop = frames.querySelector('.demo-screen, .compact-teacher')?.getBoundingClientRect()
  if (!laptop) return
  const sideBySide = laptop.left > student.right
  const x = student.left - origin.left + (bell ? bell.x + bell.width / 2 : student.width / 2)
  const y = student.top - origin.top + (bell ? bell.y + bell.height / 2 : student.height * .55)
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
    <section className="card demo-log" aria-labelledby="server-log">
      <h2 id="server-log">Simulated server log</h2>
      <p className="muted">In this demo the engine runs in your browser with simulated network delay. <code>npm run server</code> runs the same engine on a real server.</p>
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
    </section>
  )
}

/** The student's phone and the teacher's screen side by side, sharing one simulated class. */
export default function Demo() {
  const frames = useRef<HTMLDivElement>(null)
  const code = routeCode() ?? myCode()
  const frameCode = encodeURIComponent(code)
  const student = useStudentView(code)
  const teacher = useTeacherView(code)
  const compact = useSyncExternalStore(subscribeWidth, () => narrow.matches)
  const [phonePath, setPhonePath] = useState('/class')
  const [revealed, setRevealed] = useState(false)

  // Opening My moments changes only the phone's route, not the shared room.
  function watchPhone(frame: HTMLIFrameElement) {
    const phone = frame.contentWindow
    if (!phone) return
    const update = () => {
      setPhonePath(phone.location.hash.slice(1).split('?')[0])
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
        <div className="demo-intro">
          <h1>Join on the phone, tap I'm lost, watch the teacher's screen.</h1>
        </div>
        <span className="chip">Demo data</span>
        <ThemeToggle />
      </header>
      <div className="demo-scenarios" role="group" aria-label="Demo classes">
        {ALERT_DEMOS.map((sc) => (
          <button
            key={sc.code}
            type="button"
            className="card"
            aria-pressed={code === sc.code}
            onClick={() => {
              setMyCode(sc.code)
              go(`/demo?code=${sc.code}`)
            }}
          >
            <strong>{sc.lecture.course}<span>: {sc.lecture.title}</span></strong>
            <DemoClassSize code={sc.code} />
            <span className="demo-tag">{sc.useCase}</span>
          </button>
        ))}
      </div>
      <div className="demo-actions">
        <DemoControls key={code} full />
        {code === QUIET_CODE ? <span className="demo-tag">{SCENARIOS[code].useCase}</span> : (
          <a className="link" href={`#/demo?code=${QUIET_CODE}`} onClick={() => setMyCode(QUIET_CODE)}>Try a quiet class</a>
        )}
      </div>
      <p className="demo-guide" role="status"><DemoGuide student={student} teacher={teacher} phonePath={phonePath} revealed={revealed} /></p>
      <div className="frames" ref={frames}>
        <figure className="frame phone">
          <iframe key={code} src={`${base}?frame=phone${serverQuery}#/class?code=${frameCode}`} title="Student's phone"
            onLoad={(event) => watchPhone(event.currentTarget)} />
          <figcaption>Student</figcaption>
        </figure>
        {compact ? (
          teacher?.over ? <TeacherSummary key={code} compact /> : teacher && <CompactTeacher key={code} v={teacher} />
        ) : (
          <figure className="frame laptop">
            <TeacherScreen key={code} code={frameCode} over={!!teacher?.over} />
            <figcaption>Teacher</figcaption>
          </figure>
        )}
        <span className="message-dot" aria-hidden />
        <span className="message-ring" aria-hidden />
      </div>
      <ServerLog code={code} frames={frames} v={teacher} />
    </div>
  )
}
