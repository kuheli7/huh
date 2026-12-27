import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { Art, Logo, ThemeToggle } from '../components/ui'
import { daysBetween, type Lecture } from '../lib/lecture'
import { remote } from '../lib/remote'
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
  const [simulate, setSimulate] = useState(true)
  const [errors, setErrors] = useState<Errors>({})
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)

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
    const topics = value('topics').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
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
    if (simulate && (!Number.isInteger(students) || students < 2 || students > 400)) {
      problems.students = 'Enter a class size from 2 to 400.'
    }
    setNote('')
    setErrors(problems)
    const first = Object.keys(problems)[0]
    if (first) {
      const field = form.elements.namedItem(first)
      if (field instanceof HTMLElement) field.focus()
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
      topics: topics.map((name, i) => ({
        name,
        start: Math.round(i * length / topics.length),
        end: Math.round((i + 1) * length / topics.length),
        slide: '',
      })),
    }

    setCreating(true)
    try {
      const result = await dispatch({ type: 'create', code, lecture, simulate, students })
      if (!result.ok) {
        setNote(result.note)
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
          <form
            className="card setup-form"
            noValidate
            onSubmit={submit}
            onChange={(event) => {
              const name = event.target.name as Field
              if (errors[name]) setErrors({ ...errors, [name]: undefined })
              setNote('')
            }}
          >
            <div className="setup-pair">
              <SetupInput name="course" label="Course" required error={errors.course} />
              <SetupInput name="title" label="Lecture title" required error={errors.title} />
            </div>
            <SetupInput name="room" label="Room (optional)" error={errors.room} />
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
              />
              {errors.topics && <p className="setup-error" id="topics-error" role="alert">{errors.topics}</p>}
            </div>
            <div className="setup-simulation">
              <label className="setup-toggle">
                <input type="checkbox" checked={simulate} onChange={(event) => setSimulate(event.target.checked)} />
                Fill the room with a simulated class
              </label>
              <SetupInput
                name="students" label="Class size" type="number" inputMode="numeric"
                min={2} max={400} defaultValue={40} disabled={!simulate} required={simulate}
                error={simulate ? errors.students : undefined}
              />
            </div>
            {note && <p className="setup-error" role="alert">{note}</p>}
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
