import { clamp, rad, locked, type Item } from './model'
import { Motion } from './physics'
import type { Piece } from './piece'
import { sound } from './sound'

type Operation = 'move' | 'rotate' | 'resize' | 'pan'
type Point = { x: number; y: number }
const reduce = matchMedia('(prefers-reduced-motion: reduce)')

export class Gesture {
  private origin: Item
  private center: Point
  private motion: Motion
  private start: Point
  private pivot: Point
  private sx: number
  private sy: number
  private frame = 0
  private sample?: PointerEvent
  private animated = false
  readonly id: number
  readonly piece: Piece
  readonly kind: Operation
  moving = false
  private edge?: string
  constructor(
    p: Piece,
    e: PointerEvent,
    kind: Operation,
    private adjust?: (point: Point, end: boolean) => Point,
  ) {
    this.piece = p
    this.kind = kind
    this.id = e.pointerId
    this.start = { x: e.clientX, y: e.clientY }
    this.origin = { ...p.item }
    this.center = p.layout.center(p.item)
    const rect = p.el.parentElement!.getBoundingClientRect()
    this.pivot = { x: this.center.x + rect.left, y: this.center.y + rect.top }
    const target = (e.target as HTMLElement).closest('button')
    this.sx = target?.classList.contains('flip-x') ? -1 : 1
    this.sy = target?.classList.contains('flip-y') ? -1 : 1
    this.edge = (e.target as HTMLElement).dataset.edge
    if (this.edge) {
      this.sx = this.edge.includes('e') ? 1 : this.edge.includes('w') ? -1 : 0
      this.sy = this.edge.includes('s') ? 1 : this.edge.includes('n') ? -1 : 0
    }
    this.motion = new Motion(p.item.type, this.center.x, this.center.y)
    this.motion.move(this.center.x, this.center.y, e.timeStamp)
    p.el.setPointerCapture(e.pointerId)
  }
  update(e: PointerEvent, start: () => void, settled: () => void) {
    if (e.pointerId !== this.id) return
    const dx = e.clientX - this.start.x,
      dy = e.clientY - this.start.y
    const p = this.piece,
      moving = this.kind === 'move'
    if (!this.moving) {
      if (Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 6 : 3)) return
      this.moving = true
      start()
      if (moving) {
        sound.pickup(p.item.type)
        this.animated = !reduce.matches
        if (this.animated) p.animate(this.motion, settled)
      } else p.el.classList.add('adjusting')
    }
    if (moving) {
      const pos = p.layout.constrain(p.item, this.center.x + dx, this.center.y + dy)
      const target = this.adjust?.(pos, false) ?? pos
      this.motion.move(target.x, target.y, e.timeStamp)
      if (!this.animated) {
        p.layout.place(p.item, target.x, target.y)
        p.position()
      } else if (p.item.type !== 'text') sound.friction(this.motion.speed, p.item.type)
    } else {
      this.sample = e
      if (!this.frame) this.frame = requestAnimationFrame(() => this.apply())
    }
  }
  private apply() {
    const e = this.sample
    this.frame = 0
    if (!e) return
    this.sample = undefined
    const p = this.piece,
      i = p.item,
      o = this.origin
    const dx = e.clientX - this.start.x,
      dy = e.clientY - this.start.y
    const a = rad(o.angle),
      c = Math.cos(a),
      s = Math.sin(a)
    const localX = dx * c + dy * s,
      localY = dy * c - dx * s
    if (this.kind === 'rotate') {
      const initial = Math.atan2(this.start.y - this.pivot.y, this.start.x - this.pivot.x)
      const current = Math.atan2(e.clientY - this.pivot.y, e.clientX - this.pivot.x)
      const degrees =
        (Math.atan2(Math.sin(current - initial), Math.cos(current - initial)) * 180) / Math.PI
      const result = ((o.angle + degrees + 540) % 360) - 180
      i.angle = Math.abs(result) < 1.3 ? 0 : result
      p.position()
    } else if (this.kind === 'resize') {
      const scale = p.layout.scale(o)
      let dw = (this.sx * localX) / scale,
        dh = (this.sy * localY) / scale
      if (locked(i)) {
        if (!this.sx) dw = (dh * o.width) / o.height
        if (!this.sy) dh = (dw * o.height) / o.width
      }
      p.layout.resize(i, o, dw, dh)
      // Keep the diagonally opposite corner anchored in board space.
      const w = (i.width * p.layout.scale(i) - o.width * scale) * this.sx * 0.5
      const h = (i.height * p.layout.scale(i) - o.height * scale) * this.sy * 0.5
      p.layout.place(i, this.center.x + w * c - h * s, this.center.y + h * c + w * s)
      p.render()
    } else if (this.kind === 'pan') {
      const overflow = p.crop()
      if (overflow.dx > 0.1) i.panX = clamp(o.panX - localX / overflow.dx, 0, 1)
      if (overflow.dy > 0.1) i.panY = clamp(o.panY - localY / overflow.dy, 0, 1)
      p.crop()
    }
  }
  end(cancel: boolean, time = performance.now()) {
    const p = this.piece
    if (p.el.hasPointerCapture(this.id)) p.el.releasePointerCapture(this.id)
    p.el.classList.remove('adjusting')
    cancelAnimationFrame(this.frame)
    if (!this.moving) return
    if (cancel) {
      const { x, y, angle, width, height, panX, panY } = this.origin
      if (this.kind === 'move') Object.assign(p.item, { x, y })
      if (this.kind === 'resize') Object.assign(p.item, { x, y, width, height })
      if (this.kind === 'rotate') p.item.angle = angle
      if (this.kind === 'pan' && this.origin.mediaId === p.item.mediaId)
        Object.assign(p.item, { panX, panY })
      p.stop()
      p.render()
    } else if (this.kind === 'move') {
      if (this.animated) {
        const point = this.motion.release(time)
        const target = this.adjust?.(point, true) ?? point
        const end = p.layout.place(p.item, target.x, target.y)
        this.motion.retarget(end.x, end.y)
      } else p.stop()
      // Start the shadow settling as the paper returns to its contact plane.
      p.light()
      if (this.animated) p.el.classList.add('settling')
      p.el.classList.remove('lifted')
      sound.drop(p.item.type, this.motion.speed)
    } else this.apply()
  }
}
