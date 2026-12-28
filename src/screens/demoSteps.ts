import type { Command, TeacherView } from '../lib/engine'
import { daysBetween } from '../lib/lecture'

type Step = {
  label: string
  reached: boolean
  command: Extract<Command, { type: 'clock' | 'day' }>
}

export function demoSteps({ code, lecture, minute, over, day, holdAt }: TeacherView) {
  const exam = daysBetween(lecture.date, lecture.examDate)
  const tail: Step[] = [
    { label: 'After class', reached: over, command: { type: 'clock', code, action: 'end' } },
    { label: '3 weeks later', reached: day >= 21, command: { type: 'day', code, day: 21 } },
    { label: 'Exam', reached: day >= exam, command: { type: 'day', code, day: exam } },
  ]
  const topic = lecture.topics.find((t) => t.start > minute)
  let next: Step | undefined
  if (holdAt !== null && minute < holdAt) {
    next = { label: 'Your turn', reached: false, command: { type: 'clock', code, action: 'seek', minute: holdAt } }
  } else if (topic) {
    next = { label: topic.name, reached: false, command: { type: 'clock', code, action: 'seek', minute: topic.start } }
  } else if (!over) {
    next = { ...tail[0], label: 'End class' }
  } else if (day < exam) {
    next = day < 21 && exam > 21 ? tail[1] : tail[2]
  }
  return { next, tail }
}

/** Playback speeds offered for a demo class, in ms per lecture minute. */
export const SPEEDS = [5000, 2000, 1000, 500]
