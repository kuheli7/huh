import { ChevronsRight, Pause, Play, RotateCcw, SkipBack, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { StudentView, TeacherView } from '../lib/engine'
import { clockLabel, topicAt, WINDOW } from '../lib/lecture'
import { reducedMotion } from '../lib/motion'
import { backTarget, demoSteps, SPEEDS } from './demoSteps'
import { useDemoCommand } from './useDemoCommand'
import './timeline.css'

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

const ZOOMS = [1, 2, 3, 4]

/** A thin seek bar on the control bar, so a jump never needs a scroll down to the full timeline.
 * Pointer only: the full timeline below is the keyboard slider. */
function Scrubber({ v, onSeek }: { v: TeacherView; onSeek?: (minute: number) => void }) {
  const { lecture, minute } = v
  const { length, topics } = lecture
  const bar = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const [ghost, setGhost] = useState<number | null>(null)
  const last = Math.max(0, length - 1)
  const at = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect()
    return Math.max(0, Math.min(last, Math.round(((clientX - r.left) / r.width) * length)))
  }
  return (
    <div ref={bar} className="demo-scrub" aria-hidden data-live={!!onSeek}
      onPointerDown={(e) => {
        if (!onSeek || e.button !== 0) return
        dragging.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        setGhost(at(e.clientX))
      }}
      onPointerMove={(e) => setGhost(at(e.clientX))}
      onPointerUp={(e) => {
        if (!dragging.current) return
        dragging.current = false
        const to = at(e.clientX)
        if (to !== minute || v.over) onSeek?.(to)
      }}
      onPointerLeave={() => { if (!dragging.current) setGhost(null) }}>
      <div className="demo-scrub-track">
        <div className="demo-scrub-fill" style={{ width: v.over ? '100%' : percent(minute, length) }} />
        {topics.slice(1).map((t) => <i key={t.start} style={{ left: percent(t.start, length) }} />)}
        {v.alertMinute !== null && v.alertMinute !== undefined && <b style={{ left: percent(v.alertMinute, length) }} />}
      </div>
      {ghost !== null && (
        <span className="demo-scrub-tip" style={{ left: percent(ghost, length) }}>
          {clockLabel(lecture, ghost)} · {topicAt(lecture, ghost).name}
        </span>
      )}
    </div>
  )
}

type Float = { left: number; width: number; height: number }

/** While the player is still below the window, its controls float at the bottom edge.
 * Once the player scrolls into view they sit back in place, so the panel reads as one piece. */
function useFloatingBar() {
  const slot = useRef<HTMLDivElement>(null)
  const [float, setFloat] = useState<Float | null>(null)
  useEffect(() => {
    const el = slot.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const wide = window.matchMedia('(width >= 900px) and (height >= 580px)')
    let below = false
    const update = () => {
      if (!wide.matches || !below) return setFloat(null)
      const r = el.getBoundingClientRect()
      setFloat({ left: r.left, width: r.width, height: r.height })
    }
    const io = new IntersectionObserver(([e]) => {
      below = !e.isIntersecting && e.boundingClientRect.top > 0
      update()
    })
    io.observe(el)
    window.addEventListener('resize', update)
    wide.addEventListener('change', update)
    return () => {
      io.disconnect()
      window.removeEventListener('resize', update)
      wide.removeEventListener('change', update)
    }
  }, [])
  return { slot, float }
}

function Zoom({ zoom, setZoom }: { zoom: number; setZoom: (z: number) => void }) {
  const i = ZOOMS.indexOf(zoom)
  return (
    <div className="demo-zoom" role="group" aria-label="Zoom the timeline">
      <button type="button" className="icon-btn" aria-label="Zoom out" title="Zoom out" disabled={i === 0}
        onClick={() => setZoom(ZOOMS[Math.max(0, i - 1)])}><ZoomOut size={17} aria-hidden /></button>
      <button type="button" className="icon-btn" aria-label="Zoom in" title="Zoom in" disabled={i === ZOOMS.length - 1}
        onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, i + 1)])}><ZoomIn size={17} aria-hidden /></button>
    </div>
  )
}

