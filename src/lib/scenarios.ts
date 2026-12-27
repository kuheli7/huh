// The demo classes. All students, taps and explanations here are made up.
import type { Explanation, Lecture, Reason, Tap } from './lecture'
import { rng, simulateClass, type SimConfig } from './sim'

export interface Scenario {
  code: string
  useCase: string // one line: where this kind of class happens
  lecture: Lecture
  sim: string[] // simulated student ids; the real visitors who join come on top
  seedTaps: Tap[]
  seedExplanations: Explanation[]
  startMinute: number // where the demo clock starts
  holdAt?: number // the demo waits here until a real student taps
  msPerMinute: number
  autoStart?: boolean // demo classes start when the first real student joins
}

const ids = (n: number, prefix = 's') => Array.from({ length: n }, (_, i) => `${prefix}${String(i + 1).padStart(2, '0')}`)

function taps(rows: [string, number, Reason?][], prefix: string): Tap[] {
  return rows.map(([anonId, minute, reason], i) => ({ id: `${prefix}-${i}`, anonId, minute, reason }))
}

/** Demo topics double as create-command templates. Keep their local answer keys
 * accessible as topic.check, but out of object spreads and JSON on the wire. */
function demoLecture(lecture: Lecture): Lecture {
  for (const topic of lecture.topics) {
    if (topic.check) Object.defineProperty(topic, 'check', { enumerable: false })
  }
  return lecture
}

// ---------- 1. A normal lecture: DBMS, 32 students ----------

const DBMS = demoLecture({
  code: 'DB4K',
  course: 'DBMS',
  title: 'Normalisation',
  room: 'Room 402',
  startHour: 10,
  length: 50,
  date: '2026-12-28',
  examDate: '2027-01-22',
  topics: [
    { name: 'Why normalise', start: 0, end: 8, slide: 'The same fact stored twice drifts out of sync.' },
    { name: 'Functional dependencies', start: 8, end: 16, slide: 'If you know X, you always know Y.' },
    { name: '1NF', start: 16, end: 20, slide: 'Every cell holds one value.' },
    {
      name: 'Partial dependency', start: 20, end: 30, slide: 'A non-key column depends on only part of a composite key.',
      check: {
        question: 'The key is (student_id, course_id). A student has the same name in every course. What does student_name need?',
        options: ['Both IDs', 'Only student_id', 'Only course_id'],
        answer: 1,
        why: [
          'Adding the course tells you nothing more about the student’s name.',
          'The student ID alone gives the name, so the dependency is partial.',
          'Students in the same course can have different names.',
        ],
      },
    },
    {
      name: 'Transitive dependency', start: 30, end: 42, slide: 'A non-key column depends on another non-key column.',
      check: {
        question: 'Each student belongs to one department. Each department has one head. How does student_id determine the head?',
        options: ['Through the department', 'Through part of student_id', 'It cannot determine the head'],
        answer: 0,
        why: [
          'The student ID gives the department, which gives the head.',
          'The student ID is a single column, so there is no smaller part of this key.',
          'Following both links gives exactly one head for each student.',
        ],
      },
    },
    {
      name: 'BCNF', start: 42, end: 48, slide: 'Every determinant of a non-trivial dependency must be a superkey.',
      check: {
        question: 'In BCNF, what must be true if X determines a column outside X?',
        options: ['X is a single column', 'X is a minimal key', 'X is a superkey'],
        answer: 2,
        why: [
          'Several columns can determine a value together.',
          'A superkey can include extra columns and still satisfy BCNF.',
          'Every such X must identify a whole row.',
        ],
      },
    },
    { name: 'Recap', start: 48, end: 50, slide: 'One fact, one place.' },
  ],
})

const DBMS_TAPS = taps(
  [
    ['s05', 2],
    ['s16', 2],
    ['s11', 6, 'word'],
    ['s14', 9],
    ['s02', 10, 'word'],
    ['s19', 10],
    ['s07', 11, 'fast'],
    ['s21', 12, 'example'],
    ['s03', 12],
    ['s09', 13, 'word'],
    ['s30', 14],
    ['s12', 17],
    ['s25', 17],
    ['s27', 19, 'fast'],
    ['s04', 20],
    ['s08', 21, 'fast'],
    // Seven taps at 10:22–10:23. The visitor supplies the eighth.
    ['s01', 22, 'example'],
    ['s06', 22, 'fast'],
    ['s13', 22, 'example'],
    ['s15', 23, 'fast'],
    ['s18', 23, 'word'],
    ['s22', 23, 'example'],
    ['s29', 23, 'example'],
    ['s10', 24, 'example'],
    ['s26', 24, 'fast'],
    ['s17', 26, 'fast'],
    ['s24', 28],
    // Transitive dependency, 10:33 to 10:34.
    ['s02', 33, 'example'],
    ['s28', 33, 'word'],
    ['s05', 34, 'example'],
    ['s23', 34],
    ['s31', 37],
    // BCNF, 10:44 to 10:45.
    ['s07', 44, 'word'],
    ['s11', 44, 'example'],
    ['s14', 44],
    ['s19', 45, 'word'],
    ['s25', 45, 'fast'],
    ['s30', 45, 'example'],
    ['s21', 47],
  ],
  'db',
)

