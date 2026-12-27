import { Art, Logo, ThemeToggle } from '../components/ui'
import data from '../data/evaluation.json'
import './evaluation.css'

const { config, overall, bySize, predictions } = data
const { postHoc } = overall
const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 })
const rate = new Intl.NumberFormat('en', { maximumFractionDigits: 4 })
const fixedRule = `${percent.format(config.fixedShare)} rule`
const lowRecall = data.misses.filter(row => row.detector && row.detector.recall < config.minRecall)
const highFalse = data.misses.filter(row => row.detector && row.detector.falsePerLecture > config.maxFalsePerLecture)
const hall = data.bySizeAndParticipation.find(row =>
  row.students === predictions.hall.students && row.participation === predictions.hall.participation,
)

function Recall({ value }: { value: number }) {
  return (
    <td>
      {percent.format(value)}
      <span className="evaluation-track" aria-hidden="true">
        <span style={{ width: `${value * 100}%` }} />
      </span>
    </td>
  )
}

function ComparisonHeader({ first, second }: { first: string; second: string }) {
  return (
    <>
      <colgroup span={1} />
      <colgroup span={2} />
      <colgroup span={2} />
      <thead>
        <tr>
          <th rowSpan={2} scope="col">Class size</th>
          <th colSpan={2} scope="colgroup">Recall</th>
          <th colSpan={2} scope="colgroup">False alerts per lecture</th>
        </tr>
        <tr>
          <th scope="col">{first}</th>
          <th scope="col">{second}</th>
          <th scope="col">{first}</th>
          <th scope="col">{second}</th>
        </tr>
      </thead>
    </>
  )
}

