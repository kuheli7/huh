import { BookOpen, Gauge, Lightbulb, Spline, type LucideIcon } from 'lucide-react'
import type { Reason } from '../lib/lecture'

export const REASON_ICON: Record<Reason, LucideIcon> = {
  fast: Gauge,
  example: Lightbulb,
  word: BookOpen,
  track: Spline,
}
