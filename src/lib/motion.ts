import { flushSync } from 'react-dom'

export const ease = 'cubic-bezier(.22,.78,.22,1)'
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const steps = ['/', '/join', '/class', '/explain', '/moments', '/review']
export function goesBack(from: string, to: string) {
  return steps.indexOf(to.split('?')[0]) < steps.indexOf(from.split('?')[0])
}

// Snapshot only the matching pieces. Give each group its final size throughout
// and invert the move with a transform instead of tweening width and height.
const shared = {
  signal: '.bell-wrap .bell, .saved-band .badge',
  topic: '.in-class .topic, .saved-band .muted',
  moment: '.moment.next-check, .review',
  heading: '.moment.next-check .h3, .review .h3',
}

// A laptop and a phone can each hide a copy of the same piece. Move only the one on screen.
function visibleBox(selector: string) {
  return [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect()).find((box) => box.width && box.height)
}

let active: ViewTransition | undefined

export function changeView(update: () => void, back = false) {
  if (!document.startViewTransition || reducedMotion()) {
    update()
    return
  }
  const root = document.documentElement
  const pieces = Object.entries(shared).map(([name, selector]) => ({
    name, selector, before: visibleBox(selector),
  }))
  root.dataset.direction = back ? 'back' : 'forward'
  const transition = document.startViewTransition(() => {
    flushSync(update)
    for (const { name, selector, before } of pieces) {
      const after = visibleBox(selector)
      root.toggleAttribute(`data-move-${name}`, !!(before && after))
      if (!before || !after) continue
      const move = `translate(${before.x}px, ${before.y}px) scale(${before.width / after.width}, ${before.height / after.height})`
      root.style.setProperty(`--from-${name}`, move)
    }
  })
  active = transition
  // Rapid navigation may skip a snapshot. The update still runs.
  transition.ready.catch(() => {})
  void transition.finished.then(() => {
    if (active !== transition) return
    active = undefined
    delete root.dataset.direction
    for (const { name } of pieces) {
      root.style.removeProperty(`--from-${name}`)
      root.removeAttribute(`data-move-${name}`)
    }
  })
}

// React ref callback. Stop breathing offscreen and in background tabs.
export function watchArt(image: HTMLImageElement | null) {
  if (!image || !window.IntersectionObserver) return
  let visible = false
  const sync = () => image.toggleAttribute('data-breathe', visible && !document.hidden)
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  })
  observer.observe(image)
  document.addEventListener('visibilitychange', sync)
  return () => {
    observer.disconnect()
    document.removeEventListener('visibilitychange', sync)
  }
}

export function pressBell(button: HTMLButtonElement) {
  if (reducedMotion()) return
  // Keep the creature resting on the rim through the deepest part of the press.
  const dome = button.closest('.bell-wrap') ?? button
  dome.animate([
    { transform: 'scale(1)' },
    { transform: 'translateY(4%) scale(.96,.92)', offset: 0.22 },
    { transform: 'translateY(-1%) scale(1.02,1.04)', offset: 0.55 },
    { transform: 'scale(.995,.985)', offset: 0.78 },
    { transform: 'scale(1)' },
  ], { duration: 380, easing: 'ease-in-out' })
  button.querySelector('.bell-ripple')?.animate([
    { transform: 'scale(.95)', opacity: 0.65 },
    { transform: 'scale(1.42)', opacity: 0 },
  ], { duration: 500, easing: ease })
}
