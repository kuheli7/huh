import { useLayoutEffect, useRef, useState } from 'react'
import { Logo, ThemeToggle } from '../components/ui'
import type { TeacherView } from '../lib/engine'
import { SCENARIOS } from '../lib/scenarios'
import { go, myCode, myId, routeCode, setMyCode, useNow, useServerLog, useTeacherView, type LogEntry } from '../lib/store'
import { DemoControls } from './DemoBar'
import './demo.css'

const base = import.meta.env.BASE_URL

function TeacherScreen({ code }: { code: string }) {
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
      <iframe width={1280} height={800} src={`${base}?frame=teacher#/teacher?code=${code}`} title="Teacher's screen" />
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

function ServerLog({ code }: { code: string }) {
  const entries = useServerLog()
  const v = useTeacherView(code)
  const simulated = useSimulatedLog(code, v)
  const rows = [...entries, ...simulated].sort((a, b) => a.t - b.t).reverse().slice(0, 60)
  const payload = v && JSON.stringify(v)

  return (
    <section className="card demo-log" aria-labelledby="server-log">
      <h2 id="server-log">Server log</h2>
      <p className="muted">Every action is a message to the server. The teacher's screen only receives counts.</p>
      <ol className="demo-entries" aria-label="Latest messages" aria-live="polite" tabIndex={0}>
        {!rows.length && <li className="muted">Waiting for a message</li>}
        {rows.map(({ id, t, line, ok, ms }) => (
          <li key={`${t}-${id}`} className={ok ? undefined : 'refused'}>
            <time>{new Date(t).toTimeString().slice(0, 8)}</time>
            <span>{line}</span>
            <span>{ms} ms</span>
          </li>
        ))}
      </ol>
      {payload && (
        <p aria-live="polite" aria-atomic="true">
          Teacher payload: {payload.length} bytes. Student ids in it: {Number(payload.includes(myId()))}.
        </p>
      )}
    </section>
  )
}

/** The student's phone and the teacher's screen side by side, sharing one simulated class. */
export default function Demo() {
  const code = routeCode() ?? myCode()
  const frameCode = encodeURIComponent(code)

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
        {Object.values(SCENARIOS).map((sc) => (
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
            <strong>{sc.lecture.course}: {sc.lecture.title}</strong>
            <span className="chip">{sc.sim.length + 1} students</span>
            <span className="demo-tag">{sc.useCase}</span>
          </button>
        ))}
      </div>
      <DemoControls key={code} full />
      <div className="frames">
        <figure className="frame phone">
          <iframe key={code} src={`${base}?frame=phone#/join?code=${frameCode}`} title="Student's phone" />
          <figcaption>Student</figcaption>
        </figure>
        <figure className="frame laptop">
          <TeacherScreen key={code} code={frameCode} />
          <figcaption>Teacher</figcaption>
        </figure>
      </div>
      <ServerLog code={code} />
    </div>
  )
}
