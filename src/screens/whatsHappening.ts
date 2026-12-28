import type { StudentView, TeacherView } from '../lib/engine'
import { clockLabel, shownCount } from '../lib/lecture'

export function whatsHappening(student: StudentView | null, teacher: TeacherView | null, phonePath: string, phoneTopic?: string | null) {
  if (!student || !teacher) return { student: 'Connecting to class…', teacher: 'Loading the room…' }
  const { size, lostLabel, suggestion, recovery, ackMinutes } = teacher
  const { lastTap, topic, moments, day } = student
  const count = lostLabel === 'A few' ? 'A few lost' : `${lostLabel} of ${shownCount(size).toLowerCase()} lost`

  if (!student.isJoined) {
    return { student: `Class code ${student.code} is ready.`, teacher: `${shownCount(size)} in class.` }
  }

  if (student.over) {
    const moment = moments.find((m) => m.due && m.topic.name === phoneTopic) ?? moments.find((m) => m.due) ?? moments[0]
    const row = [...teacher.revisit, ...teacher.quiet].find((r) => r.topic.name === moment?.topic.name)
    const quiet = teacher.quiet.map((r) => r.topic.name)
    const summary = !teacher.revisit.length && quiet.length
      ? `No alert, but a classmate explained ${quiet.join(' and ')}.`
      : teacher.revisit.length
      ? `${teacher.revisit.length} ${teacher.revisit.length === 1 ? 'topic' : 'topics'} to revisit.`
      : 'No topics to revisit.'
    const results = row && row.answeredLabel !== '0'
      ? `Right first time: ${row.firstCorrectLabel.toLowerCase()} of ${row.answeredLabel === 'A few' ? '' : 'the '}${row.answeredLabel.toLowerCase()} who answered.`
      : summary
    if (day >= student.examDay) {
      return { student: `Exam day, ${student.fuzzy} still fuzzy.`, teacher: results }
    }
    if (moment?.due) {
      const task = moment.check ? 'Practice question' : 'Quick recall'
      return {
        student: phonePath === '/review' ? `${task} on ${moment.topic.name}.` : `${task} due in My moments.`,
        teacher: results,
      }
    }
    if (moment?.checks) return { student: 'Review saved in My moments.', teacher: results }
    return {
      student: moments.length ? `${moments.length} saved ${moments.length === 1 ? 'moment' : 'moments'} in My moments.` : 'No saved moments.',
      teacher: summary,
    }
  }

  const ack = ackMinutes.at(-1)
  if (recovery && ack !== undefined && ack === teacher.minute) {
    return {
      student: student.acked ? 'The teacher is going over it again.' : `${topic.name} is live.`,
      teacher: `Checking back with ${recovery.askedLabel === 'A few' ? '' : 'the '}${recovery.askedLabel.toLowerCase()} who tapped in the last 6 minutes.`,
    }
  }
  if (recovery && (student.askBetter || teacher.acked)) {
    return {
      student: student.askBetter ? 'Better now?' : 'The class continues.',
      teacher: `${recovery.betterLabel} clearer, ${recovery.stillLabel.toLowerCase()} still lost.`,
    }
  }

  const saved = lastTap && student.coolingDown && `Saved at ${clockLabel(student.lecture, lastTap.minute)}, ${lastTap.topic}.${
    lastTap.private ? ' Only you see it.' : lastTap.skipped ? ' The demo skipped ahead to it.' : ''}`
  const current = student.running ? `Now learning ${topic.name}.` : `Paused at ${topic.name}.`
  return {
    student: student.holding ? `“I’m lost” button for ${topic.name}.` : saved || current,
    teacher: teacher.alert && suggestion
      ? `${count}. Alert: ${suggestion[0].toLowerCase()}${suggestion.slice(1)}`
      : `${count}. No alert.`,
  }
}
