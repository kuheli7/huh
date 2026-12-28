import {
  Award, BookmarkPlus, Database, KeyRound, Lightbulb, MessageCircleQuestion,
  Presentation, Quote, UserRound, UserRoundCheck, type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Art, Logo, ThemeToggle } from '../components/ui'
import './next.css'

type Idea = { icon: LucideIcon; name: string; detail: string }

const help: Idea[] = [
  {
    icon: Lightbulb,
    name: 'What made it click?',
    detail: 'You were lost, then it made sense. Tell the others what helped, in one line.',
  },
  {
    icon: BookmarkPlus,
    name: 'I got lost here too',
    detail: 'Didn’t tap in class? Save the topic afterwards.',
  },
  {
    icon: MessageCircleQuestion,
    name: 'Still lost? Ask',
    detail: 'Ask without your name. The question stays open until the exam.',
  },
  {
    icon: Award,
    name: 'Credit for helping',
    detail: 'Want credit? Share your name with your teacher only.',
  },
]

const continuity: Idea[] = [
  {
    icon: Quote,
    name: 'In their words',
    detail: 'Teachers can read what students wrote, if the student agrees.',
  },
  {
    icon: UserRoundCheck,
    name: 'Teacher login',
    detail: 'See past classes, and the topics that confuse students every year.',
  },
  {
    icon: KeyRound,
    name: 'Recovery code',
    detail: 'New phone? A code brings your moments back, with no login.',
  },
]

function Plan({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <article className={`nx-card nx-plan-${n}`}>
      <div className="nx-head">
        <p>Plan {n}</p>
        <h2>{title}</h2>
      </div>
      <div className="nx-body">{children}</div>
    </article>
  )
}

function TestPlan() {
  return (
    <>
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
      <div>
        <p className="nx-term">
          <strong>Four weeks</strong>in two sections of one course
        </p>
        <div className="nx-weeks" aria-hidden>
          <span /><span /><span /><span />
        </div>
      </div>
    </>
  )
}

function Ideas({ items }: { items: Idea[] }) {
  return (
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
          <Plan n={1} title="Test it in real classes"><TestPlan /></Plan>
          <Plan n={2} title="Help each other"><Ideas items={help} /></Plan>
          <Plan n={3} title="Keep it going"><Ideas items={continuity} /></Plan>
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
