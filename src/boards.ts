import { clamp, uid, Layout, type Item } from './model'
import { applySurface, surfaces } from './surfaces'
import { sound } from './sound'
import { hex } from './notes'
import { icon } from './icons'

export type Page = { id: string; name: string }
export type Board = {
  id: string
  name: string
  pages: Page[]
  page: string
  material: string
  width: number
  height: number
  pattern: string
  texture: string
  finish: string
  tint: string
  cover: string
  margin: boolean
  edges: boolean
  snap: boolean
  solid: boolean
  shade: boolean
}
const key = 'fabric.workspaces.v1'
export const surface = document.querySelector<HTMLElement>('#surface')!
export const view = document.querySelector<HTMLElement>('#view')!
const pages = document.querySelector<HTMLElement>('#pages')!
const grid = document.querySelector<HTMLElement>('#paper-grid')!
export function newBoard(name: string, material = 'fabric', first = false): Board {
  const id = first ? 'local' : uid()
  return {
    id,
    name,
    material,
    page: id,
    pages: [{ id, name: 'Page 1' }],
    width: 0,
    height: 0,
    pattern: material === 'notebook' ? 'Ruled' : 'Blank',
    texture: 'smooth',
    finish: 'walnut',
    cover: '#70432d',
    tint: '',
    margin: material === 'notebook',
    edges: true,
    shade: true,
    snap: false,
    solid: false,
  }
}
export function cleanBoard(value: Partial<Board>): Board {
  const name = typeof value.name === 'string' ? value.name.slice(0, 70) : 'Untitled'
  const b = newBoard(name, surfaces.find((s) => s.id === value.material)?.id)
  const pages = value.pages?.filter(
    (p) => p && typeof p.id === 'string' && typeof p.name === 'string',
  )
  if (pages?.length) {
    b.pages = pages.map(({ id, name }) => ({ id, name: name.slice(0, 80) }))
    b.page = pages.find((p) => p.id === value.page)?.id ?? pages[0].id
  }
  if (typeof value.id === 'string') b.id = value.id
  if (
    value.width &&
    value.height &&
    Number.isFinite(value.width) &&
    Number.isFinite(value.height)
  ) {
    b.width = clamp(Math.round(value.width), 200, 8192)
    b.height = clamp(Math.round(value.height), 200, 8192)
  }
  if (value.pattern && ['Blank', 'Ruled', 'Grid', 'Dots'].includes(value.pattern))
    b.pattern = value.pattern
  if (value.texture && ['smooth', 'rough', 'linen'].includes(value.texture))
    b.texture = value.texture
  if (value.finish === 'oak') b.finish = 'oak'
  if (hex(value.tint)) b.tint = value.tint
  if (hex(value.cover)) b.cover = value.cover
  for (const prop of ['margin', 'edges', 'shade', 'snap', 'solid'] as const)
    if (typeof value[prop] === 'boolean') b[prop] = value[prop]!
  return b
}
export function pageOf(i: Item) {
  return i.boardId ?? 'local'
}
export function copyBoard(b: Board, name: string) {
  const fresh = cleanBoard(b)
  fresh.id = uid()
  fresh.name = name
  const map = new Map<string, string>()
  for (const pg of fresh.pages) {
    const id = uid()
    map.set(pg.id, id)
    pg.id = id
  }
  fresh.page = map.get(b.page) ?? fresh.pages[0].id
  return { fresh, map }
}
export class Boards {
  list: Board[] = [newBoard('My board', 'fabric', true)]
  active = 'local'
  scale = 1
  dx = 0
  dy = 0
  private warning = false
  get current() {
    return this.list.find((b) => b.id === this.active) ?? this.list[0]
  }
  get page() {
    return this.current.page
  }
  constructor(
    readonly layout: Layout,
    private report: (message: string) => void,
  ) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (saved?.list?.length) {
        this.list = saved.list.map(cleanBoard)
        this.active = saved.active
        this.active = this.current.id
      }
    } catch {
      this.report('Board settings could not be read. Your saved objects are still available.')
    }
    this.apply()
  }
  save() {
    try {
      localStorage.setItem(key, JSON.stringify(this.snapshot()))
    } catch {
      if (!this.warning) this.report('Board settings could not be saved in this browser.')
      this.warning = true
    }
  }
  snapshot() {
    return structuredClone({ list: this.list, active: this.active })
  }
  has(id: string) {
    return this.list.some((b) => b.pages.some((p) => p.id === id))
  }
  recover(page: string) {
    if (this.has(page)) return
    const board = newBoard('Recovered board')
    board.page = board.pages[0].id = page
    this.list.push(board)
    this.save()
  }
  apply() {
    const b = this.current,
      root = document.documentElement
    applySurface(b.material)
    root.dataset.finish = b.finish
    root.dataset.texture = b.texture
    root.style.setProperty('--cover', b.cover)
    grid.dataset.pattern = b.pattern
    grid.classList.toggle('margins', b.margin)
    grid.style.backgroundColor = b.tint ? b.tint + '48' : 'transparent'
    surface.classList.toggle('no-shade', !b.shade)
    view.classList.toggle('edgeless', !b.edges)
    this.measure()
  }
  fit() {
    this.scale = 1
    this.dx = this.dy = 0
    this.measure()
  }
  zoom(factor: number, px = view.clientWidth / 2, py = view.clientHeight / 2) {
    const next = clamp(factor, 1, 4),
      r = next / this.scale
    this.dx = (this.dx + (view.clientWidth / 2 - px)) * r - (view.clientWidth / 2 - px)
    this.dy = (this.dy + (view.clientHeight / 2 - py)) * r - (view.clientHeight / 2 - py)
    this.scale = next
    this.measure()
  }
  measure() {
    const b = this.current,
      l = this.layout,
      vw = view.clientWidth,
      vh = view.clientHeight
    const fit = b.width && b.height ? Math.min(vw / b.width, vh / b.height) : 1
    const w = Math.max(1, Math.round((b.width || vw) * fit * this.scale)),
      h = Math.max(1, Math.round((b.height || vh) * fit * this.scale))
    this.dx = clamp(this.dx, -Math.max(0, w - vw) / 2, Math.max(0, w - vw) / 2)
    this.dy = clamp(this.dy, -Math.max(0, h - vh) / 2, Math.max(0, h - vh) / 2)
    l.offsetX = Math.round((vw - w) / 2 + this.dx)
    l.offsetY = Math.round((vh - h) / 2 + this.dy)
    Object.assign(surface.style, {
      width: w + 'px',
      height: h + 'px',
      left: l.offsetX + 'px',
      top: l.offsetY + 'px',
    })
    l.measure(surface)
    l.viewportWidth = vw
    l.viewportHeight = vh
    l.zoom = this.scale
    if (b.width) l.base = fit * this.scale
    else {
      const min = clamp(0.59 + (vw - 390) * 0.00048, 0.59, 0.71)
      l.base = clamp(Math.min(vw / 1220, vh / 755), min, 1.45) * this.scale
    }
    surface.style.setProperty('--unit', l.base * 24 + 'px')
  }
  pageControls(switchPage: (p: string) => void, create: () => void) {
    const b = this.current,
      idx = b.pages.findIndex((p) => p.id === b.page)
    pages.hidden = b.pages.length < 2 && b.material !== 'notebook'
    pages.replaceChildren()
    const arrow = (
      label: string,
      which: 'back' | 'next' | 'plus',
      click: () => void,
      disabled = false,
    ) => {
      const bt = document.createElement('button')
      bt.title = label
      bt.setAttribute('aria-label', label)
      bt.innerHTML = icon(which)
      bt.onclick = click
      bt.disabled = disabled
      pages.append(bt)
    }
    arrow('Previous page', 'back', () => switchPage(b.pages[idx - 1].id), idx < 1)
    pages.append(idx + 1 + ' / ' + b.pages.length)
    arrow('Next page', 'next', () => switchPage(b.pages[idx + 1].id), idx === b.pages.length - 1)
    arrow('New page', 'plus', create)
  }
  private leaf(forward: boolean) {
    const old = surface.cloneNode(true) as HTMLElement
    old.removeAttribute('id')
    old.className = 'turn-leaf'
    old.querySelectorAll('[id]').forEach((el) => {
      el.setAttribute('data-layer', el.id)
      el.removeAttribute('id')
    })
    old.querySelectorAll('[hidden],button,.edge-grip').forEach((el) => el.remove())
    old.inert = true
    old.setAttribute('aria-hidden', 'true')
    view.insertBefore(old, surface.nextSibling)
    old.style.transformOrigin = forward ? 'left center' : 'right center'
    return old
  }
  private settle(old: HTMLElement, forward: boolean, start = 0, to = 1, velocity = 0) {
    const side = forward ? -1 : 1
    // Damped hinge. Hand velocity becomes the initial angular velocity on release.
    const frames: Keyframe[] = []
    let q = start,
      v = clamp(velocity, -4, 4)
    for (let step = 0; step < 36; step++) {
      const fraction = clamp(q, 0, 1)
      frames.push({
        transform:
          'perspective(1600px) rotateY(' +
          side * 92 * fraction +
          'deg) skewY(' +
          side * Math.sin(fraction * Math.PI) * 0.62 +
          'deg)',
        filter: 'brightness(' + (1 - 0.3 * fraction) + ')',
        opacity: clamp(5 * (1 - fraction), 0, 1),
      })
      v += (195 * (to - q) - 22 * v) / 60
      q += v / 60
    }
    const anim = old.animate(frames, { duration: 560, fill: 'both' })
    anim.onfinish = anim.oncancel = () => old.remove()
  }
  turn(to: string) {
    const b = this.current
    if (b.page === to || !b.pages.some((p) => p.id === to)) return
    const forward =
      b.pages.findIndex((p) => p.id === to) > b.pages.findIndex((p) => p.id === b.page)
    b.page = to
    sound.page(forward)
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return
    this.settle(this.leaf(forward), forward)
  }
  swipe(e: PointerEvent, completed: () => void) {
    const b = this.current,
      rect = surface.getBoundingClientRect()
    const direction = e.clientX > rect.left + rect.width / 2 ? 1 : -1
    const edge = direction === 1 ? rect.right - e.clientX : e.clientX - rect.left
    const next = b.pages[b.pages.findIndex((p) => p.id === b.page) + direction]
    if (
      edge > Math.min(65, rect.width * 0.14) ||
      !next ||
      (e.pointerType === 'mouse' && e.button !== 0)
    )
      return
    const original = b.page,
      ctrl = new AbortController(),
      signal = ctrl.signal
    const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches
    let old: HTMLElement | undefined,
      q = 0,
      v = 0,
      last = e.timeStamp
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      const nextQ = clamp(((e.clientX - ev.clientX) * direction) / (rect.width * 0.7), 0, 1)
      if (!old && nextQ > 0.025 && !reduce) {
        old = this.leaf(direction === 1)
        for (const el of surface.querySelectorAll<HTMLElement>('.piece'))
          el.hidden = el.dataset.page !== next.id
      }
      v = 0.55 * v + (0.45 * (nextQ - q) * 1000) / Math.max(1, ev.timeStamp - last)
      last = ev.timeStamp
      q = nextQ
      if (old) {
        old.style.transform = 'perspective(1600px) rotateY(' + -direction * 92 * q + 'deg)'
        old.style.setProperty('--curl', String(q))
      }
    }
    const release = (cancel: boolean) => {
      ctrl.abort()
      const turn =
        !cancel && b === this.current && original === b.page && (q > 0.42 || (q > 0.09 && v > 0.95))
      if (turn) {
        b.page = next.id
        sound.page(direction === 1)
      }
      if (old || turn) completed()
      if (old) this.settle(old, direction === 1, q, turn ? 1 : 0, v)
    }
    window.addEventListener('pointermove', move, { signal })
    window.addEventListener('pointerup', () => release(false), { signal })
    window.addEventListener('pointercancel', () => release(true), { signal })
    window.addEventListener('blur', () => release(true), { signal })
  }
}
