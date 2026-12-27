import { strict as assert } from 'node:assert'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import {
  alertMinutes, DETECTOR, fixedAlertMinutes, PRIVACY_FLOOR, WINDOW, windowSeries, type Lecture,
} from '../src/lib/lecture'
import { SCENARIOS } from '../src/lib/scenarios'
import { simulateClass, type SimConfig, type SimResult } from '../src/lib/sim'

const config = {
  detector: DETECTOR,
  window: WINDOW,
  fixedShare: 0.2,
  privacyFloor: PRIVACY_FLOOR,
  sizes: [12, 32, 60, 180],
  participation: [0.2, 0.35, 0.6],
  noise: [0.002, 0.006],
  delays: [[0, 1], [0, 3]] as SimConfig['delay'][],
  lectures: [
    { code: 'DB4K', topics: ['Partial dependency', 'Functional dependencies'] },
    { code: 'ECO1', topics: ['Cross-price elasticity', 'The elasticity formula'] },
  ],
  plants: [1, 2],
  hardness: [0.2, 0.3, 0.4],
  firstSeed: 1_000_000,
  seedsPerCondition: 20,
  minRecall: 0.7,
  maxFalsePerLecture: 0.5,
}

// Keep the nesting in plan order. Each condition gets its own consecutive seed block.
function* conditions() {
  for (const students of config.sizes)
    for (const participation of config.participation)
      for (const noise of config.noise)
        for (const delay of config.delays)
          for (const { code, topics } of config.lectures)
            for (const plants of config.plants)
              for (const hardness of config.hardness)
                yield { students, participation, noise, delay, code, topics: topics.slice(0, plants), hardness }
}

function counts() {
  return { caught: 0, caughtDetectable: 0, falseAlerts: 0, totalMinutes: 0, early: 0 }
}

// Added after seeing the results. As in the plan, a window belongs to the
// topic where it ends. Only observed taps count, including stray taps.
function detectableTopics(lecture: Lecture, sim: SimResult) {
  const series = windowSeries(sim.taps, lecture.length - 1)
  const detectable = new Set<string>()
  for (const { name, start, end } of lecture.topics) {
    if (sim.onset.has(name) && series.slice(start, end).some(n => n >= config.detector.floor)) {
      detectable.add(name)
    }
  }
  return detectable
}

function score(lecture: Lecture, sim: SimResult, alerts: boolean[], detectable?: Set<string>) {
  const result = counts()
  for (const { name, start, end } of lecture.topics) {
    const onset = sim.onset.get(name)
    if (onset === undefined) {
      // Check the previous minute across topic boundaries too.
      for (let m = start; m < end; m++) {
        if (alerts[m] && !alerts[m - 1]) result.falseAlerts++
      }
      continue
    }
    const first = alerts.indexOf(true, start)
    if (first < 0 || first >= end) continue
    result.caught++
    if (detectable?.has(name)) result.caughtDetectable++
    result.totalMinutes += first - onset
    if (first < onset) result.early++
  }
  return result
}

const rules = ['detector', 'fixed'] as const
function totals() {
  return { lectures: 0, planted: 0, emptyPlants: 0, detectable: 0, detector: counts(), fixed: counts() }
}
type Totals = ReturnType<typeof totals>

function add(sum: Totals, row: Totals) {
  sum.lectures += row.lectures
  sum.planted += row.planted
  sum.emptyPlants += row.emptyPlants
  sum.detectable += row.detectable
  for (const rule of rules) {
    sum[rule].caught += row[rule].caught
    sum[rule].caughtDetectable += row[rule].caughtDetectable
    sum[rule].falseAlerts += row[rule].falseAlerts
    sum[rule].totalMinutes += row[rule].totalMinutes
    sum[rule].early += row[rule].early
  }
}

