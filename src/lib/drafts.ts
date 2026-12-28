import type { Check } from './lecture'

export type Draft = { name: string; slide: string; questions: Required<Check>[] }

const written = (t: Draft) => !!t.slide || t.questions.length > 0

/** The setup form's topics after the teacher edits the list. A key idea and its questions follow
 * their topic when lines move, when one line is reworded, and when a deleted line is typed again. */
export function editTopics(previous: Draft[], text: string, dropped: Map<string, Draft>): Draft[] {
  // Keep one extra row so the form can flag a list beyond the twelve-topic limit.
  const names = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 13)
  const sameCount = previous.length === names.length
  // One new line in place of another is a rewording. More than one is a different list.
  const reworded = sameCount && names.filter((name) => !previous.some((t) => t.name === name)).length === 1
  const next = names.map((name, i) => {
    if (sameCount && names.indexOf(name) !== names.lastIndexOf(name)) return { ...previous[i], name }
    const existing = previous.find((t) => t.name === name)
    if (existing) return existing
    const draft = reworded && !names.includes(previous[i].name) ? { ...previous[i], name } : { name, slide: '', questions: [] }
    return written(draft) ? draft : dropped.get(name) ?? draft
  })
  // Typing a line back in front of another joins the two names for a moment, so remember every name that goes.
  for (const t of previous) if (written(t) && !names.includes(t.name)) dropped.set(t.name, t)
  return next
}
