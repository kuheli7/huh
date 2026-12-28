// The demo classes. All students, taps, explanations and answers here are made up.
import { questionsFor, type Attempt, type Check, type Explanation, type Lecture, type Reason, type Tap } from './lecture'
import { rng, simulateClass, type SimConfig } from './sim'

// Earlier classes are private examples, separate from this room's taps and results.
export interface EarlierMoment {
  readonly date: string
  readonly topic: string
  readonly reason: Reason
  readonly idea: string
  readonly explanations: readonly Readonly<{ text: string; checked: boolean }>[]
  readonly check: Check
  readonly answered: boolean
}

export interface Scenario {
  code: string
  useCase: string // one line: where this kind of class happens
  purpose?: string
  lecture: Lecture
  sim: string[] // simulated student ids; the real visitors who join come on top
  seedTaps: Tap[]
  seedExplanations: Explanation[]
  seedAttempts?: Attempt[]
  earlierMoments?: readonly EarlierMoment[]
  startMinute: number // where the demo clock starts
  holdAt?: number // the demo waits here until a real student taps
  msPerMinute: number
  autoStart?: boolean // demo classes start when the first real student joins
  verifiesLater?: string // the explanation this demo's teacher verifies before practice is due, if the visitor didn't
  board?: Board // what the demo's teacher has on the board when it waits for a tap
}

/** The example that loses people. It belongs to the made-up lecture, not to Huh, which never needs the slides. */
export interface Board {
  columns: string[]
  rows: string[][]
  marks: [row: number, column: number][]
  question: string
}

const ids = (n: number, prefix = 's') => Array.from({ length: n }, (_, i) => `${prefix}${String(i + 1).padStart(2, '0')}`)

function taps(rows: [string, number, Reason?][], prefix: string): Tap[] {
  return rows.map(([anonId, minute, reason], i) => ({ id: `${prefix}-${i}`, anonId, minute, reason }))
}