function summary({ detectable, ...row }: Totals) {
  function metrics({ caughtDetectable, ...count }: ReturnType<typeof counts>) {
    assert.ok(caughtDetectable <= detectable && caughtDetectable <= count.caught)
    return {
      ...count,
      recall: count.caught / row.planted,
      falsePerLecture: count.falseAlerts / row.lectures,
      meanMinutes: count.caught ? count.totalMinutes / count.caught : null,
    }
  }
  // The detector always needs four students. The fixed rule can alert on three.
  assert.equal(row.detector.caughtDetectable, row.detector.caught)
  const misses = row.planted - row.detector.caught
  function amongDetectable({ caughtDetectable }: ReturnType<typeof counts>) {
    return { caught: caughtDetectable, recall: detectable ? caughtDetectable / detectable : null }
  }
  return {
    ...row, detector: metrics(row.detector), fixed: metrics(row.fixed),
    postHoc: {
      detectable, share: detectable / row.planted,
      detector: amongDetectable(row.detector), fixed: amongDetectable(row.fixed),
      shareOfMissesBelowFloor: misses ? (row.planted - detectable) / misses : null,
    },
  }
}

function miss({ recall, falsePerLecture }: ReturnType<typeof summary>['detector']) {
  if (recall >= config.minRecall && falsePerLecture <= config.maxFalsePerLecture) return null
  return { recall, falsePerLecture }
}

const grid = Array.from(conditions())

function* simulations(condition: typeof grid[number], firstSeed: number) {
  const { students, participation, noise, delay, code, topics, hardness } = condition
  const lecture = SCENARIOS[code].lecture
  const hard = Object.fromEntries(topics.map(name => [name, hardness]))
  for (let seed = firstSeed; seed < firstSeed + config.seedsPerCondition; seed++) {
    const sim = simulateClass(lecture, { students, participation, noise, delay, hard, seed })
    assert.equal(sim.onset.size, topics.length)
    yield { lecture, sim, last: lecture.length - 1 }
  }
}

const rows = grid.map((condition, i) => {
  const { students, topics } = condition
  const firstSeed = config.firstSeed + i * config.seedsPerCondition
  const row = totals()
  for (const { lecture, sim, last } of simulations(condition, firstSeed)) {
    const detectable = detectableTopics(lecture, sim)
    add(row, {
      lectures: 1,
      planted: sim.onset.size,
      emptyPlants: topics.filter(name => sim.lostBy.get(name)?.size === 0).length,
      detectable: detectable.size,
      detector: score(lecture, sim, alertMinutes(sim.taps, last, students, config.detector), detectable),
      fixed: score(lecture, sim, fixedAlertMinutes(sim.taps, last, students, config.fixedShare), detectable),
    })
  }
  return { condition, firstSeed, row }
})

function pool(students?: number, participation?: number) {
  const sum = totals()
  for (const { condition, row } of rows) {
    if (students !== undefined && condition.students !== students) continue
    if (participation !== undefined && condition.participation !== participation) continue
    add(sum, row)
  }
  return summary(sum)
}

const overall = pool()
assert.equal(rows.length, 576)
assert.equal(overall.lectures, 11_520)
assert.equal(overall.planted, 17_280)
const bySize = config.sizes.map(students => ({ students, ...pool(students) }))
const byParticipation = config.participation.map(participation => ({ participation, ...pool(undefined, participation) }))
const bySizeAndParticipation = config.sizes.flatMap(students =>
  config.participation.map(participation => ({ students, participation, ...pool(students, participation) })),
)
const misses = rows.flatMap(({ condition, firstSeed, row }) => {
  const result = summary(row)
  const detector = miss(result.detector)
  const fixed = miss(result.fixed)
  return detector || fixed ? [{ ...condition, firstSeed, detector, fixed }] : []
})

const hall = pool(180, 0.35)
const lab = pool(12)
const predictions = {
  hall: {
    students: 180, participation: 0.35, minRecall: 0.85, fixedBelow: 0.3,
    held: hall.detector.recall >= 0.85 && hall.fixed.recall < 0.3,
  },
  lab: { students: 12, below: 0.25, held: lab.detector.recall < 0.25 && lab.detector.recall < lab.fixed.recall },
  falseAlerts: { below: 0.05, held: overall.detector.falsePerLecture < 0.05 },
  delay: { maxMinutes: 3, held: overall.detector.meanMinutes !== null && overall.detector.meanMinutes <= 3 },
}

