import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { Art, Logo, ThemeToggle } from '../components/ui'
import { editTopics, type Draft } from '../lib/drafts'
import { EXAMPLE } from '../lib/example'
import { ASIDE, NAME_LIMIT, CHECK_LIMITS, MAX_CHECKS, SLIDE_LIMIT, daysBetween, validCheck, validSlide, validTopicName, type Check, type Lecture } from '../lib/lecture'
import { connecting, live, liveAvailable, remote } from '../lib/remote'
import { codeExists, dispatch, go, setMyCode } from '../lib/store'
import './teacher.css'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function lectureCode() {
  let code: string
  do {
    const bytes = crypto.getRandomValues(new Uint8Array(4))
    code = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
    // In server mode codeExists always returns true. The create command checks availability.
  } while (!remote.enabled && codeExists(code))
  return code
}

function localDate(now: Date, days = 0) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`
}

type Field = 'course' | 'title' | 'room' | 'length' | 'examDate' | 'topics' | 'students'
type Errors = Partial<Record<Field, string>>

function TopicQuestion({ check, id, number, error, update }: {
  check: Required<Check>
  id: string
  number: number
  error: boolean
  update: (check?: Required<Check>) => void
}) {
  const [open] = useState(!check.question)
  function change(key: 'options' | 'why', i: number, text: string) {
    update({ ...check, [key]: check[key].map((s, j) => i === j ? text : s) })
  }
  return (
    <details className="setup-question" id={id} open={open}>
      <summary>Question {number}</summary>
      <div className="setup-question-fields">
        <label className="setup-field">
          Question
          <input value={check.question} maxLength={CHECK_LIMITS.question}
            onChange={(e) => update({ ...check, question: e.target.value })} />
        </label>
        {check.options.map((option, i) => (
          <div className="setup-choice" key={i}>
            <div className="setup-pair">
              <label className="setup-field">
                Option {i + 1}
                <input value={option} maxLength={CHECK_LIMITS.option} onChange={(e) => change('options', i, e.target.value)} />
              </label>
              <label className="setup-field">
                Why (optional)
                <input value={check.why[i]} maxLength={CHECK_LIMITS.why} aria-label={`Why for option ${i + 1}`}
                  onChange={(e) => change('why', i, e.target.value)} />
              </label>
            </div>
            <label className="setup-toggle">
              <input type="radio" name={`correct-${id}`} checked={check.answer === i}
                onChange={() => update({ ...check, answer: i })} />
              Option {i + 1} is correct
            </label>
          </div>
        ))}
        {error && <p className="setup-error" role="alert">Use plain text. Enter a question, three different options and one correct answer.</p>}
        <button className="link" type="button" onClick={() => update()}>Remove question</button>
      </div>
    </details>
  )
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  name: Field
  label: string
  error?: string
}

function SetupInput({ name, label, error, ...props }: InputProps) {
  return (
    <div className="setup-field">
      <label htmlFor={name}>{label}</label>
      <input {...props} id={name} name={name} aria-invalid={!!error} aria-describedby={error ? `${name}-error` : undefined} />
      {error && <p className="setup-error" id={`${name}-error`} role="alert">{error}</p>}
    </div>
  )
}

export default function Setup() {
  const [today] = useState(() => new Date())
  const [phones, setPhones] = useState(liveAvailable || live)
  const [fillRoom, setFillRoom] = useState<boolean>()
  // A real class starts empty. Simulated students are there for trying it with one or two phones.
  const simulate = fillRoom ?? !phones
  const [errors, setErrors] = useState<Errors>({})
  const [topics, setTopics] = useState<Draft[]>([])
  // Topics whose line was deleted, in case it is typed again.
  const dropped = useRef(new Map<string, Draft>())
  const [invalidQuestion, setInvalidQuestion] = useState(-1)
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)
  // Demo data is offered while the form is untouched, so it never replaces what a teacher typed.
  const form = useRef<HTMLFormElement>(null)
  const [content, setContent] = useState<'empty' | 'demo' | 'typed'>('empty')

  function toggleDemo() {
    const filling = content === 'empty'
    const { course, title, room, length, topics } = EXAMPLE
    const values = filling
      ? { course, title, room, length, topics: topics.map((t) => t.name).join('\n') }
      : { course: '', title: '', room: '', length: 50, topics: '' }
    for (const [name, value] of Object.entries(values)) {
      (form.current!.elements.namedItem(name) as HTMLInputElement).value = String(value)
    }
    setTopics(filling ? EXAMPLE.topics.map(({ name, slide, question }) => ({ name, slide, questions: [question] })) : [])
    dropped.current.clear()
    // Real phones and simulated students in one count would be confusing, so that stays a separate choice.
    setFillRoom(undefined)
    setErrors({})
    setInvalidQuestion(-1)
    setNote('')
    setContent(filling ? 'demo' : 'empty')
  }

  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 5000)
    return () => clearTimeout(timer)
  }, [note])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creating) return
    const form = event.currentTarget
    const data = new FormData(form)
    const value = (field: Field) => String(data.get(field) ?? '').trim()
    const course = value('course')
    const title = value('title')
    const length = Number(value('length'))
    const examDate = value('examDate')
    const students = simulate ? Number(value('students')) : 40
    const now = new Date()
    const date = localDate(now)

    const problems: Errors = {}
    if (!course) problems.course = 'Enter a course.'
    if (!title) problems.title = 'Enter a lecture title.'
    if (!Number.isInteger(length) || length < 5 || length > 240) problems.length = 'Enter 5 to 240 whole minutes.'
    const examDay = daysBetween(date, examDate)
    if (!Number.isFinite(examDay) || examDay < 4) problems.examDate = 'Choose a date at least 4 days from today.'
    if (topics.length < 2 || topics.length > 12) problems.topics = 'Enter 2 to 12 topics, one per line.'
    else if (new Set(topics.map((t) => t.name)).size !== topics.length) problems.topics = 'Give each topic a different name.'
    else if (topics.some((t) => t.name === ASIDE.name)) problems.topics = `Rename “${ASIDE.name}”. Huh uses that name for questions outside your plan.`
    else if (topics.some((t) => t.name.length > NAME_LIMIT)) problems.topics = `Keep each topic under ${NAME_LIMIT} characters.`
    else if (!topics.every((t) => validTopicName(t.name))) problems.topics = `Huh can’t use the name “${topics.find((t) => !validTopicName(t.name))!.name}”. Add a word to it.`
    else if (topics.length > length) problems.topics = 'Allow at least one minute per topic.'
    if (simulate && (!Number.isInteger(students) || students < 2 || students > 400)) {
      problems.students = 'Enter a class size from 2 to 400.'
    }
    setNote('')
    setErrors(problems)
    const invalid = topics.findIndex((t) => !validSlide(t.slide) || t.questions.some((q) => !validCheck(q)))
    setInvalidQuestion(invalid)
    const first = Object.keys(problems)[0]
    if (first) {
      const field = form.elements.namedItem(first)
      if (field instanceof HTMLElement) field.focus()
      return
    }
    if (invalid !== -1) {
      if (!validSlide(topics[invalid].slide)) {
        form.querySelector<HTMLInputElement>(`#slide-${invalid}`)?.focus()
        return
      }
      const question = topics[invalid].questions.findIndex((q) => !validCheck(q))
      const details = form.querySelector<HTMLDetailsElement>(`#check-${invalid}-${question}`)!
      details.open = true
      details.querySelector('input')?.focus()
      return
    }

    const code = lectureCode()
    const lecture: Lecture = {
      code,
      course,
      title,
      room: value('room'),
      length,
      date,
      examDate,
      startHour: now.getHours(),
      startMin: now.getMinutes(),
      topics: topics.map(({ name, slide, questions }, i) => ({
        name,
        check: questions.length > 1 ? questions : questions[0],
        start: Math.round(i * length / topics.length),
        end: Math.round((i + 1) * length / topics.length),
        slide: slide.trim(),
      })),
    }

    setCreating(true)
    try {
      const send = phones ? remote.send : dispatch
      const result = await send({ type: 'create', code, lecture, simulate, students })
      if (!result.ok) {
        setNote(result.note)
        return
      }
      if (phones && !live) {
        window.location.assign('?live#/teacher?code=' + code)
        return
      }
      setMyCode(code)
      go('/teacher?code=' + code)
    } catch {
      setNote('Could not create the lecture. Try again.')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="summary">
      <header className="t-top wide">
        <Logo />
        <div className="t-bar-right">
          <a className="link" href="#/teacher">Back</a>
          <ThemeToggle />
        </div>
      </header>
      <main className="sum-main">
        <div className="sum-list">
          <h1>Set up a lecture</h1>
          <p className="muted sum-sub">Students join with the code. Nothing asks for a name.</p>
          <div className="setup-start">
            {content !== 'typed' && (
              <button type="button" className="btn ghost small" disabled={creating} onClick={toggleDemo}>
                {content === 'demo' ? 'Clear demo data' : 'Fill in demo data'}
              </button>
            )}
            {content === 'demo' && (
              <button type="submit" form="setup" className="btn small" disabled={creating}>
                {creating ? 'Creating lecture…' : 'Create lecture'}
              </button>
            )}
            {creating && phones && content === 'demo' && <span className="muted" role="status">{connecting}</span>}
            {!creating && (liveAvailable || live) && <a className="link" href={live ? '#/teacher/open' : '?live#/teacher/open'}>Open a class you started</a>}
          </div>
          <form
            id="setup"
            ref={form}
            className="card setup-form"
            noValidate
            onSubmit={submit}
            onChange={(event) => {
              const name = event.target.name as Field
              if (event.target.type !== 'checkbox') setContent('typed')
              if (errors[name]) setErrors({ ...errors, [name]: undefined })
              setNote('')
            }}
          >
            <div className="setup-pair">
              <SetupInput name="course" label="Course" required maxLength={NAME_LIMIT} error={errors.course} />
              <SetupInput name="title" label="Lecture title" required maxLength={NAME_LIMIT} error={errors.title} />
            </div>
            <SetupInput name="room" label="Room (optional)" maxLength={NAME_LIMIT} error={errors.room} />
            <div className="setup-pair">
              <SetupInput
                name="length" label="Length in minutes" type="number" inputMode="numeric"
                min={5} max={240} defaultValue={50} required error={errors.length}
              />
              <SetupInput
                name="examDate" label="Exam date" type="date" min={localDate(today, 4)}
                defaultValue={localDate(today, 25)} required error={errors.examDate}
              />
            </div>
            <div className="setup-field">
              <label htmlFor="topics">Topics <span className="muted">(one per line)</span></label>
              <textarea
                id="topics" name="topics" rows={4} required aria-invalid={!!errors.topics}
                aria-describedby={errors.topics ? 'topics-error' : undefined}
                onChange={(event) => {
                  setTopics(editTopics(topics, event.target.value, dropped.current))
                  setInvalidQuestion(-1)
                }}
              />
              {errors.topics && <p className="setup-error" id="topics-error" role="alert">{errors.topics}</p>}
            </div>
            {topics.slice(0, 12).map((topic, index) => {
              function update(changes: Partial<Draft>) {
                setTopics(topics.map((t, i) => i === index ? { ...t, ...changes } : t))
                if (invalidQuestion === index) setInvalidQuestion(-1)
              }
              const slideError = invalidQuestion === index && !validSlide(topic.slide)
              return (
                <section key={index} className="setup-topic">
                  <h2 className="h3">{topic.name}</h2>
                  <label className="setup-field">
                    Key idea (optional)
                    <input id={`slide-${index}`} value={topic.slide} maxLength={SLIDE_LIMIT} aria-invalid={slideError}
                      onChange={(e) => update({ slide: e.target.value })} />
                  </label>
                  {slideError && <p className="setup-error" role="alert">Use one line of plain text.</p>}
                  {topic.questions.map((q, j) => (
                    <TopicQuestion key={j} check={q} id={`check-${index}-${j}`} number={j + 1}
                      error={invalidQuestion === index && !validCheck(q)}
                      update={(next) => update({ questions: next
                        ? topic.questions.map((old, k) => k === j ? next : old)
                        : topic.questions.filter((_, k) => k !== j) })} />
                  ))}
                  {topic.questions.length < MAX_CHECKS && (
                    <button type="button" className="link" onClick={() => update({
                      questions: [...topic.questions, { question: '', options: ['', '', ''], why: ['', '', ''], answer: -1 }],
                    })}>
                      {topic.questions.length ? 'Add another question' : 'Add a question'}
                    </button>
                  )}
                </section>
              )
            })}
            {liveAvailable && !live && (
              <label className="setup-toggle">
                <input type="checkbox" checked={phones} disabled={creating} onChange={(e) => setPhones(e.target.checked)} />
                Let students join from their own phones
              </label>
            )}
            <div className="setup-simulation">
              <label className="setup-toggle">
                <input type="checkbox" checked={simulate} onChange={(event) => setFillRoom(event.target.checked)} />
                {phones ? 'Add simulated students, to try it out' : 'Fill the room with a simulated class'}
              </label>
              <SetupInput
                name="students" label="Class size" type="number" inputMode="numeric"
                min={2} max={400} defaultValue={40} disabled={!simulate} required={simulate}
                error={simulate ? errors.students : undefined}
              />
            </div>
            {note && <p className="setup-error" role="alert">{note}</p>}
            {creating && phones && content !== 'demo' && <p className="muted" role="status">{connecting}</p>}
            <button className="btn block" type="submit" disabled={creating}>
              {creating ? 'Creating lecture…' : 'Create lecture'}
            </button>
          </form>
        </div>
        <Art name="mascot-teacher" className="sum-art" width={640} height={640} />
      </main>
    </div>
  )
}