function demoAttempts(lecture: Lecture, taps: Tap[], seed: number, suggestions: Explanation[] = []): Attempt[] {
  const random = rng(seed)
  const attempts: Attempt[] = []
  for (const { name: topic, start, end, check: questions } of lecture.topics) {
    // Each simulated student comes back on just one day, so gets the first question.
    const [own] = questionsFor(questions)
    // Without a question from the teacher, they get the one a classmate suggested.
    const from = own ? undefined : suggestions.find((e) => e.topic === topic && e.check)
    const check = own ?? from?.check
    if (!check) continue
    const source = from && { source: from.id }
    const lost = new Set(taps.filter((t) => t.minute >= start && t.minute < end).map((t) => t.anonId))
    // Randomise who gets each outcome, with stable proportions even in the small lab.
    const students = [...lost].map((anonId) => ({ anonId, rank: random() })).sort((a, b) => a.rank - b.rank)
    const wrong = Math.round(students.length * 0.3)
    students.forEach(({ anonId }, i) => {
      const day = i % 4 === 3 ? 21 : 3
      const correct = i >= wrong
      const choice = correct ? check.answer : (check.answer + 1 + Math.floor(random() * (check.options.length - 1))) % check.options.length
      attempts.push({ anonId, topic, day, attempt: 1, choice, correct, ...source })
      if (i < Math.round(wrong / 3)) {
        attempts.push({ anonId, topic, day, attempt: 2, choice: check.answer, correct: true, ...source })
      }
    })
  }
  return attempts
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
    {
      name: 'Why normalise', start: 0, end: 8, slide: 'The same fact stored twice drifts out of sync.',
      check: {
        question: 'A shop copies the customer\'s phone number onto every order row. A customer changes their number and only the newest order is updated. What goes wrong?',
        options: ['The orders now disagree about the number', 'The old orders are deleted', 'Nothing: every row updates together'],
        answer: 0,
        why: [
          'Right. The same fact is stored many times, and the copies drift apart.',
          'Nothing deletes them. They keep the old number, which is the problem.',
          'Each row is its own copy, so changing one leaves the others behind.',
        ],
      },
    },
    {
      name: 'Functional dependencies', start: 8, end: 16, slide: 'If you know X, you always know Y.',
      check: {
        question: 'In a students table, roll_no determines name. Two rows both have roll_no 17. What must be true?',
        options: ['Both rows have the same name', 'The rows must have different names', 'Nothing can be said about the names'],
        answer: 0,
        why: [
          'Right. If roll_no determines name, the same roll_no always gives the same name.',
          'That breaks the dependency: one roll_no would give two names.',
          'The dependency says exactly this: same roll_no, same name.',
        ],
      },
    },
    {
      name: '1NF', start: 16, end: 20, slide: 'Every cell holds one value.',
      check: {
        question: 'A contacts table stores "98450 11111, 99001 22222" in one phone cell. What does 1NF ask for?',
        options: ['One phone number per row, or a separate phones table', 'Sorting the numbers inside the cell', 'A longer phone column'],
        answer: 0,
        why: [
          'Right. Each cell holds one value, so each number gets its own row.',
          'Sorted or not, the cell still holds two values.',
          'A longer column still crams two values into one cell.',
        ],
      },
    },
    {
      // No question from the teacher here: a classmate suggests one with their explanation.
      name: 'Partial dependency', start: 20, end: 30, slide: 'A non-key column depends on only part of a composite key.',
    },
    {
      name: 'Transitive dependency', start: 30, end: 42, slide: 'A non-key column depends on another non-key column.',
      check: {
        question: 'Each parcel has a tracking ID and goes to one depot. Each depot has one address. What should move out of the parcel table?',
        options: ['Depot address', 'Tracking ID', 'Depot ID'],
        answer: 0,
        why: [
          'The tracking ID gives the depot, which gives its address.',
          'The tracking ID identifies the parcel itself.',
          'The parcel needs its depot ID to link to the right depot.',
        ],
      },
    },
    {
      name: 'BCNF', start: 42, end: 48, slide: 'Every determinant of a non-trivial dependency must be a superkey.',
      check: {
        question: 'A timetable stores room, time and capacity. Each room has one capacity and many time slots. Which dependency breaks BCNF?',
        options: ['Room and time determine capacity', 'Time determines time', 'Room determines capacity'],
        answer: 2,
        why: [
          'Room and time together identify the whole row.',
          'A column determining itself is a trivial dependency.',
          'Room gives capacity but cannot identify a single time slot.',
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
    ['s17', 26, 'example'],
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
  { id: 'db-x1', anonId: 's03', topic: 'Partial dependency', text: "It depends on only part of the key, not the whole key, so it's a partial dependency.", helped: ['s22', 's26'] },
  {
    id: 'db-x2', anonId: 's16', topic: 'Partial dependency',
    text: 'If the key is (roll no, subject), student name only needs roll no.', helped: ['s01', 's06', 's13', 's15', 's18'],
    // The walkthrough asks the teacher to release this picture by pressing Verify.
    media: [{
      id: 'db-marks', kind: 'image', name: 'Marks table', mime: 'image/svg+xml', bytes: 1817,
      src: '/demo/marks-table.svg',
    }],
    check: {
      question: 'An order_items table has the key (order_id, product_id). It also stores product_name and quantity. Which column depends on only part of the key?',
      options: ['quantity', 'product_name', 'None of them'],
      answer: 1,
      why: [
        'Quantity needs both. The same product can be ordered in different amounts on different orders.',
        'Partial. The name depends on product_id alone, whatever order it is in.',
        'One column depends on product_id alone.',
      ],
    },
  },
  { id: 'db-x3', anonId: 's27', topic: 'Partial dependency', text: 'Split the table until every column needs the whole key.', helped: [] },
  { id: 'db-x4', anonId: 's09', topic: 'Transitive dependency', text: 'Roll no gives dept, dept gives HOD. HOD hangs on dept, not on the key.', helped: ['s05'] },
  { id: 'db-x5', anonId: 's04', topic: 'BCNF', text: 'Anything that decides another column must itself be a key.', helped: ['s07', 's19'] },
  { id: 'db-x6', anonId: 's12', topic: 'BCNF', text: 'It is 3NF with no exceptions: every left side of a dependency is a key.', helped: [] },
]

const DBMS_EARLIER: EarlierMoment[] = [
  {
    date: '2026-12-21', topic: 'Candidate keys and superkeys', reason: 'word',
    idea: 'A candidate key is a superkey with no extra columns.',
    explanations: [
      { text: 'Drop a column. Can you still pick out one row? Then the key had an extra column.', checked: true },
      { text: 'A library card number works on its own. Adding the expiry date is overkill.', checked: false },
    ],
    answered: false,
    check: {
      question: 'Each bike has a unique ID. Several bikes share a colour. Which is a candidate key?',
      options: ['Colour', 'Bike ID', 'Bike ID and colour'], answer: 1,
      why: ['Two bikes can both be blue.', 'The ID alone picks out one bike.', 'This is a superkey. Colour is extra.'],
    },
  },
  {
    date: '2026-12-14', topic: 'Weak entities in ER diagrams', reason: 'example',
    idea: 'A weak entity needs its owner’s key to identify it.',
    explanations: [
      { text: 'Room 12 can exist in two hostels. Add the hostel ID and you know exactly which room to visit.', checked: true },
    ],
    answered: true,
    check: {
      question: 'Seat numbers repeat across buses. What identifies one seat in the fleet?',
      options: ['Seat number', 'Bus ID', 'Bus ID and seat number'], answer: 2,
      why: ['Several buses have a seat 4.', 'One bus has many seats.', 'The bus is the owner. Its ID makes the seat number unique.'],
    },
  },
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
        question: 'Two jobs share four printers. Each holds one and may need three in total. Job A asks for both free printers. What should the banker do?',
        options: ['Make A wait', 'Grant both to A', 'Declare a deadlock'],
        answer: 1,
        why: [
          'A can finish immediately with three printers.',
          'A can finish and release all three, leaving enough for B.',
          'A can finish first, so the jobs are not deadlocked.',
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

const LAB_EARLIER: EarlierMoment[] = [
  {
    date: '2026-12-21', topic: 'Round-robin scheduling', reason: 'track',
    idea: 'At the end of its time slice, an unfinished job goes to the back of the ready queue.',
    explanations: [
      { text: 'Draw the queue on paper. After each turn, cross out the first job and write it at the end if it still has work.', checked: true },
    ],
    answered: false,
    check: {
      question: 'Jobs A, B and C are ready in that order. A uses its full slice and needs more time. Who runs next?',
      options: ['A', 'B', 'C'], answer: 1,
      why: ['A goes to the back.', 'B is now first in the queue.', 'C is still behind B.'],
    },
  },
  {
    date: '2026-12-14', topic: 'First come, first served', reason: 'fast',
    idea: 'Jobs run in arrival order. Each keeps the CPU until it finishes or blocks.',
    explanations: [
      { text: 'A short job can spend ages waiting behind a long one, like a one-item shopper behind a full trolley.', checked: true },
    ],
    answered: true,
    check: {
      question: 'A starts at 0 ms and runs for 8 ms without stopping. B arrives at 2 ms. How long does B wait?',
      options: ['6 ms', '8 ms', '2 ms'], answer: 0,
      why: ['B waits from 2 to 8 ms.', 'B missed the first 2 ms.', 'That is when B arrived.'],
    },
  },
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
        question: 'A 10% rise in train fares cuts demand for station parking by 5%. What is the cross-price elasticity of parking demand?',
        options: ['−2', '+0.5', '−0.5'],
        answer: 2,
        why: [
          'This divides the fare change by the demand change.',
          'Demand falls as fares rise, so the sign is negative.',
          'Dividing −5% by 10% gives −0.5.',
        ],
      },
    },
    {
      name: 'Tax incidence', start: 40, end: 50, slide: 'Whoever is less elastic pays more of the tax.',
      check: {
        question: 'In a competitive market, a 1% price rise cuts demand by 0.2% and raises supply by 2%. Sellers remit a small tax per unit. Who bears more?',
        options: ['Buyers', 'Sellers', 'Both equally'],
        answer: 0,
        why: [
          'Buyers adjust less to price changes, so they bear more.',
          'Sending the tax to the government does not determine who bears it.',
          'The two sides respond by different amounts to the same price change.',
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
    purpose: 'Most lost students never tap',
    useCase: 'A hall of 180, where only some lost students ever tap.',
    lecture: HALL,
    earlierMoments: [
      {
        date: '2026-12-21', topic: 'Shifts in demand', reason: 'example',
        idea: 'Demand shifts when buyers want a different quantity at the same price.',
        explanations: [
          { text: 'Hold the price of umbrellas fixed. If rain makes more people want one, the whole curve moves right.', checked: true },
        ],
        answered: false,
        check: {
          question: 'A new hostel opens. Students buy more meals at every canteen price. What happens to demand?',
          options: ['It shifts left', 'It stays on the same curve', 'It shifts right'], answer: 2,
          why: ['Left would mean fewer meals.', 'Only a change in meal price moves buyers along the curve.', 'More buyers want meals at every price.'],
        },
      },
      {
        date: '2026-12-14', topic: 'Market demand', reason: 'track',
        idea: 'At a given price, add up the quantities each buyer wants.',
        explanations: [
          { text: 'Read across one price row in the table. Add the cups people want at that price.', checked: true },
        ],
        answered: true,
        check: {
          question: 'At ₹20 a cup, the only two buyers want 2 cups and 3 cups. How many cups are demanded?',
          options: ['2.5', '5', '6'], answer: 1,
          why: ['This is the average per buyer.', 'Together they want 2 + 3 cups.', 'Add the quantities instead of multiplying.'],
        },
      },
    ],
    sim: sim.ids,
    seedTaps: sim.taps,
    seedAttempts: demoAttempts(HALL, sim.taps, HALL_SIM.seed + 2),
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
    board: {
      columns: ['drink', 'price', 'sales'],
      rows: [['Tea', '+10%', '−8%'], ['Coffee', 'no change', '+5%']],
      marks: [[1, 2]],
      question: 'Only tea got dearer. Why does coffee sell more?',
    },
    startMinute: 30, // a short run-up, so the clock visibly moves before the class waits for you
    holdAt: 33,
    msPerMinute: 5000,
    autoStart: true,
  }
}

// A quiet room has classmates but no planted taps or attempts.
export const QUIET_CODE = 'CALM'

export const SCENARIOS: Record<string, Scenario> = {
  DB4K: {
    code: DBMS.code,
    purpose: 'See an alert fire',
    useCase: 'A normal lecture of 32.',
    lecture: DBMS,
    earlierMoments: DBMS_EARLIER,
    sim: ids(31),
    seedTaps: DBMS_TAPS,
    seedAttempts: demoAttempts(DBMS, DBMS_TAPS, 402, DBMS_EXPLANATIONS),
    seedExplanations: DBMS_EXPLANATIONS,
    verifiesLater: 'db-x2',
    board: {
      columns: ['roll no', 'subject', 'marks', 'name'],
      rows: [['17', 'Maths', '84', 'Mira'], ['17', 'History', '92', 'Mira']],
      marks: [[0, 3], [1, 3]],
      question: "The subject changes. Why doesn't the name?",
    },
    startMinute: 20, // a short run-up, so the clock visibly moves before the class waits for you
    holdAt: 23,
    msPerMinute: 5000,
    autoStart: true,
  },
  LAB7: {
    code: LAB.code,
    purpose: 'A small room stays private',
    useCase: 'A lab of 12, where one tap must never point at one person.',
    lecture: LAB,
    earlierMoments: LAB_EARLIER,
    sim: ids(11),
    seedTaps: LAB_TAPS,
    seedAttempts: demoAttempts(LAB, LAB_TAPS, 7),
    seedExplanations: LAB_EXPLANATIONS,
    board: {
      columns: ['job', 'has', 'may still need'],
      rows: [['A', '3', '4'], ['B', '2', '2']],
      marks: [[0, 2]],
      question: 'Two are free and A asks for two. Why say no?',
    },
    startMinute: 19, // a short run-up, so the clock visibly moves before the class waits for you
    holdAt: 22,
    msPerMinute: 5000,
    autoStart: true,
  },
  ECO1: hallScenario(),
  [QUIET_CODE]: {
    code: QUIET_CODE,
    purpose: 'No alert, your moment is still saved',
    useCase: 'A class of 30. Only you tap.',
    lecture: demoLecture({
      code: QUIET_CODE, course: 'Statistics', title: 'Averages', room: 'Room 12',
      startHour: 11, length: 30, date: '2026-12-28', examDate: '2027-01-22',
      topics: [
        { name: 'Mean', start: 0, end: 10, slide: 'Add the values and divide by how many there are.' },
        {
          name: 'Median', start: 10, end: 20, slide: 'Sort the values and take the middle one. If there are two middle values, take their mean.',
        },
        { name: 'Mode', start: 20, end: 30, slide: 'The mode is the value that appears most often.' },
      ],
    }),
    earlierMoments: [
      {
        date: '2026-12-21', topic: 'Population variance', reason: 'fast',
        idea: 'Variance is the average squared distance from the population mean.',
        explanations: [
          { text: 'Square the gaps first. A gap of −2 and a gap of +2 each contribute 4, so they can’t cancel out.', checked: true },
        ],
        answered: false,
        check: {
          question: 'A lab has just two samples, weighing 3 g and 7 g. Their mean is 5 g. What is the population variance?',
          options: ['4 g²', '0 g²', '8 g²'], answer: 0,
          why: ['The squared gaps are 4 and 4. Their average is 4.', 'Only the signed gaps cancel.', '8 is the sum. Divide by two samples.'],
        },
      },
      {
        date: '2026-12-14', topic: 'Range and spread', reason: 'word',
        idea: 'The range is the largest value minus the smallest.',
        explanations: [
          { text: 'Mark the two ends on a number line. The distance between them is the range.', checked: true },
        ],
        answered: true,
        check: {
          question: 'Three trips took 12, 19 and 15 minutes. What is the range?',
          options: ['3 minutes', '19 minutes', '7 minutes'], answer: 2,
          why: ['15 is in the middle.', '19 is the longest trip.', 'The longest minus the shortest is 19 − 12.'],
        },
      },
    ],
    sim: ids(29),
    seedTaps: [],
    seedExplanations: [{
      id: 'calm-x1', anonId: 's02', topic: 'Median', helped: [],
      text: 'I line the numbers up from smallest to largest, then cross one off each end until just one or two are left. If two remain, I average them.',
      check: {
        question: 'Four buses arrive 8, 2, 20 and 4 minutes late. What is the median delay?',
        options: ['4 minutes', '6 minutes', '8.5 minutes'], answer: 1,
        why: [
          '4 is the lower of the two middle delays.',
          'In order the delays are 2, 4, 8, 20. The middle pair averages to 6.',
          'Adding all four delays and dividing by four gives the mean.',
        ],
      },
    }],
    board: {
      columns: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      rows: [['9 min', '8 min', '40 min', '5 min', '12 min']],
      marks: [[0, 0]],
      question: 'One trip took 40 minutes. Why is the median still 9?',
    },
    startMinute: 11, // a short run-up, so the clock visibly moves before the class waits for you
    holdAt: 14,
    msPerMinute: 5000,
    autoStart: true,
  },
}

export const ALERT_DEMOS = [SCENARIOS.DB4K, SCENARIOS.LAB7, SCENARIOS.ECO1]
export const DEFAULT_CODE = 'DB4K'

// ---------- Lectures a teacher creates ----------

export interface CustomLecture {
  lecture: Lecture
  simulate: boolean // fill the room with a simulated class
  students: number
  setAt?: number // when the start time was filled in; pressing Start later moves it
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
    msPerMinute: c.simulate ? 5000 : 60000,
  }
}