const DBMS_EXPLANATIONS: Explanation[] = [
  { id: 'db-x1', anonId: 's03', topic: 'Partial dependency', text: "It depends on only part of the key, not the whole key, so it's a partial dependency.", helped: ['s01', 's06', 's13', 's15', 's18'] },
  { id: 'db-x2', anonId: 's16', topic: 'Partial dependency', text: 'If the key is (roll no, subject), student name only needs roll no.', helped: ['s22', 's26'] },
  { id: 'db-x3', anonId: 's27', topic: 'Partial dependency', text: 'Split the table until every column needs the whole key.', helped: [] },
  { id: 'db-x4', anonId: 's09', topic: 'Transitive dependency', text: 'Roll no gives dept, dept gives HOD. HOD hangs on dept, not on the key.', helped: ['s05'] },
  { id: 'db-x5', anonId: 's04', topic: 'BCNF', text: 'Anything that decides another column must itself be a key.', helped: ['s07', 's19'] },
  { id: 'db-x6', anonId: 's12', topic: 'BCNF', text: 'It is 3NF with no exceptions: every left side of a dependency is a key.', helped: [] },
]

// ---------- 2. A small lab: 12 students, where the privacy floor matters ----------

const LAB = demoLecture({
  code: 'LAB7',
  course: 'OS lab',
  title: 'Deadlocks',
  room: 'Lab 3',
  startHour: 14,
  length: 40,
  date: '2026-12-28',
  examDate: '2027-01-22',
  topics: [
    { name: 'Resource graphs', start: 0, end: 8, slide: 'A cycle in the graph can mean a deadlock.' },
    { name: 'Four conditions', start: 8, end: 16, slide: 'Mutual exclusion, hold and wait, no preemption, circular wait.' },
    {
      name: "Banker's algorithm", start: 16, end: 30, slide: 'Grant a request only if a safe order still exists.',
      check: {
        question: 'A valid request fits the available resources. Granting it would leave no safe order. What should the banker do?',
        options: ['Grant it now', 'Make the process wait', 'Declare a deadlock'],
        answer: 1,
        why: [
          'Having enough resources now does not guarantee every process can finish.',
          'Wait until granting the request leaves a safe order for all processes.',
          'An unsafe state means deadlock is possible, but it may never happen.',
        ],
      },
    },
    { name: 'Recovery', start: 30, end: 40, slide: 'Kill a process or take its resources back.' },
  ],
})

const LAB_TAPS = taps(
  [
    ['s04', 5],
    ['s09', 11, 'word'],
    ['s02', 12, 'word'],
    ['s07', 19],
    // Three simulated students tap before the visitor.
    ['s01', 21, 'example'],
    ['s05', 21, 'track'],
    ['s08', 22, 'example'],
    ['s03', 25, 'example'],
    ['s06', 34],
  ],
  'lab',
)

const LAB_EXPLANATIONS: Explanation[] = [
  { id: 'lab-x1', anonId: 's10', topic: "Banker's algorithm", text: 'Pretend to give it, then check everyone can still finish in some order. If not, wait.', helped: ['s01', 's08'] },
  { id: 'lab-x2', anonId: 's04', topic: "Banker's algorithm", text: 'Like a bank that only lends if it can still pay every customer back.', helped: ['s05'] },
]

// ---------- 3. A big hall: 180 students, few of whom tap ----------

const HALL = demoLecture({
  code: 'ECO1',
  course: 'ECO101',
  title: 'Price elasticity',
  room: 'Hall A',
  startHour: 9,
  length: 50,
  date: '2026-12-28',
  examDate: '2027-01-22',
  topics: [
    { name: 'Demand recap', start: 0, end: 8, slide: 'Price up, quantity demanded down.' },
    { name: 'The elasticity formula', start: 8, end: 18, slide: '% change in quantity / % change in price.' },
    { name: 'Elastic or inelastic', start: 18, end: 28, slide: 'Above 1 in size: elastic. Below 1: inelastic.' },
    {
      name: 'Cross-price elasticity', start: 28, end: 40, slide: 'How demand for one good moves with the price of another.',
      check: {
        question: 'A rise in the price of tea makes people buy more coffee. What sign is the cross-price elasticity?',
        options: ['Negative', 'Zero', 'Positive'],
        answer: 2,
        why: [
          'A negative value would mean people buy less coffee as tea gets pricier.',
          'Zero would mean the price of tea leaves coffee demand unchanged.',
          'Both changes are positive, so the goods are substitutes.',
        ],
      },
    },
    {
      name: 'Tax incidence', start: 40, end: 50, slide: 'Whoever is less elastic pays more of the tax.',
      check: {
        question: 'In a competitive market, demand is less elastic than supply. Who bears more of a small tax per unit?',
        options: ['Buyers', 'Sellers', 'Both equally'],
        answer: 0,
        why: [
          'Buyers find it harder to cut back, so they bear more of the tax.',
          'Sellers can adjust quantity more easily, so they bear less.',
          'An even split would require equal elasticities in magnitude.',
        ],
      },
    },
  ],
})

