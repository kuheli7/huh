// A seeded model of a class getting lost, used for the large-hall scenario, for any lecture a
// teacher creates, and for the evaluation. Every run with the same seed gives the same class.
import { REASONS, type Lecture, type Reason, type Tap } from './lecture'

/** mulberry32: a small, fast, seeded random number generator. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Replay the same replies on every view, including after a pause or reload. */
export function simulatedRecovery(asked: number, ack: number, minute: number) {
  const r = rng(ack)
  let better = 0
  let still = 0
  for (let i = 0; i < asked; i++) {
    const response = r()
    const at = ack + (r() < 0.5 ? 1 : 2)
    if (minute < at) continue
    if (response < 0.6) better++
    else if (response < 0.85) still++
  }
  return { better, still }
}

export interface SimConfig {
  seed: number
  students: number
  /** Share of lost students who actually tap. Real classes under-report, so this is well below 1. */
  participation: number
  /** Chance per student per minute of a stray tap that has nothing to do with the topic. */
  noise: number
  /** Minutes from getting lost to tapping, inclusive range. */
  delay: [number, number]
  /** Topic name to the share of the class that gets lost there. */
  hard: Record<string, number>
  /** Topic name to reason weights for taps in that topic. */
  reasons?: Record<string, Partial<Record<Reason, number>>>
  /** Share of taps that come with no reason. */
  noReason?: number
}

export interface SimResult {
  ids: string[]
  taps: Tap[]
  /** Ground truth: topic name to the students who really got lost there (tapped or not). */
  lostBy: Map<string, Set<string>>
  /** Ground truth: the minute each planted topic's confusion began, for alert-latency checks. */
  onset: Map<string, number>
}

function pick<T>(r: () => number, weights: [T, number][]): T {
  const total = weights.reduce((s, [, w]) => s + w, 0)
  let x = r() * total
  for (const [v, w] of weights) {
    x -= w
    if (x <= 0) return v
  }
  return weights[weights.length - 1][0]
}

export function simulateClass(lecture: Lecture, cfg: SimConfig, prefix = 's'): SimResult {
  const r = rng(cfg.seed)
  const ids = Array.from({ length: cfg.students }, (_, i) => `${prefix}${String(i + 1).padStart(3, '0')}`)
  const ability = ids.map(() => r())
  const raw: Tap[] = []
  const lostBy = new Map<string, Set<string>>()
  const onset = new Map<string, number>()
  const noReason = cfg.noReason ?? 0.3

  const reasonFor = (topic: string): Reason | undefined => {
    if (r() < noReason) return undefined
    const w = cfg.reasons?.[topic]
    const weights: [Reason, number][] = REASONS.map((k) => [k, w?.[k] ?? 1])
    return pick(r, weights)
  }

  for (const topic of lecture.topics) {
    const h = cfg.hard[topic.name] ?? 0
    const lost = new Set<string>()
    if (h > 0) {
      const len = topic.end - topic.start
      // Confusion builds over the first part of the topic.
      const first = topic.start + 1
      const last = Math.max(first, Math.min(topic.end - 1, topic.start + Math.max(2, Math.floor(len * 0.5))))
      onset.set(topic.name, first)
      ids.forEach((id, i) => {
        const p = Math.min(1, h * 2 * (1 - ability[i]))
        if (r() >= p) return
        lost.add(id)
        if (r() >= cfg.participation) return
        const start = first + Math.floor(r() * (last - first + 1))
        const delay = cfg.delay[0] + Math.floor(r() * (cfg.delay[1] - cfg.delay[0] + 1))
        const minute = Math.min(start + delay, topic.end - 1, lecture.length - 1)
        raw.push({ id: '', anonId: id, minute, reason: reasonFor(topic.name) })
      })
    }
    lostBy.set(topic.name, lost)
  }

  for (let m = 0; m < lecture.length; m++) {
    for (const id of ids) {
      if (r() < cfg.noise) raw.push({ id: '', anonId: id, minute: m, reason: r() < 0.5 ? undefined : pick(r, REASONS.map((k) => [k, 1])) })
    }
  }

  // The app counts one tap per student per 2 minutes, so drop repeats.
  raw.sort((a, b) => a.minute - b.minute)
  const lastTap = new Map<string, number>()
  const taps: Tap[] = []
  for (const t of raw) {
    const prev = lastTap.get(t.anonId)
    if (prev !== undefined && t.minute - prev < 2) continue
    lastTap.set(t.anonId, t.minute)
    taps.push({ ...t, id: `sim-${taps.length}` })
  }
  return { ids, taps, lostBy, onset }
}
