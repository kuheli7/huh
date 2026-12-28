import { Art, Logo, ThemeToggle } from '../components/ui'
import data from '../data/evaluation.json'
import './evaluation.css'

const { config, overall, bySize, predictions, amendment2: stress, timely } = data
const { postHoc } = overall
const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 })
const rate = new Intl.NumberFormat('en', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
const rules = ['detector', 'simple', 'fixed'] as const
const labels = { detector: 'Adaptive', simple: 'Simple', fixed: percent.format(config.fixedShare) }
const lowRecall = data.misses.filter(row => row.detector && row.detector.recall < config.minRecall)
const highFalse = data.misses.filter(row => row.detector && row.detector.falsePerLecture > config.maxFalsePerLecture)
const demo = bySize.find(row => row.students === 32)!
const hall = data.bySizeAndParticipation.find(row =>
  row.students === predictions.hall.students && row.participation === predictions.hall.participation,
)

type Metrics = { recall: number; falsePerLecture: number }
type Comparison = Record<typeof rules[number], Metrics> & { label: string; v2?: Metrics }

function Recall({ value, falseRate, label = 'Recall' }: { value: number; falseRate?: number; label?: string }) {
  return (
    <td>
      <span className="sr-only">{label} </span>{percent.format(value)}
      <span className="evaluation-track" aria-hidden="true">
        <span style={{ width: `${value * 100}%` }} />
      </span>
      {falseRate !== undefined && (
        <span className="muted"><span className="sr-only">False alerts per lecture </span>{rate.format(falseRate)}</span>
      )}
    </td>
  )
}

function ComparisonTable({ caption, first, rows }: { caption: string; first: string; rows: Comparison[] }) {
  return (
    <table>
      <caption>
        <span className="sr-only">{caption}. </span>
        Recall above the bar, false alerts per lecture below.
      </caption>
      <thead>
        <tr>
          <th scope="col">{first}</th>
          {rules.map(rule => <th scope="col" key={rule}>{labels[rule]}</th>)}
          {rows[0].v2 && <th scope="col">v2</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            {rules.map(rule => <Recall key={rule} value={row[rule].recall} falseRate={row[rule].falsePerLecture} />)}
            {row.v2 && <Recall value={row.v2.recall} falseRate={row.v2.falsePerLecture} />}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Results() {
  return (
    <section className="card evaluation-results" aria-labelledby="evaluation-results">
      <h2 id="evaluation-results">How often did we catch a hard topic?</h2>
      <p className="evaluation-summary">
        The adaptive rule in huh? caught <strong>{percent.format(overall.detector.recall)} overall</strong> and{' '}
        <strong>{percent.format(demo.detector.recall)} in classes of {demo.students}</strong>, the demo size.
      </p>
      <p className="quote">
        The simple rule caught more overall ({percent.format(overall.simple.recall)}), with slightly more false alerts.
        The {labels.fixed} rule caught {percent.format(overall.fixed.recall)}.
      </p>
      <p>
        All rules saw the same taps. Simple needs at least {config.simple.floor} students and {percent.format(config.simple.minShare)} of the room
        in {config.window} minutes. Adaptive also needs {config.detector.lift} times the usual count.
        The {labels.fixed} rule needs that share of the room and at least {config.privacyFloor} students.
      </p>
      <p className="muted">
        Recall is the share of planted hard topics with any alert. A false alert starts outside a hard topic.
      </p>
      <ComparisonTable caption="Original lectures by class size" first="Students"
        rows={[...bySize.map(row => ({ ...row, label: String(row.students) })), { ...overall, label: 'All' }]} />
      <div className="evaluation-time">
        <div>
          <h3>Minutes to alert</h3>
          <p className="muted">Average from the start of confusion for topics caught.</p>
        </div>
        {rules.map(rule => <p key={rule}>{labels[rule]} <strong>{overall[rule].meanMinutes.toFixed(2)}</strong></p>)}
      </div>
      {hall && (
        <p className="quote">
          The hall prediction {predictions.hall.held ? 'held' : 'failed'}. With {hall.students} students and {percent.format(hall.participation)} participation,
          adaptive caught {percent.format(hall.detector.recall)} against a target of {percent.format(predictions.hall.minRecall)}.
          Simple caught {percent.format(hall.simple.recall)} and the {labels.fixed} rule caught {percent.format(hall.fixed.recall)}.
        </p>
      )}
      <p className="muted">
        The adaptive and {labels.fixed} rules were pre-specified. We added simple after review.
        The plan and results were committed together, so the git history cannot prove when the predictions were written.
      </p>
    </section>
  )
}

function TimelyAlerts() {
  const room = timely.bySize.find(row => row.students === demo.students)!
  return (
    <section className="card evaluation-results evaluation-posthoc" aria-labelledby="evaluation-timely">
      <span className="chip">Amendment 3 · Post-hoc analysis</span>
      <h2 id="evaluation-timely">Did alerts come in time to help?</h2>
      <p>
        We counted a hard topic only if a new alert began during it, from the start of confusion
        through {timely.maxDelay} minutes later. An alert already running didn’t count.
      </p>
      <p className="quote">
        In classes of {room.students}, adaptive caught {room.detector.caught} of {room.planted.toLocaleString('en')} topics in time.
        Simple caught {room.simple.caught}.
      </p>
      <table>
        <caption>Share of hard topics caught in time in the original run.</caption>
        <thead>
          <tr>
            <th scope="col">Students</th>
            {rules.map(rule => <th key={rule} scope="col">{labels[rule]}</th>)}
          </tr>
        </thead>
        <tbody>
          {[...timely.bySize, { students: 'All', ...timely.overall }].map(row => (
            <tr key={row.students}>
              <th scope="row">{row.students}</th>
              {rules.map(rule => <Recall key={rule} value={row[rule].rate} label="Caught in time" />)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Median delay</th>
            {rules.map(rule => <td key={rule}>{timely.overall[rule].medianMinutes} min</td>)}
          </tr>
        </tfoot>
      </table>
      <p className="muted">Median delay measures time to the first alert across all topics caught, including early and late alerts.</p>
    </section>
  )
}

function StressTest() {
  const { detector, simple, fixed } = stress.overall
  return (
    <section className="card evaluation-results evaluation-posthoc" aria-labelledby="evaluation-stress">
      <span className="chip">Post-hoc stress test</span>
      <h2 id="evaluation-stress">Added after a reviewer's comparison</h2>
      <p>
        In {stress.overall.lectures.toLocaleString('en')} new simulated lectures, lost students had a {percent.format(stress.participation[0])} chance of tapping.
        Noise is the chance per student per minute of tapping for an unrelated reason.
      </p>
      <p className="quote">
        Adapting cut false alerts from {rate.format(simple.falsePerLecture)} to {rate.format(detector.falsePerLecture)} per lecture.
        We still missed our target of fewer than {config.maxFalsePerLecture}.
        Recall fell from {percent.format(simple.recall)} to {percent.format(detector.recall)}.
      </p>
      <ComparisonTable caption="Stress test by noise level" first="Noise"
        rows={[...stress.byNoise.map(row => ({ ...row, label: percent.format(row.noise) })), { ...stress.overall, label: 'All' }]} />
      <p>
        Noise can look like a hit. Alerts came before confusion began on {simple.early.toLocaleString('en')} topics for simple,
        {' '}{detector.early} for adaptive and {fixed.early} for the {labels.fixed} rule.
      </p>
      <details>
        <summary>See each class size</summary>
        <ComparisonTable caption="Stress test by size and noise" first="Size / noise"
          rows={stress.bySizeAndNoise.map(row => ({ ...row, label: `${row.students} / ${percent.format(row.noise)}` }))} />
      </details>
    </section>
  )
}

function DetectableTopics() {
  return (
    <section className="card evaluation-results evaluation-posthoc" aria-labelledby="evaluation-posthoc">
      <span className="chip">Post-hoc analysis</span>
      <h2 id="evaluation-posthoc">Did enough students tap together?</h2>
      <p>
        In the original run, <strong>{postHoc.detectable.toLocaleString('en')} of {overall.planted.toLocaleString('en')}</strong> hard topics
        ({percent.format(postHoc.share)}) reached {config.detector.floor} distinct students in a {config.window}-minute window ending during that topic.
        Both adaptive and simple need at least that many.
      </p>
      <p className="quote">
        {percent.format(postHoc.shareOfMissesBelowFloor)} of adaptive misses fell below this minimum.
        The table counts only topics that reached it.
      </p>
      <table>
        <caption>Recall among topics that met the minimum. Tap chance applies to lost students.</caption>
        <thead>
          <tr>
            <th scope="col">Size / tap chance</th>
            <th scope="col">Met min.</th>
            {rules.map(rule => <th key={rule} scope="col">{labels[rule]}</th>)}
          </tr>
        </thead>
        <tbody>
          {[...data.bySizeAndParticipation.map(row => ({ label: `${row.students} / ${percent.format(row.participation)}`, result: row.postHoc })),
            { label: 'All', result: postHoc }].map(({ label, result }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{percent.format(result.share)}</td>
              {rules.map(rule => <Recall key={rule} value={result[rule].recall} />)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">False alerts still use every original lecture. The {labels.fixed} rule can fire below this minimum in a small lab.</p>
    </section>
  )
}

function Amendment() {
  const { bySize, lectures, limits, adopted } = data.amendment1
  const small = bySize.find(row => row.students === limits.smallSize)!
  return (
    <section className="card evaluation-results evaluation-amendment" aria-labelledby="evaluation-amendment">
      <h2 id="evaluation-amendment">Amendment 1</h2>
      <p>
        For classes of up to {small.students}, v2 lowered the adaptive minimum from {config.detector.floor} students to {small.floor}.
        We tested it on {lectures.toLocaleString('en')} new simulated lectures.
      </p>
      <p className="quote">
        <strong>{adopted ? 'We adopted v2.' : 'We rejected v2.'}</strong>{' '}
        In classes of {small.students}, recall rose by {small.gainPoints.toFixed(2)} percentage points.
        We required {limits.minGainPoints} points to catch an extra hard topic in every {100 / limits.minGainPoints}.
      </p>
      <ComparisonTable caption="Holdout by class size" first="Students"
        rows={bySize.map(row => ({ ...row, detector: row.v1, label: String(row.students) }))} />
      <p className="muted">
        We allowed {limits.maxFalsePerLecture} false alerts per lab to limit needless stops to one every {1 / limits.maxFalsePerLecture} labs.
        Larger classes could lose at most {limits.maxDropPoints} points of recall, or one more missed topic in {100 / limits.maxDropPoints}.
        Both checks passed. These limits were judgment calls.
      </p>
    </section>
  )
}

export default function Evaluation() {
  return (
    <div className="evaluation">
      <header>
        <Logo />
        <nav>
          <a className="link" href="#/">Home</a>
          <ThemeToggle />
        </nav>
      </header>
      <main>
        <div className="evaluation-intro">
          <div>
            <h1>Does the alert fire at the right moments?</h1>
            <p>Demo data from {overall.lectures.toLocaleString('en')} simulated lectures.</p>
          </div>
          <Art name="mascot-book" width={640} height={640} />
        </div>
        <Results />
        <TimelyAlerts />
        <StressTest />
        <DetectableTopics />
        <Amendment />
        <div className="evaluation-notes">
          <section>
            <h2>Where it misses</h2>
            <p>Adaptive caught fewer than {percent.format(config.minRecall)} of hard topics in {lowRecall.length} of {data.conditions} original conditions.</p>
            <ul className="evaluation-misses">
              {bySize.map(({ students, lectures }) => (
                <li key={students}>
                  {students} students
                  <strong>{lowRecall.filter(row => row.students === students).length} of {lectures / config.seedsPerCondition}</strong>
                </li>
              ))}
            </ul>
            <p>
              Below that cutoff, a teacher misses more than {percent.format(1 - config.minRecall)} of chances to pause.
              We set the false alert limit at {config.maxFalsePerLecture} per lecture to avoid more than one needless stop
              every {1 / config.maxFalsePerLecture} classes. Both cutoffs were judgment calls.
              In the original run, {highFalse.length} adaptive conditions exceeded the false alert limit.
            </p>
          </section>
          <section>
            <h2>What this does not show</h2>
            <ul>
              <li>Real students may tap differently. Silence does not mean everyone understands.</li>
              <li>In the original run, {overall.detector.early} adaptive hits came before confusion began.</li>
              <li>We included {overall.emptyPlants} planted topics where nobody got lost.</li>
              <li>The engine adds “Better now?” after the teacher goes over a topic again and application questions for revision. We tested neither feature nor learning gains.</li>
            </ul>
            <a className="link" href="https://github.com/kuheli7/huh/blob/main/docs/evaluation-plan.md">
              Read the evaluation plan
            </a>
          </section>
        </div>
      </main>
    </div>
  )
}