export const HALL_SIM: SimConfig = {
  seed: 20261233,
  students: 179,
  participation: 0.35,
  noise: 0.0025,
  delay: [0, 2],
  hard: { 'Cross-price elasticity': 0.4, 'Tax incidence': 0.22, 'The elasticity formula': 0.1 },
  reasons: {
    'Cross-price elasticity': { example: 3, word: 2, fast: 1, track: 1 },
    'Tax incidence': { fast: 3, track: 2, example: 1, word: 1 },
  },
}

/** Classmate explanations for a generated class: written by students who were not lost there, marked helpful by some who were. */
function generatedExplanations(
  topics: { topic: string; texts: string[] }[],
  allIds: string[],
  lostBy: Map<string, Set<string>>,
  tapsIn: (topic: string) => Set<string>,
  seed: number,
  prefix: string,
): Explanation[] {
  const r = rng(seed)
  const out: Explanation[] = []
  for (const { topic, texts } of topics) {
    const lost = lostBy.get(topic) ?? new Set()
    const tapped = tapsIn(topic)
    const helpers = allIds.filter((id) => !lost.has(id) && !tapped.has(id))
    const askers = [...tapped]
    texts.forEach((text, i) => {
      const n = Math.floor(askers.length * (0.45 - i * 0.15) * r())
      out.push({
        id: `${prefix}-x${out.length + 1}`,
        anonId: helpers[Math.floor(r() * helpers.length)],
        topic,
        text,
        helped: askers.slice(0, Math.max(0, n)),
      })
    })
  }
  return out
}

function hallScenario(): Scenario {
  const sim = simulateClass(HALL, HALL_SIM, 'h')
  const tapsIn = (name: string) => {
    const t = HALL.topics.find((x) => x.name === name)!
    return new Set(sim.taps.filter((x) => x.minute >= t.start && x.minute < t.end).map((x) => x.anonId))
  }
  return {
    code: HALL.code,
    useCase: 'A hall of 180, where only some lost students ever tap.',
    lecture: HALL,
    sim: sim.ids,
    seedTaps: sim.taps,
    seedExplanations: generatedExplanations(
      [
        {
          topic: 'Cross-price elasticity',
          texts: [
            'Tea gets pricier, people buy more coffee: positive number, they are substitutes.',
            'Petrol gets pricier, people buy fewer cars: negative number, they go together.',
          ],
        },
        { topic: 'Tax incidence', texts: ['If buyers cannot easily stop buying, they end up paying most of the tax.'] },
      ],
      sim.ids,
      sim.lostBy,
      tapsIn,
      HALL_SIM.seed + 1,
      'hall',
    ),
    startMinute: 28,
    holdAt: 33,
    msPerMinute: 4000,
    autoStart: true,
  }
}

export const SCENARIOS: Record<string, Scenario> = {
  DB4K: {
    code: DBMS.code,
    useCase: 'A normal lecture of 32.',
    lecture: DBMS,
    sim: ids(31),
    seedTaps: DBMS_TAPS,
    seedExplanations: DBMS_EXPLANATIONS,
    startMinute: 19,
    holdAt: 23,
    msPerMinute: 5000,
    autoStart: true,
  },
  LAB7: {
    code: LAB.code,
    useCase: 'A lab of 12, where one tap must never point at one person.',
    lecture: LAB,
    sim: ids(11),
    seedTaps: LAB_TAPS,
    seedExplanations: LAB_EXPLANATIONS,
    startMinute: 17,
    holdAt: 22,
    msPerMinute: 4000,
    autoStart: true,
  },
  ECO1: hallScenario(),
}

export const DEFAULT_CODE = 'DB4K'

// ---------- Lectures a teacher creates ----------

export interface CustomLecture {
  lecture: Lecture
  simulate: boolean // fill the room with a simulated class
  students: number
}

export function customScenario(c: CustomLecture): Scenario {
  const hardest = c.lecture.topics.slice(1).sort((a, b) => b.end - b.start - (a.end - a.start))[0]
  const cfg: SimConfig = {
    seed: [...c.lecture.code].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7),
    students: c.simulate ? Math.max(0, c.students - 1) : 0,
    participation: 0.5,
    noise: 0.003,
    delay: [0, 2],
    hard: hardest ? { [hardest.name]: 0.35 } : {},
  }
  const sim = simulateClass(c.lecture, cfg, 'c')
  return {
    code: c.lecture.code,
    useCase: 'A lecture you set up.',
    lecture: c.lecture,
    sim: sim.ids,
    seedTaps: sim.taps,
    seedExplanations: [],
    startMinute: 0,
    msPerMinute: c.simulate ? 4000 : 60000,
  }
}