function holdout() {
  const firstSeed = 2_000_000
  const { seedsPerCondition, detector, privacyFloor } = config
  assert.ok(firstSeed >= config.firstSeed + grid.length * seedsPerCondition)
  const floorShare = 0.25
  const limits = { smallSize: 12, minGainPoints: 10, maxFalsePerLecture: 0.1, maxDropPoints: 2 }
  const results = config.sizes.map(students => {
    const floor = Math.max(privacyFloor, Math.min(detector.floor, Math.ceil(floorShare * students)))
    const versions = { v1: detector, v2: { ...detector, floor } }
    const counts = { v1: { caught: 0, falseAlerts: 0 }, v2: { caught: 0, falseAlerts: 0 } }
    let lectures = 0
    let planted = 0
    for (const [i, condition] of grid.entries()) {
      if (condition.students !== students) continue
      for (const { lecture, sim, last } of simulations(condition, firstSeed + i * seedsPerCondition)) {
        lectures++
        planted += sim.onset.size
        for (const key of ['v1', 'v2'] as const) {
          const result = score(lecture, sim, alertMinutes(sim.taps, last, students, versions[key]))
          counts[key].caught += result.caught
          counts[key].falseAlerts += result.falseAlerts
        }
      }
    }
    function metrics(count: typeof counts.v1) {
      return { ...count, recall: count.caught / planted, falsePerLecture: count.falseAlerts / lectures }
    }
    const gainPoints = 100 * (counts.v2.caught - counts.v1.caught) / planted
    return { students, lectures, planted, floor, v1: metrics(counts.v1), v2: metrics(counts.v2), gainPoints }
  })
  const lectures = results.reduce((n, row) => n + row.lectures, 0)
  const planted = results.reduce((n, row) => n + row.planted, 0)
  assert.equal(lectures, overall.lectures)
  assert.equal(planted, overall.planted)
  const small = results.find(row => row.students === limits.smallSize)!
  const checks = {
    smallRecall: small.gainPoints >= limits.minGainPoints,
    smallFalseAlerts: small.v2.falsePerLecture <= limits.maxFalsePerLecture,
    otherRecall: results.every(row => row === small || row.gainPoints >= -limits.maxDropPoints),
  }
  const adopted = Object.values(checks).every(Boolean)
  console.log('Amendment 1', { checks, adopted })
  console.table(results.map(({ students, v1, v2, gainPoints }) => ({
    students, 'v1 recall': v1.recall, 'v2 recall': v2.recall, gainPoints,
    'v1 false/lecture': v1.falsePerLecture, 'v2 false/lecture': v2.falsePerLecture,
  })))
  return { firstSeed, seedsPerCondition, floorShare, lectures, planted, bySize: results, limits, checks, adopted }
}

const report = {
  config, conditions: rows.length,
  overall, bySize, byParticipation, bySizeAndParticipation, predictions, misses,
}
const directory = new URL('../src/data/', import.meta.url)
mkdirSync(directory, { recursive: true })
const file = new URL('evaluation.json', directory)
const previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const { date, amendment1, ...original } = previous
const compare = process.argv.includes('--holdout')
// A holdout run must reproduce the published results before appending to them.
if (compare && date) assert.deepEqual(report, original)
const output = {
  date: compare && date ? date : new Date().toISOString(),
  ...report,
  amendment1: compare ? holdout() : amendment1,
}
writeFileSync(file, JSON.stringify(output, null, 2) + '\n')

console.log(`${overall.lectures} simulated lectures, ${overall.planted} planted topics`)
console.table([...bySize, { students: 'All', ...overall }].flatMap(row =>
  rules.map(rule => ({
    students: row.students, rule,
    recall: (row[rule].recall * 100).toFixed(2) + '%',
    'false/lecture': row[rule].falsePerLecture.toFixed(4),
    'mean minutes': row[rule].meanMinutes?.toFixed(2) ?? 'n/a',
  })),
))
for (const [name, prediction] of Object.entries(predictions)) {
  console.log(name, prediction.held ? 'held' : 'failed')
}

const percent = (value: number | null) => value === null ? 'n/a' : (value * 100).toFixed(1) + '%'
console.log('Added after seeing the results')
console.table([...bySizeAndParticipation, { students: 'All', participation: null, ...overall }].map(row => ({
  students: row.students, participation: percent(row.participation),
  detectable: row.postHoc.detectable, share: percent(row.postHoc.share),
  'detector recall': percent(row.postHoc.detector.recall),
  'fixed recall': percent(row.postHoc.fixed.recall),
  'detector false/lecture': row.detector.falsePerLecture.toFixed(4),
  'fixed false/lecture': row.fixed.falsePerLecture.toFixed(4),
})))
console.log('Detector misses below the floor:', percent(overall.postHoc.shareOfMissesBelowFloor))
