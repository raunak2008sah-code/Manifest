import { clamp, rad, type Layout } from './model'
import { slideAgainst, type Obstacle } from './physics'
import type { Piece } from './piece'
import type { History } from './history'
import { icon } from './icons'
import type { Board } from './boards'
const guide = document.querySelector<HTMLElement>('#guides')!
const box = document.querySelector<HTMLElement>('#selection')!
function rect(p: Piece): Obstacle {
  const i = p.item,
    l = p.layout,
    c = Math.abs(Math.cos(rad(i.angle))),
    s = Math.abs(Math.sin(rad(i.angle))),
    k = l.scale(i)
  return {
    ...l.center(i),
    width: k * (i.width * c + i.height * s),
    height: k * (i.width * s + i.height * c),
  }
}
export function bounds(list: Piece[]) {
  const boxes = list.map(rect)
  const x = Math.min(...boxes.map((b) => b.x - b.width / 2)),
    y = Math.min(...boxes.map((b) => b.y - b.height / 2))
  return {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width / 2)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height / 2)) - y,
  }
}
type Target = { x: number; y: number }
export function alignSet(
  list: Piece[],
  axis: 'x' | 'y',
  mode: 'center' | 'spread' | 'start' | 'end',
) {
  const l = list[0].layout,
    size = axis === 'x' ? 'width' : 'height'
  const positions = list.map((p) => ({ p, ...rect(p) })).sort((a, b) => a[axis] - b[axis])
  const b = bounds(list)
  for (const [n, item] of positions.entries()) {
    if (mode === 'center') item[axis] = l[size] / 2
    if (mode === 'spread')
      item[axis] =
        positions[0][axis] +
        (n * (positions.at(-1)![axis] - positions[0][axis])) / (positions.length - 1)
    if (mode === 'start') item[axis] = b[axis] + item[size] / 2
    if (mode === 'end') item[axis] = b[axis] + b[size] - item[size] / 2
    l.place(item.p.item, item.x, item.y)
  }
}
function nearest(value: number, targets: number[], grid: number) {
  const candidate = targets.reduce(
    (a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a),
    Infinity,
  )
  if (Math.abs(candidate - value) < 7) return candidate
  const multiple = Math.round(value / grid) * grid
  return Math.abs(multiple - value) < 4 ? multiple : undefined
}
export function moveConstraints(primary: Piece, others: Piece[], board: Board) {
  const l = primary.layout,
    obstacles = others.filter((p) => p.item.pinned && board.solid).map(rect)
  let start = rect(primary)
  const targets = { x: [l.width / 2], y: [l.height / 2] }
  if (board.snap)
    for (const p of others) {
      const b = rect(p)
      for (const axis of ['x', 'y'] as const) {
        const size = axis === 'x' ? 'width' : 'height'
        targets[axis].push(b[axis])
        for (const n of [1, -1])
          targets[axis].push(
            b[axis] + (n * (b[size] - start[size])) / 2,
            b[axis] + (n * (b[size] + start[size])) / 2,
          )
      }
    }
  let last: Target | undefined
  return (point: Target, end: boolean) => {
    const pos = { ...point }
    if (board.snap) {
      guide.replaceChildren()
      for (const axis of ['x', 'y'] as const) {
        const v = nearest(end && last ? last[axis] : pos[axis], targets[axis], l.base * 24)
        if (v !== undefined) {
          pos[axis] = v
          if (!end) {
            const mark = document.createElement('i')
            mark.className = axis
            if (axis === 'x') mark.style.left = v + l.offsetX + 'px'
            else mark.style.top = v + l.offsetY + 'px'
            guide.append(mark)
          }
        }
      }
    }
    last = { ...pos }
    const final = obstacles.length ? slideAgainst(start, pos, obstacles) : pos
    start = { ...start, ...final }
    return l.constrain(primary.item, final.x, final.y)
  }
}
export function hideBounds() {
  guide.replaceChildren()
  box.hidden = true
}
export function showBounds(
  list: Piece[],
  layout: Layout,
  onStart: (e: PointerEvent, mode: string) => void,
) {
  hideBounds()
  if (list.length < 2) return
  const b = bounds(list)
  box.hidden = false
  Object.assign(box.style, {
    left: b.x + layout.offsetX + 'px',
    top: b.y + layout.offsetY + 'px',
    width: b.width + 'px',
    height: b.height + 'px',
  })
  if (!box.childNodes.length) {
    for (const name of ['rotate', 'resize', 'move'] as const) {
      const bt = document.createElement('button')
      bt.className = name
      bt.title = name + ' selection'
      bt.setAttribute('aria-label', bt.title)
      bt.innerHTML = icon(name === 'move' ? 'group' : name)
      box.append(bt)
    }
  }
  box.onpointerdown = (event) => {
    const el = (event.target as Element).closest('button')
    if (el) {
      event.preventDefault()
      onStart(event, el.className)
    }
  }
}
export function transformSet(
  list: Piece[],
  l: Layout,
  history: History,
  event: PointerEvent,
  mode: string,
  done: (saved: boolean) => void,
) {
  const b = bounds(list),
    cx = b.x + b.width / 2,
    cy = b.y + b.height / 2
  const origin = document.querySelector('#surface')!.getBoundingClientRect()
  const start = { x: event.clientX - origin.left - cx, y: event.clientY - origin.top - cy }
  const capture = history.begin(list)
  const items = list.map((p) => ({ p, i: structuredClone(p.item), at: l.center(p.item) }))
  const move = (e: PointerEvent) => {
    const dx = e.clientX - event.clientX,
      dy = e.clientY - event.clientY
    const a =
      mode === 'rotate' ? Math.atan2(start.y + dy, start.x + dx) - Math.atan2(start.y, start.x) : 0
    const c = Math.cos(a),
      s = Math.sin(a)
    const scale =
      mode === 'resize'
        ? clamp(
            Math.hypot(start.x + dx, start.y + dy) / Math.max(1, Math.hypot(start.x, start.y)),
            0.12,
            Math.min(6, l.width / b.width, l.height / b.height),
          )
        : 1
    const mx = mode === 'move' ? clamp(dx, -b.x, l.width - b.width - b.x) : 0,
      my = mode === 'move' ? clamp(dy, -b.y, l.height - b.height - b.y) : 0
    for (const { p, i, at } of items) {
      const x = at.x - cx,
        y = at.y - cy
      p.item.width = i.width * scale
      p.item.height = i.height * scale
      p.item.angle = i.angle + (a * 180) / Math.PI
      if (p.item.type === 'text' || p.item.type === 'note') p.item.fontSize = i.fontSize * scale
      l.place(p.item, cx + mx + scale * (c * x - s * y), cy + my + scale * (s * x + c * y))
      p.render()
    }
  }
  const controller = new AbortController(),
    signal = controller.signal
  const finish = (cancel: boolean) => {
    controller.abort()
    if (cancel)
      for (const { p, i } of items) {
        Object.assign(p.item, i)
        p.render()
      }
    else capture()
    done(!cancel)
  }
  window.addEventListener('pointermove', move, { signal })
  window.addEventListener('pointerup', () => finish(false), { signal })
  window.addEventListener('pointercancel', () => finish(true), { signal })
  window.addEventListener('blur', () => finish(true), { signal })
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') finish(true)
    },
    { signal },
  )
}
