import { strict as assert } from 'node:assert'
import published from '../src/data/evaluation.json' with { type: 'json' }
import { caughtInTime } from './evaluate'
import { alertMinutes, DETECTOR, type Lecture } from '../src/lib/lecture'
import { SCENARIOS } from '../src/lib/scenarios'
import { rng, simulateClass, type SimResult } from '../src/lib/sim'

const { config, amendment2: stress } = published
const size = 32
const limits = [{ minute: 0, students: 3 }]
const bootstrapSeed = 20261229
const resamples = 2000

// Mirror the private score() in scripts/evaluate.ts, reusing its exported timing test.
function score(lecture: Lecture, sim: SimResult, alerts: boolean[]) {
  let caught = 0, timely = 0, falseAlerts = 0, early = 0
  for (const { name, start, end } of lecture.topics) {
    const onset = sim.onset.get(name)
    if (onset === undefined) {
      for (let m = start; m < end; m++) {
        if (alerts[m] && !alerts[m - 1]) falseAlerts++
      }
      continue
    }
    const first = alerts.indexOf(true, start)
    if (first < 0 || first >= end) continue
    caught++
    if (first < onset) early++
    if (caughtInTime(alerts, start, end, onset)) timely++
  }
  return { caught, timely, falseAlerts, early }
}

function simulateDefault(grid: typeof config | typeof stress) {
  let seed = grid.firstSeed
  const rows = []
  for (const students of grid.sizes)
    for (const participation of grid.participation)
      for (const noise of grid.noise)
        for (const [lo, hi] of config.delays)
          for (const { code, topics } of config.lectures)
            for (const planted of config.plants)
              for (const hardness of config.hardness) {
                // Advance the seed block even for sizes skipped before size 32.
                const first = seed
                seed += grid.seedsPerCondition
                if (students !== size) continue
                const lecture = SCENARIOS[code].lecture
                const names = topics.slice(0, planted)
                const hard = Object.fromEntries(names.map(name => [name, hardness]))
                for (let s = first; s < seed; s++) {
                  const sim = simulateClass(lecture, {
                    students, participation, noise, delay: [lo, hi], hard, seed: s,
                  })
                  assert.equal(sim.onset.size, planted)
                  const empty = names.filter(name => sim.lostBy.get(name)?.size === 0).length
                  const alerts = alertMinutes(sim.taps, lecture.length - 1, size, DETECTOR)
                  rows.push({ lecture, sim, noise, planted, empty, baseline: score(lecture, sim, alerts) })
                }
              }
  return rows
}

type Row = ReturnType<typeof simulateDefault>[number]
function pair(row: Row) {
  const { lecture, sim, noise, planted, empty, baseline } = row
  const alerts = alertMinutes(sim.taps, lecture.length - 1, size, DETECTOR, limits)
  return { noise, planted, empty, baseline, teacher: score(lecture, sim, alerts) }
}
type Pair = ReturnType<typeof pair>

function totals(rows: Row[]) {
  return {
    lectures: rows.length,
    planted: rows.reduce((n, r) => n + r.planted, 0),
    caught: rows.reduce((n, r) => n + r.baseline.caught, 0),
    falseAlerts: rows.reduce((n, r) => n + r.baseline.falseAlerts, 0),
    timely: rows.reduce((n, r) => n + r.baseline.timely, 0),
  }
}

function percentile(sorted: number[], p: number) {
  const i = (sorted.length - 1) * p
  const j = Math.floor(i)
  return sorted[j] + (i - j) * (sorted[Math.ceil(i)] - sorted[j])
}

function bootstrap(rows: Pair[]) {
  const random = rng(bootstrapSeed)
  const draws = { caught: [] as number[], falseAlerts: [] as number[], timely: [] as number[] }
  for (let b = 0; b < resamples; b++) {
    let planted = 0, caught = 0, falseAlerts = 0, timely = 0
    for (let i = 0; i < rows.length; i++) {
      const row = rows[Math.floor(random() * rows.length)]
      const { teacher, baseline } = row
      planted += row.planted
      caught += teacher.caught - baseline.caught
      falseAlerts += teacher.falseAlerts - baseline.falseAlerts
      timely += teacher.timely - baseline.timely
    }
    draws.caught.push(100 * caught / planted)
    draws.falseAlerts.push(falseAlerts / rows.length)
    draws.timely.push(100 * timely / planted)
  }
  return draws
}

function report(label: string, rows: Pair[]) {
  const planted = rows.reduce((n, r) => n + r.planted, 0)
  const draws = bootstrap(rows)
  console.log(label, { lectures: rows.length, planted, empty: rows.reduce((n, r) => n + r.empty, 0),
    earlyDefault: rows.reduce((n, r) => n + r.baseline.early, 0),
    earlyTeacher: rows.reduce((n, r) => n + r.teacher.early, 0) })
  for (const key of ['caught', 'falseAlerts', 'timely'] as const) {
    const baseline = rows.reduce((n, r) => n + r.baseline[key], 0)
    const teacher = rows.reduce((n, r) => n + r.teacher[key], 0)
    const perLecture = key === 'falseAlerts'
    const rate = (n: number) => perLecture ? n / rows.length : 100 * n / planted
    const fmt = (x: number) => x.toFixed(perLecture ? 4 : 2)
    const value = (n: number) => fmt(rate(n)) + (perLecture ? '' : '%') + ' (' + n + ')'
    const sorted = draws[key].sort((a, b) => a - b)
    const interval = [0.025, 0.975].map(p => fmt(percentile(sorted, p))).join(', ')
    console.log('|', label, '|', key, '|', value(baseline), '|', value(teacher),
      '|', fmt(rate(teacher - baseline)), '|', '[' + interval + ']', '|')
  }
}

// Stop before evaluating the teacher setting if the original result differs.
const normal = simulateDefault(config)
const original = totals(normal)
assert.deepEqual(original, { lectures: 2880, planted: 4320, caught: 1065, falseAlerts: 20, timely: 664 })
console.log('Reproduced size 32 default', original)

const noisy = simulateDefault(stress)
for (const ref of stress.bySizeAndNoise.filter(r => r.students === size)) {
  const { lectures, planted, caught, falseAlerts } = totals(noisy.filter(r => r.noise === ref.noise))
  assert.deepEqual([lectures, planted, caught, falseAlerts],
    [ref.lectures, ref.planted, ref.detector.caught, ref.detector.falseAlerts])
}
report('Normal', normal.map(pair))
const pairs = noisy.map(pair)
report('Stress pooled', pairs)
for (const noise of stress.noise) report('Stress ' + noise * 100 + '%', pairs.filter(r => r.noise === noise))
