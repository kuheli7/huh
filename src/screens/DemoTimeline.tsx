import { ChevronsRight, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { StudentView, TeacherView } from '../lib/engine'
import { clockLabel, WINDOW } from '../lib/lecture'
import { reducedMotion } from '../lib/motion'
import { demoSteps } from './demoSteps'
import { useDemoCommand } from './useDemoCommand'

type Views = { student: StudentView | null; teacher: TeacherView }

const percent = (n: number, total: number) => `${100 * n / total}%`

function Playhead({ view }: { view: TeacherView }) {
  const ref = useRef<HTMLDivElement>(null)
  const { minute, lecture: { length }, msPerMinute, running, holding, inGrace } = view
  useLayoutEffect(() => {
    // Snap on a jump or pause. Interpolate only the one minute now playing.
    const line = ref.current!
    line.style.transition = 'none'
    line.style.width = percent(minute, length)
    if (!running || holding || inGrace || reducedMotion()) return
    line.getBoundingClientRect()
    line.style.transition = `width ${msPerMinute}ms linear`
    line.style.width = percent(minute + 1, length)
  }, [minute, length, msPerMinute, running, holding, inGrace])
  return <div ref={ref} aria-hidden className="demo-head" style={{ width: percent(minute, length) }} />
}

function merged(events: { at: number; label: string; upcoming?: boolean }[]) {
  const byMinute = new Map<number, { at: number; labels: string[]; upcoming: boolean }>()
  for (const e of events) {
    const entry = byMinute.get(e.at) ?? { at: e.at, labels: [], upcoming: true }
    entry.labels.push(e.label)
    entry.upcoming &&= !!e.upcoming
    byMinute.set(e.at, entry)
  }
  return [...byMinute.values()]
}

function LecturePlot({ student, teacher: v, onSeek }: Views & { onSeek?: (minute: number) => void }) {
  const { lecture, bars, minute, threshold, ackMinutes, holdAt } = v
  const { length, topics } = lecture
  const time = (m: number) => clockLabel(lecture, m)
  const position = (m: number) => percent(m, length)
  // Plot what the alert compares with: students lost in the 2-minute window, not raw taps per minute.
  const lost = v.lostBars ?? bars.map((b) => b.count)
  const value = (n: number | 'few') => (n === 'few' ? 1.5 : n)
  const ceiling = Math.max(threshold, ...lost.map(value)) * 1.22
  const alert = v.alertMinute ?? -1
  const summary = `Lecture timeline, ${time(minute)} of ${time(length)}` + (alert < 0 ? '' : `, alert at ${time(alert)}`)
  const events: { at: number; label: string; upcoming?: boolean }[] = []
  if (holdAt !== null && !v.holding) events.push({ at: holdAt, label: 'Waiting for your tap', upcoming: true })
  if (student?.lastTap) events.push({ at: student.lastTap.minute, label: 'You tapped' })
  if (alert >= 0) events.push({ at: alert, label: 'Alert' })
  for (const [i, at] of ackMinutes.entries()) {
    events.push({ at, label: 'Going over it again' })
    // A newer acknowledgement in the same minute replaces the unopened poll.
    if (at + 1 <= minute && at + 1 < length && ackMinutes[i + 1] !== at) events.push({ at: at + 1, label: 'Better now?' })
  }

  return (
    <section className="demo-lecture" aria-label={summary}>
      <div className="demo-plot">
        {topics.map((t) => <i key={t.start} className="demo-rule" style={{ left: position(t.start) }} />)}
        <div className="demo-bars" style={{ gridTemplateColumns: `repeat(${length}, 1fr)` }}>
          {lost.map((count, m) => (
            <span key={m} className={bars[m]?.hot ? 'hot' : undefined}
              title={`${time(m)}, ${count === 'few' ? 'a few' : count} lost in the last ${WINDOW} minutes`}
              style={{ height: percent(value(count), ceiling) }} />
          ))}
        </div>
        <div className="demo-level" style={{ bottom: percent(threshold, ceiling) }}
          title={`Alert at ${threshold} or more students in ${WINDOW} minutes`}>
          <span>Alert level · {threshold} in {WINDOW} min</span>
        </div>
        <Playhead view={v} />
        {merged(events).map(({ at, labels, upcoming }) => {
          // Events in the same minute share one marker, so they never pile up over the bars.
          const name = `${labels.join(', ')} at ${time(at)}`
          return (
            <span key={at} role="img" title={name} aria-label={name}
              className={`demo-event${upcoming ? ' upcoming' : ''}`}
              style={{ left: position(at), bottom: at === minute ? 20 : 0 }} />
          )
        })}
      </div>
      <div className="demo-topics">
        {topics.map((t) => t.start > minute && !v.over ? (
          // Topics ahead of the playhead jump there. The lecture is live, so going back is Restart.
          <button key={t.start} type="button" style={{ width: position(t.end - t.start) }} title={`Jump to ${t.name}`}
            disabled={!onSeek} onClick={() => onSeek?.(t.start)}>{t.name}</button>
        ) : (
          <span key={t.start} style={{ width: position(t.end - t.start) }} title={t.name}
            aria-current={!v.over && t.start === v.topic.start ? 'step' : undefined}>{t.name}</span>
        ))}
      </div>
      <div className="demo-times muted"><span>{time(0)}</span><span>{time(length)}</span></div>
    </section>
  )
}

const speeds = [5000, 2000, 1000, 500]

export default function DemoTimeline({ student, teacher: v, onRestart }: Views & { onRestart: () => void }) {
  const { pending, send, note } = useDemoCommand()
  const { next, tail } = demoSteps(v)
  const { code, lecture, minute, msPerMinute, over, inGrace } = v
  const speed = speeds.reduce((a, b) => Math.abs(a - msPerMinute) < Math.abs(b - msPerMinute) ? a : b)
  // While the demo waits for the tap, time is not moving: Play goes on without it.
  const playing = v.running && !inGrace && !v.holding
  const status = v.holding ? 'Waiting for your tap' : !v.running && !over ? 'Paused' : ''
  const playLabel = playing ? 'Pause' : v.holding ? 'Go on without tapping' : 'Play'

  // In the player, allow one beat for the reason picker instead of the
  // standalone app's full grace period. A teacher response also resumes time.
  useEffect(() => {
    if (!inGrace || pending) return
    const timer = setTimeout(() => send({ type: 'clock', code, action: 'play' }), msPerMinute)
    return () => clearTimeout(timer)
  }, [code, inGrace, msPerMinute, pending, send])

  return (
    <section className="demo-player" aria-label="Demo player">
      <div className="demo-toolbar">
        <div className="demo-transport">
          <button type="button" className="icon-btn demo-play" disabled={pending || over} title={playLabel}
            aria-label={playLabel} onClick={() => send({ type: 'clock', code, action: playing ? 'pause' : 'play' })}>
            {playing ? <Pause size={21} fill="currentColor" aria-hidden /> : <Play size={21} fill="currentColor" aria-hidden />}
          </button>
          <div className="demo-time">
            {over ? (tail[2].reached ? 'Exam' : tail[1].reached ? '3 weeks later' : 'Class over') : (
              <>{clockLabel(lecture, minute)} <span className="muted">/ {clockLabel(lecture, lecture.length)}</span></>
            )}
          </div>
          {inGrace ? (
            <button type="button" className="link demo-status" disabled={pending}
              onClick={() => send({ type: 'clock', code, action: 'play' })}>Continue live</button>
          ) : <span className="muted demo-status" role="status">{status}</span>}
        </div>
        <div className="demo-advance">
          {next && (
            <button type="button" className="demo-next" disabled={pending}
              onClick={() => send(next.command)}>
              <span>Next: {next.label}</span><ChevronsRight size={20} aria-hidden />
            </button>
          )}
          <select aria-label="Playback speed" value={speed} disabled={pending || over}
            onChange={(e) => send({ type: 'clock', code, action: 'speed', msPerMinute: Number(e.target.value) })}>
            {speeds.map((ms) => <option key={ms} value={ms}>1 min = {ms / 1000} s</option>)}
          </select>
        </div>
        <div className="demo-legend">
          <span><i className="demo-sample" aria-hidden />Lost in the last 2 min</span>
          <span><i className="demo-diamond" aria-hidden />Event</span>
        </div>
        <button className="icon-btn demo-restart" type="button" aria-label="Restart the demo" title="Restart the demo"
          disabled={pending} onClick={async () => {
            const result = await send({ type: 'restart', code })
            if (result) onRestart()
          }}>
          <RotateCcw size={19} aria-hidden />
        </button>
      </div>
      {note && <p role="alert" className="muted">{note}</p>}
      <div className="demo-track">
        <LecturePlot teacher={v} student={student}
          onSeek={pending ? undefined : (to) => send({ type: 'clock', code, action: 'seek', minute: to })} />
        <div className="demo-tail" role="group" aria-label="After the lecture">
          {tail.map(({ label, reached, command }) => (
            <button key={label} type="button" disabled={pending || reached || tail[2].reached}
              data-reached={reached} onClick={() => send(command)}>{label}</button>
          ))}
        </div>
      </div>
    </section>
  )
}