function Results() {
  return (
    <section className="card evaluation-results" aria-labelledby="evaluation-results">
      <h2 id="evaluation-results">Pre-registered results</h2>
      <p className="evaluation-summary">
        huh? caught <strong>{percent.format(overall.detector.recall)}</strong> of hard topics.
        The {fixedRule} caught <strong>{percent.format(overall.fixed.recall)}</strong>.
      </p>
      {hall && (
        <p className="quote">
          The hall prediction {predictions.hall.held ? 'held' : 'failed'}. With {hall.students} students and {percent.format(hall.participation)} participation,
          huh? caught {percent.format(hall.detector.recall)}. We predicted at least {percent.format(predictions.hall.minRecall)}.
        </p>
      )}
      <p className="muted">Recall is the share of hard topics with an alert. False alerts start outside hard topics.</p>
      <table className="evaluation-planned">
        <caption className="sr-only">Alert rules by class size</caption>
        <ComparisonHeader first="huh?" second={fixedRule} />
        <tbody>
          {[...bySize, { students: 'All', ...overall }].map(({ students, detector, fixed }) => (
            <tr key={students}>
              <th scope="row">{students}</th>
              <Recall value={detector.recall} />
              <Recall value={fixed.recall} />
              <td>{rate.format(detector.falsePerLecture)}</td>
              <td>{rate.format(fixed.falsePerLecture)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="evaluation-time">
        <div>
          <h3>Minutes to alert</h3>
          <p className="muted">Average from when confusion began, for topics each rule caught.</p>
        </div>
        <p>huh? <strong>{overall.detector.meanMinutes.toFixed(2)}</strong></p>
        <p>{fixedRule} <strong>{overall.fixed.meanMinutes.toFixed(2)}</strong></p>
      </div>
    </section>
  )
}

function DetectableTopics() {
  return (
    <section className="card evaluation-results evaluation-posthoc" aria-labelledby="evaluation-posthoc">
      <span className="chip">Post-hoc analysis</span>
      <h2 id="evaluation-posthoc">Added after seeing the results</h2>
      <p>
        A hard topic was detectable if at least {config.detector.floor} different students tapped in a {config.window}-minute window ending during it.
        That’s the minimum for any rule with this privacy floor.
      </p>
      <p className="evaluation-summary">
        <strong>{postHoc.detectable.toLocaleString('en')} of {overall.planted.toLocaleString('en')}</strong> hard topics were detectable ({percent.format(postHoc.share)}).
        Of those, huh? caught <strong>{percent.format(postHoc.detector.recall)}</strong> and the {fixedRule} caught <strong>{percent.format(postHoc.fixed.recall)}</strong>.
      </p>
      <p className="quote">
        In {percent.format(postHoc.shareOfMissesBelowFloor)} of detector misses, too few students tapped together to reach that floor, so participation matters most overall.
      </p>
      <p className="muted">Tap chance applies to students who got lost. Recall here covers only topics that met the floor.</p>
      <table>
        <caption className="sr-only">Detectable share and recall by class size and participation</caption>
        <colgroup span={3} />
        <colgroup span={2} />
        <thead>
          <tr>
            <th rowSpan={2} scope="col">Class size</th>
            <th rowSpan={2} scope="col">Tap chance</th>
            <th rowSpan={2} scope="col">Met floor</th>
            <th colSpan={2} scope="colgroup">Recall</th>
          </tr>
          <tr>
            <th scope="col">huh?</th>
            <th scope="col">{fixedRule}</th>
          </tr>
        </thead>
        <tbody>
          {data.bySizeAndParticipation.map(({ students, participation, postHoc: result }) => (
            <tr key={`${students}-${participation}`}>
              <th scope="row">{students}</th>
              <th scope="row">{percent.format(participation)}</th>
              <td>{percent.format(result.share)}</td>
              <Recall value={result.detector.recall} />
              <Recall value={result.fixed.recall} />
            </tr>
          ))}
          <tr>
            <th scope="row" colSpan={2}>All</th>
            <td>{percent.format(postHoc.share)}</td>
            <Recall value={postHoc.detector.recall} />
            <Recall value={postHoc.fixed.recall} />
          </tr>
        </tbody>
      </table>
      {hall && (
        <p>
          In the hall at {percent.format(hall.participation)} participation, {percent.format(hall.postHoc.share)} met the floor.
          The detector still needed at least {Math.ceil(hall.students * config.detector.minShare)} students to tap.
        </p>
      )}
      <p className="muted">
        False alerts per lecture stayed the same at {rate.format(overall.detector.falsePerLecture)} for huh? and {rate.format(overall.fixed.falsePerLecture)} for the {fixedRule}.
      </p>
    </section>
  )
}

function Amendment() {
  const { bySize, lectures, limits, adopted, checks } = data.amendment1
  const small = bySize.find(row => row.students === limits.smallSize)!
  return (
    <section className="card evaluation-results evaluation-amendment" aria-labelledby="evaluation-amendment">
      <h2 id="evaluation-amendment">Amendment 1</h2>
      <p>
        We tested both versions on the same {lectures.toLocaleString('en')} new simulated lectures.
        For classes of up to {small.students}, v2 lowered the minimum from {config.detector.floor} students to {small.floor}.
      </p>
      <p className="quote">
        <strong>{adopted ? 'We adopted v2.' : 'We rejected v2 and kept v1.'}</strong>{' '}
        In classes of {small.students}, recall rose by {small.gainPoints.toFixed(2)} percentage points.
        We required at least {limits.minGainPoints} points.
      </p>
      <table>
        <caption className="sr-only">Holdout results by class size</caption>
        <ComparisonHeader first="v1" second="v2" />
        <tbody>
          {bySize.map(({ students, v1, v2 }) => (
            <tr key={students} className={students === small.students ? 'evaluation-small' : undefined}>
              <th scope="row">{students}</th>
              <Recall value={v1.recall} />
              <Recall value={v2.recall} />
              <td>{rate.format(v1.falsePerLecture)}</td>
              <td>{rate.format(v2.falsePerLecture)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        With {small.students} students, v2 averaged {rate.format(small.v2.falsePerLecture)} false alerts per lecture,
        {' '}{checks.smallFalseAlerts ? 'within' : 'above'} the limit of {limits.maxFalsePerLecture}.
        {' '}Recall stayed the same at every larger size. We allowed a drop of up to {limits.maxDropPoints} points.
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
        <DetectableTopics />
        <Amendment />
        <div className="evaluation-notes">
          <section>
            <h2>Where it misses</h2>
            <p>The detector caught fewer than {percent.format(config.minRecall)} of hard topics in {lowRecall.length} of {data.conditions} conditions.</p>
            <ul className="evaluation-misses">
              {bySize.map(({ students, lectures }) => (
                <li key={students}>
                  {students} students
                  <strong>{lowRecall.filter(row => row.students === students).length} of {lectures / config.seedsPerCondition}</strong>
                </li>
              ))}
            </ul>
            {highFalse.length > 0 && (
              <p>False alerts exceeded {config.maxFalsePerLecture} per lecture in {highFalse.length} conditions.</p>
            )}
          </section>
          <section>
            <h2>What this does not show</h2>
            <ul>
              <li>We simulated students. Real classes may tap differently.</li>
              <li>Any alert during a hard topic counted. For huh?, {overall.detector.early} came before confusion began.</li>
              <li>In {overall.emptyPlants} of {overall.planted.toLocaleString('en')} hard topics, nobody got lost. We still counted those topics.</li>
              <li>The next step is a pilot in one course to see if alerts help.</li>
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
