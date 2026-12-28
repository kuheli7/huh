import { strict as assert } from 'node:assert'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import {
  alertMinutes, DETECTOR, fixedAlertMinutes, PRIVACY_FLOOR, WINDOW, windowSeries, type Lecture,
} from '../src/lib/lecture'
import { SCENARIOS } from '../src/lib/scenarios'
import { simulateClass, type SimConfig, type SimResult } from '../src/lib/sim'

const config = {
  detector: DETECTOR,
  window: WINDOW,
  simple: { floor: 4, minShare: 0.05 },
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
function* conditions(factors = config) {
  for (const students of factors.sizes)
    for (const participation of factors.participation)
      for (const noise of factors.noise)
        for (const delay of config.delays)
          for (const { code, topics } of config.lectures)
            for (const plants of config.plants)
              for (const hardness of config.hardness)
                yield { students, participation, noise, delay, code, topics: topics.slice(0, plants), hardness }
}

// Same window and minimums as the deployed rule, independent of earlier windows.
function simpleAlertMinutes(taps: SimResult['taps'], last: number, students: number) {
  const threshold = Math.max(config.simple.floor, Math.ceil(config.simple.minShare * students))
  return windowSeries(taps, last).map(n => n >= threshold)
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

// Amendment 3 uses the original alerts, including the minute before the topic.
const maxDelay = 3
export function caughtInTime(alerts: boolean[], start: number, end: number, onset: number) {
  for (let m = Math.max(start, onset); m < end && m <= onset + maxDelay; m++) {
    if (alerts[m] && !alerts[m - 1]) return true
  }
  return false
}

function timing() {
  return { caught: 0, delays: [] as number[] }
}

function score(lecture: Lecture, sim: SimResult, alerts: boolean[], detectable?: Set<string>, times?: ReturnType<typeof timing>) {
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
    if (times) {
      // Keep the original signed delay for every hit, even if no new episode qualifies.
      times.delays.push(first - onset)
      if (caughtInTime(alerts, start, end, onset)) times.caught++
    }
  }
  return result
}

const rules = ['detector', 'simple', 'fixed'] as const
function totals() {
  return { lectures: 0, planted: 0, emptyPlants: 0, detectable: 0, detector: counts(), simple: counts(), fixed: counts() }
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
  assert.equal(row.simple.caughtDetectable, row.simple.caught)
  assert.ok(row.detector.caught <= row.simple.caught)
  const misses = row.planted - row.detector.caught
  function amongDetectable({ caughtDetectable }: ReturnType<typeof counts>) {
    return { caught: caughtDetectable, recall: detectable ? caughtDetectable / detectable : null }
  }
  return {
    ...row, detector: metrics(row.detector), simple: metrics(row.simple), fixed: metrics(row.fixed),
    postHoc: {
      detectable, share: detectable / row.planted,
      detector: amongDetectable(row.detector), simple: amongDetectable(row.simple), fixed: amongDetectable(row.fixed),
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

function classTiming() {
  return { detector: timing(), simple: timing(), fixed: timing() }
}

type ClassTiming = ReturnType<typeof classTiming>

function timelySummary(groups: ClassTiming[], original: ReturnType<typeof summary>) {
  function metrics(rule: typeof rules[number]) {
    const caught = groups.reduce((sum, group) => sum + group[rule].caught, 0)
    const delays = groups.flatMap(group => group[rule].delays).sort((a, b) => a - b)
    assert.equal(delays.length, original[rule].caught)
    assert.ok(caught <= delays.length)
    const mid = Math.floor(delays.length / 2)
    const medianMinutes = !delays.length ? null : delays.length % 2 ? delays[mid] : (delays[mid - 1] + delays[mid]) / 2
    return { caught, rate: caught / original.planted, medianMinutes }
  }
  return { planted: original.planted, detector: metrics('detector'), simple: metrics('simple'), fixed: metrics('fixed') }
}

function evaluate(factors: typeof config, timingBySize?: Map<number, ClassTiming>) {
  const rows = Array.from(conditions(factors), (condition, i) => {
    const { students, topics } = condition
    const times = timingBySize?.get(students)
    const firstSeed = factors.firstSeed + i * config.seedsPerCondition
    const row = totals()
    for (const { lecture, sim, last } of simulations(condition, firstSeed)) {
      const detectable = detectableTopics(lecture, sim)
      add(row, {
        lectures: 1,
        planted: sim.onset.size,
        emptyPlants: topics.filter(name => sim.lostBy.get(name)?.size === 0).length,
        detectable: detectable.size,
        detector: score(lecture, sim, alertMinutes(sim.taps, last, students, config.detector), detectable, times?.detector),
        simple: score(lecture, sim, simpleAlertMinutes(sim.taps, last, students), detectable, times?.simple),
        fixed: score(lecture, sim, fixedAlertMinutes(sim.taps, last, students, config.fixedShare), detectable, times?.fixed),
      })
    }
    return { condition, firstSeed, row }
  })

  function pool(students?: number, participation?: number, noise?: number) {
    const sum = totals()
    for (const { condition, row } of rows) {
      if (students !== undefined && condition.students !== students) continue
      if (participation !== undefined && condition.participation !== participation) continue
      if (noise !== undefined && condition.noise !== noise) continue
      add(sum, row)
    }
    return summary(sum)
  }
  return { rows, pool }
}

function holdout(overall: ReturnType<typeof summary>) {
  const firstSeed = 2_000_000
  const { seedsPerCondition, detector, privacyFloor } = config
  assert.ok(firstSeed >= config.firstSeed + grid.length * seedsPerCondition)
  const floorShare = 0.25
  const limits = { smallSize: 12, minGainPoints: 10, maxFalsePerLecture: 0.1, maxDropPoints: 2 }
  const results = config.sizes.map(students => {
    const floor = Math.max(privacyFloor, Math.min(detector.floor, Math.ceil(floorShare * students)))
    const v2 = { ...detector, floor }
    const scores = { v1: counts(), v2: counts(), simple: counts(), fixed: counts() }
    let lectures = 0
    let planted = 0
    for (const [i, condition] of grid.entries()) {
      if (condition.students !== students) continue
      for (const { lecture, sim, last } of simulations(condition, firstSeed + i * seedsPerCondition)) {
        lectures++
        planted += sim.onset.size
        const alerts = {
          v1: alertMinutes(sim.taps, last, students, detector),
          v2: alertMinutes(sim.taps, last, students, v2),
          simple: simpleAlertMinutes(sim.taps, last, students),
          fixed: fixedAlertMinutes(sim.taps, last, students, config.fixedShare),
        }
        for (const key of ['v1', 'v2', 'simple', 'fixed'] as const) {
          const result = score(lecture, sim, alerts[key])
          scores[key].caught += result.caught
          scores[key].falseAlerts += result.falseAlerts
        }
      }
    }
    function metrics({ caught, falseAlerts }: typeof scores.v1) {
      return { caught, falseAlerts, recall: caught / planted, falsePerLecture: falseAlerts / lectures }
    }
    const gainPoints = 100 * (scores.v2.caught - scores.v1.caught) / planted
    return { students, lectures, planted, floor, v1: metrics(scores.v1), simple: metrics(scores.simple), fixed: metrics(scores.fixed), v2: metrics(scores.v2), gainPoints }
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
  console.table(results.map(({ students, v1, simple, fixed, v2, gainPoints }) => ({
    students, 'v1 recall': v1.recall, 'simple recall': simple.recall, 'fixed recall': fixed.recall, 'v2 recall': v2.recall, gainPoints,
    'v1 false/lecture': v1.falsePerLecture, 'simple false/lecture': simple.falsePerLecture, 'fixed false/lecture': fixed.falsePerLecture, 'v2 false/lecture': v2.falsePerLecture,
  })))
  return { firstSeed, seedsPerCondition, floorShare, lectures, planted, bySize: results, limits, checks, adopted }
}

function stressTest(holdoutEnd: number) {
  const changes = { sizes: [32, 60, 180], participation: [0.35], noise: [0.01, 0.02, 0.03], firstSeed: 3_000_000 }
  assert.ok(changes.firstSeed >= holdoutEnd)
  const { rows, pool } = evaluate({ ...config, ...changes })
  const overall = pool()
  assert.equal(rows.length, 216)
  assert.equal(overall.lectures, 4320)
  assert.equal(overall.planted, 6480)
  const byNoise = changes.noise.map(noise => ({ noise, ...pool(undefined, undefined, noise) }))
  const bySizeAndNoise = changes.sizes.flatMap(students =>
    changes.noise.map(noise => ({ students, noise, ...pool(students, undefined, noise) })),
  )
  const { detector, simple, fixed } = overall
  const predictions = {
    adaptiveBelowLimit: detector.falsePerLecture < config.maxFalsePerLecture,
    simpleAboveLimit: simple.falsePerLecture > config.maxFalsePerLecture,
    fewerAtEachNoise: byNoise.every(row => row.detector.falsePerLecture < row.simple.falsePerLecture),
    lowerRecall: detector.recall < simple.recall,
    fixedLowestRecall: fixed.recall < Math.min(detector.recall, simple.recall),
    fixedFewestFalse: fixed.falsePerLecture < Math.min(detector.falsePerLecture, simple.falsePerLecture),
  }
  return { ...changes, seedsPerCondition: config.seedsPerCondition, conditions: rows.length, overall, byNoise, bySizeAndNoise, predictions }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const timingBySize = new Map(config.sizes.map(students => [students, classTiming()]))
  const { rows, pool } = evaluate(config, timingBySize)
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
    const simple = miss(result.simple)
    const fixed = miss(result.fixed)
    return detector || simple || fixed ? [{ ...condition, firstSeed, detector, simple, fixed }] : []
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

  const timely = {
    maxDelay,
    overall: timelySummary([...timingBySize.values()], overall),
    bySize: bySize.map(row => ({
      students: row.students, ...timelySummary([timingBySize.get(row.students)!], row),
    })),
  }

  const report = {
    config, conditions: rows.length,
    overall, bySize, byParticipation, bySizeAndParticipation, predictions, misses,
  }
  const directory = new URL('../src/data/', import.meta.url)
  mkdirSync(directory, { recursive: true })
  const file = new URL('evaluation.json', directory)
  const previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const amendment1 = holdout(overall)
  const amendment2 = stressTest(amendment1.firstSeed + amendment1.lectures)
  const output = { date: previous.date ?? new Date().toISOString(), ...report, amendment1, amendment2, timely }
  // All runs regenerate all three amendments. The holdout flag also verifies reproducibility.
  if (process.argv.includes('--holdout') && previous.amendment2) assert.deepEqual(output, previous)
  writeFileSync(file, JSON.stringify(output, null, 2) + '\n')

  const rate = new Intl.NumberFormat('en', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
  console.log(`${overall.lectures} simulated lectures, ${overall.planted} planted topics`)
  console.table([...bySize, { students: 'All', ...overall }].flatMap(row =>
    rules.map(rule => ({
      students: row.students, rule,
      recall: (row[rule].recall * 100).toFixed(2) + '%',
      'false/lecture': rate.format(row[rule].falsePerLecture),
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
    'simple recall': percent(row.postHoc.simple.recall),
    'fixed recall': percent(row.postHoc.fixed.recall),
    'detector false/lecture': rate.format(row.detector.falsePerLecture),
    'simple false/lecture': rate.format(row.simple.falsePerLecture),
    'fixed false/lecture': rate.format(row.fixed.falsePerLecture),
  })))
  console.log('Detector misses below the floor:', percent(overall.postHoc.shareOfMissesBelowFloor))

  console.log("Post-hoc stress test. Added after a reviewer's comparison", amendment2.predictions)
  console.table([...amendment2.bySizeAndNoise, ...amendment2.byNoise, amendment2.overall].map(row => ({
    students: 'students' in row ? row.students : 'All', noise: 'noise' in row ? row.noise : 'All',
    ...Object.fromEntries(rules.flatMap(rule => [
      [rule + ' recall', percent(row[rule].recall)],
      [rule + ' false/lecture', rate.format(row[rule].falsePerLecture)],
    ])),
  })))

  console.log('Amendment 3. Post-hoc timing on the original lectures')
  console.table([...timely.bySize, { students: 'All', ...timely.overall }].flatMap(row =>
    rules.map(rule => ({
      students: row.students, rule, 'caught in time': percent(row[rule].rate),
      'median minutes': row[rule].medianMinutes ?? 'n/a',
    })),
  ))
}
