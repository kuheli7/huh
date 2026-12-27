import { Art, Logo, ThemeToggle } from '../components/ui'
import data from '../data/evaluation.json'
import './evaluation.css'

const { config, overall, bySize, predictions } = data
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

function Results() {
  return (
    <section className="card evaluation-results" aria-labelledby="evaluation-results">
      <h2 id="evaluation-results">Alerts by class size</h2>
      <p className="muted">Recall is the share of hard topics with an alert. False alerts start outside hard topics.</p>
      <table>
        <caption className="sr-only">Alert rules by class size</caption>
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
            <th scope="col">huh?</th>
            <th scope="col">{fixedRule}</th>
            <th scope="col">huh?</th>
            <th scope="col">{fixedRule}</th>
          </tr>
        </thead>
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
            {hall && (
              <p className="quote">
                With {hall.students} students and {percent.format(hall.participation)} participation, we predicted at least {percent.format(predictions.hall.minRecall)} recall. We saw {percent.format(hall.detector.recall)}.
              </p>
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