function LecturePlot({ student, teacher: v, onSeek, zoom }: Views & { onSeek?: (minute: number) => void; zoom: number }) {
  const { lecture, bars, minute, threshold, ackMinutes, holdAt } = v
  const { length, topics } = lecture
  const [ghost, setGhost] = useState<number | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const plot = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const last = Math.max(0, length - 1)
  const at = (clientX: number) => {
    const r = plot.current!.getBoundingClientRect()
    return Math.max(0, Math.min(last, Math.round(((clientX - r.left) / r.width) * length)))
  }
  const go = (m: number) => {
    const to = Math.max(0, Math.min(last, m))
    if (to !== minute || v.over) onSeek?.(to)
  }
  // Keep the playhead in view while zoomed in.
  useEffect(() => {
    const box = scroller.current
    if (!box || zoom === 1) return
    const x = (minute / length) * box.scrollWidth
    if (x < box.scrollLeft + 24 || x > box.scrollLeft + box.clientWidth - 24) {
      box.scrollTo({ left: x - box.clientWidth / 2, behavior: reducedMotion() ? 'instant' : 'smooth' })
    }
  }, [minute, length, zoom])
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, PageDown: -5, PageUp: 5 }[e.key]
    if (step !== undefined) go(minute + step)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(last)
    else return
    e.preventDefault()
  }
  const down = (e: PointerEvent) => {
    if (!onSeek || e.button !== 0) return
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    setGhost(at(e.clientX))
  }
  const move = (e: PointerEvent) => setGhost(at(e.clientX))
  const up = (e: PointerEvent) => {
    if (!dragging.current) return
    dragging.current = false
    go(at(e.clientX))
  }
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
      <div className="demo-scroll" ref={scroller} data-zoomed={zoom > 1}>
      <div className="demo-canvas" style={{ width: `${zoom * 100}%` }}>
      <div className="demo-plot" ref={plot}
        role="slider" tabIndex={onSeek ? 0 : -1} aria-label="Lecture time. Click or use the arrow keys to jump."
        aria-valuemin={0} aria-valuemax={last} aria-valuenow={Math.min(minute, last)} aria-valuetext={v.over ? 'Class over' : time(minute)}
        aria-disabled={!onSeek} onKeyDown={onKey}
        onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onPointerLeave={() => { if (!dragging.current) setGhost(null) }}>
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
        {ghost !== null && (
          <div className="demo-ghost" aria-hidden style={{ left: position(ghost) }}><span>{time(ghost)}</span></div>
        )}
      </div>
      <div className="demo-topics">
        {topics.map((t) => !v.over && t.start === v.topic.start ? (
          <span key={t.start} style={{ width: position(t.end - t.start) }} title={t.name} aria-current="step">{t.name}</span>
        ) : (
          // Any other topic, before or after, jumps to its start.
          <button key={t.start} type="button" style={{ width: position(t.end - t.start) }} title={`Jump to ${t.name}`}
            disabled={!onSeek} onClick={() => onSeek?.(t.start)}>{t.name}</button>
        ))}
      </div>
      <div className="demo-times muted">
        {Array.from({ length: Math.floor(length / (zoom > 1 ? 5 : 10)) + 1 }, (_, i) => i * (zoom > 1 ? 5 : 10)).map((m) => (
          <span key={m} style={{ left: position(m) }}>{time(m)}</span>
        ))}
      </div>
      </div>
      </div>
    </section>
  )
}

const speeds = SPEEDS

export default function DemoTimeline({ student, teacher: v, onRestart }: Views & { onRestart: () => void }) {
  const { pending, send, note } = useDemoCommand()
  const { next, tail } = demoSteps(v)
  const { code, lecture, minute, msPerMinute, over, inGrace } = v
  const speed = speeds.reduce((a, b) => Math.abs(a - msPerMinute) < Math.abs(b - msPerMinute) ? a : b)
  // While the demo waits for the tap, time is not moving: Play goes on without it.
  const playing = v.running && !inGrace && !v.holding
  const status = v.holding ? 'Waiting for your tap' : !v.running && !over ? 'Paused' : ''
  const playLabel = playing ? 'Pause' : v.holding ? 'Go on without tapping' : 'Play'
  const [zoom, setZoom] = useState(1)
  const { slot, float } = useFloatingBar()
  const back = backTarget(v)
  const backLabel = back === null ? 'Back' : `Back to ${clockLabel(lecture, back)}`

  // In the player, allow one beat for the reason picker instead of the
  // standalone app's full grace period. A teacher response also resumes time.
  useEffect(() => {
    if (!inGrace || pending) return
    const timer = setTimeout(() => send({ type: 'clock', code, action: 'play' }), msPerMinute)
    return () => clearTimeout(timer)
  }, [code, inGrace, msPerMinute, pending, send])

  return (
    <section className="demo-player" aria-label="Demo player">
      <div ref={slot} className="demo-toolbar-slot" style={float ? { height: float.height } : undefined}>
      <div className={float ? 'demo-toolbar floating' : 'demo-toolbar'}
        style={float ? { left: float.left, width: float.width } : undefined}>
        <Scrubber v={v} onSeek={pending ? undefined : (to) => send({ type: 'clock', code, action: 'seek', minute: to })} />
        <div className="demo-transport">
          <button type="button" className="icon-btn demo-back" disabled={pending || back === null} title={backLabel}
            aria-label={backLabel} onClick={() => back !== null && send({ type: 'clock', code, action: 'seek', minute: back })}>
            <SkipBack size={19} aria-hidden />
          </button>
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
        <Zoom zoom={zoom} setZoom={setZoom} />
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
      </div>
      {note && <p role="alert" className="muted">{note}</p>}
      <div className="demo-track">
        <LecturePlot teacher={v} student={student} zoom={zoom}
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
