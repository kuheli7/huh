import {
  Award, BookmarkPlus, Database, KeyRound, Lightbulb, MessageCircleQuestion,
  Presentation, Quote, UserRound, UserRoundCheck, type LucideIcon,
} from 'lucide-react'
import { Art, Logo, ThemeToggle } from '../components/ui'
import './next.css'

type Idea = { icon: LucideIcon; name: string; detail: string }

const help: Idea[] = [
  {
    icon: Lightbulb,
    name: 'What made it click?',
    detail: 'Got it after being lost? Write one line for those still stuck.',
  },
  {
    icon: BookmarkPlus,
    name: 'I got lost here too',
    detail: 'Add a topic to My moments after class.',
  },
  {
    icon: MessageCircleQuestion,
    name: 'Still lost? Ask',
    detail: 'A question without your name, open until the exam.',
  },
  {
    icon: Award,
    name: 'Credit for helping',
    detail: 'Add your name for your teacher only. They decide what it’s worth.',
  },
]

const continuity: Idea[] = [
  {
    icon: Quote,
    name: 'In their words',
    detail: 'Students can choose to share what they wrote, without a name.',
  },
  {
    icon: UserRoundCheck,
    name: 'Teacher login',
    detail: 'Past classes, and the topics that lose students every year.',
  },
  {
    icon: KeyRound,
    name: 'Recovery code',
    detail: 'Move My moments to a new phone. Still no name, no login.',
  },
]

function TestPlan() {
  return (
    <article className="nx-card nx-test">
      <h2>Test it</h2>
      <div className="nx-people">
        <strong>
          <span aria-hidden>
            {Array.from({ length: 5 }, (_, i) => <UserRound key={i} />)}
          </span>
          5 students
        </strong>
        <strong>
          <Presentation className="nx-teacher" aria-hidden />
          1 teacher
        </strong>
      </div>
      <p className="nx-term">
        <strong>Four weeks</strong>in two sections of one course
      </p>
      <div className="nx-weeks" aria-hidden>
        <span /><span /><span /><span />
      </div>
    </article>
  )
}

function Ideas({ title, items }: { title: string; items: Idea[] }) {
  return (
    <article className="nx-card">
      <h2>{title}</h2>
      <ul className="nx-ideas">
        {items.map(({ icon: Icon, name, detail }) => (
          <li key={name}>
            <Icon size={22} aria-hidden />
            <div>
              <h3>{name}</h3>
              <p>{detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </article>
  )
}

export default function Next() {
  return (
    <div className="nx-page">
      <header className="nx-wrap nx-header">
        <div className="nx-top">
          <Logo />
          <ThemeToggle />
        </div>
        <h1>What’s next?</h1>
        <p><strong>Planned.</strong> None of this is built yet.</p>
        <Art className="nx-peek" name="mascot-peek" width={640} height={400} />
      </header>
      <main className="nx-sheet">
        <div className="nx-wrap nx-plans">
          <TestPlan />
          <Ideas title="Help each other" items={help} />
          <Ideas title="Keep it going" items={continuity} />
        </div>
        <section className="nx-wrap nx-needs">
          <h2>What that needs</h2>
          <span><Presentation aria-hidden />Teacher accounts</span>
          <span><Database aria-hidden />A database</span>
        </section>
      </main>
    </div>
  )
}
