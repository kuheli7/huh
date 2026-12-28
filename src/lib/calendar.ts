import { daysBetween, reviewDays, type Lecture } from './lecture'

export function remainingDays(lecture: Lecture, day: number, nextDue: number | null) {
  if (nextDue === null) return []
  const exam = daysBetween(lecture.date, lecture.examDate)
  // A fuzzy review can replace the next scheduled date with an earlier retry.
  return [...new Set([nextDue, ...reviewDays(lecture)])]
    .filter((d) => d >= day && d >= nextDue && d < exam)
    .sort((a, b) => a - b)
}

function escapeText(value: string) {
  return value.replace(/[\\,;]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')
}

// iCalendar folds at 75 octets, including the continuation space.
function fold(line: string) {
  const encoder = new TextEncoder()
  let bytes = 0
  let out = ''
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > 75) {
      out += '\r\n '
      bytes = 1
    }
    out += char
    bytes += size
  }
  return out
}

export function practiceCalendar(lecture: Lecture, topic: string, days: number[], link: string, now: Date) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const date = (day: number) => new Date(Date.parse(lecture.date) + day * 86_400_000)
    .toISOString().slice(0, 10).replaceAll('-', '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Huh//Practice//EN']
  for (const day of days) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${lecture.code}-${date(0)}-${date(day)}-${encodeURIComponent(topic)}@huh`,
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + date(day),
      'DTEND;VALUE=DATE:' + date(day + 1),
      'SUMMARY:Huh: practise ' + escapeText(topic),
      'DESCRIPTION:' + escapeText(link),
      'URL:' + link,
      'END:VEVENT',
    )
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}
