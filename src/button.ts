import { sound } from './sound'

export function wireSwitch(button: HTMLButtonElement, change: (lit: boolean) => void) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let lit = false,
    position = 0,
    velocity = 0,
    goal = 0,
    last = 0,
    frame = 0
  let held: number | null = null
  function advance(now: number) {
    // Underdamped spring, analytically integrated with continuity on reversal.
    const t = Math.max(0, (now - last) / 1000)
    last = now
    const x = position - goal
    const drag = goal === 0 ? 23 : 33
    const w = goal === 0 ? 26 : 28
    const c = Math.cos(w * t),
      s = Math.sin(w * t),
      d = Math.exp(-drag * t)
    position = goal + d * (x * c + ((velocity + drag * x) * s) / w)
    velocity = d * (velocity * c - ((drag * velocity + (drag * drag + w * w) * x) * s) / w)
    if (reduced.matches || (Math.abs(position - goal) < 0.001 && Math.abs(velocity) < 0.045)) {
      position = goal
      velocity = frame = 0
    } else frame = requestAnimationFrame(advance)
    button.style.setProperty('--press', String(position))
  }
  function move(target: number) {
    goal = target
    if (!frame) {
      last = performance.now()
      advance(last)
    }
  }
  button.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    sound.unlock()
    held = e.pointerId
    move(1.12)
  }
  function release(e: PointerEvent) {
    if (e.pointerId !== held) return
    held = null
    move(Number(lit))
  }
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
  button.onkeydown = (e) => {
    if (e.key === ' ' && !e.repeat) move(1.12)
  }
  button.onblur = () => {
    held = null
    move(Number(lit))
  }
  button.onclick = () => {
    lit = !lit
    sound.unlock()
    sound.light(lit)
    move(Number(lit))
    button.setAttribute('aria-checked', String(lit))
    button.title = lit ? 'Turn off the light' : 'Turn on the light'
    change(lit)
  }
}
