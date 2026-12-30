// Frequencies in rad/s. Mass is relative to one print. Coast is the maximum
// extra travel in CSS pixels on linen, independent of animation frame rate.
export const materials = {
  photo: { follow: 88, settle: 39, flex: 2.3, coast: 14, mass: 1 },
  polaroid: { follow: 76, settle: 35, flex: 1.6, coast: 17, mass: 1.24 },
  note: { follow: 94, settle: 43, flex: 3.2, coast: 11, mass: 0.68 },
  text: { follow: 110, settle: 52, flex: 0.8, coast: 6, mass: 0.35 },
  drawing: { follow: 150, settle: 85, flex: 0, coast: 0, mass: 0.12 },
  letter: { follow: 79, settle: 35, flex: 2.1, coast: 14, mass: 1.16 },
  widget: { follow: 90, settle: 44, flex: 0.24, coast: 8, mass: 1.52 },
  decor: { follow: 86, settle: 41, flex: 0.95, coast: 10, mass: 1.08 },
}
type Material = keyof typeof materials

// The board supports objects in its own plane. Gravity acts along the short
// normal displacement when the object is lifted away from the surface.
export const contacts = {
  fabric: { friction: 1, damping: 0.83, restitution: 0.073, grain: 0.66 },
  chalk: { friction: 1.26, damping: 0.85, restitution: 0.13, grain: 1 },
  wood: { friction: 0.91, damping: 0.78, restitution: 0.19, grain: 0.57 },
  cork: { friction: 1.52, damping: 0.96, restitution: 0.049, grain: 0.82 },
  blueprint: { friction: 1.14, damping: 0.9, restitution: 0.095, grain: 0.34 },
  paper: { friction: 1.2, damping: 0.915, restitution: 0.057, grain: 0.46 },
  notebook: { friction: 1.32, damping: 0.94, restitution: 0.04, grain: 0.43 },
  white: { friction: 0.78, damping: 0.76, restitution: 0.225, grain: 0.22 },
  glass: { friction: 0.64, damping: 0.735, restitution: 0.26, grain: 0.11 },
}
export type SurfaceID = keyof typeof contacts
export let contactSurface: SurfaceID = 'fabric'
export function setContactSurface(id: SurfaceID) {
  contactSurface = id
}

/** Exact damped oscillator over a frame with a constant goal. Damping = 1 is critical. */
class Spring {
  value = 0
  velocity = 0

  reset(value: number) {
    this.value = value
    this.velocity = 0
  }

  advance(goal: number, dt: number, frequency: number, damping = 1) {
    const decay = frequency * damping
    const oscillation = frequency * Math.sqrt(1 - damping * damping)
    const envelope = Math.exp(-decay * dt)
    const c = envelope * Math.cos(oscillation * dt)
    const s = envelope * (oscillation ? Math.sin(oscillation * dt) / oscillation : dt)
    const offset = this.value - goal
    const v = this.velocity
    this.value = goal + offset * c + (v + decay * offset) * s
    this.velocity = v * c - (decay * v + frequency * frequency * offset) * s
  }

  near(goal: number, tolerance: number) {
    return Math.abs(this.value - goal) < tolerance && Math.abs(this.velocity) < 30 * tolerance
  }
}

/** One picked-up object. Pointer samples use milliseconds, frame intervals use seconds. */
export class Motion {
  private readonly material: (typeof materials)[Material]
  private readonly contact: (typeof contacts)[SurfaceID]
  private readonly horizontal = new Spring()
  private readonly vertical = new Spring()
  private readonly turn = new Spring()
  private readonly leanX = new Spring()
  private readonly leanY = new Spring()
  private readonly height = new Spring()
  private goalX: number
  private goalY: number
  private lastTime?: number
  private vx = 0
  private vy = 0
  private released = false
  speed = 0

  constructor(type: Material, x: number, y: number, surface = contactSurface) {
    this.material = materials[type]
    this.contact = contacts[surface]
    this.goalX = x
    this.goalY = y
    this.horizontal.reset(x)
    this.vertical.reset(y)
  }

  get x() {
    return this.horizontal.value
  }
  get y() {
    return this.vertical.value
  }
  get tilt() {
    return this.turn.value
  }
  get pitch() {
    return this.leanX.value
  }
  get roll() {
    return this.leanY.value
  }
  get lift() {
    return this.height.value
  }

  move(x: number, y: number, time: number) {
    if (this.released) return
    // Time-weighted velocity filters pen jitter without depending on event frequency.
    const ms = this.lastTime === undefined ? 1000 / 60 : Math.max(0.1, time - this.lastTime)
    const blend = -Math.expm1(-ms / 28)
    this.vx += (((x - this.goalX) * 1000) / ms - this.vx) * blend
    this.vy += (((y - this.goalY) * 1000) / ms - this.vy) * blend
    this.speed = Math.hypot(this.vx, this.vy)
    this.lastTime = time
    this.goalX = x
    this.goalY = y
  }

  /** Commit this destination once. The rendering spring never feeds back into storage. */
  release(time: number) {
    if (!this.released) {
      this.released = true
      this.height.velocity = 0
      const idle = Math.max(0, time - (this.lastTime ?? time))
      const speed = Math.hypot(this.vx, this.vy)
      const coast = this.material.coast / this.contact.friction
      // Letting go after a pause is a precision placement, even after a fast flick.
      const fade = Math.max(0, 1 - idle / 90) ** 2
      this.speed = speed * fade
      const distance = coast * Math.tanh(Math.max(0, speed - 35) / 1150) * fade
      const scale = speed ? distance / speed : 0
      this.retarget(this.goalX + this.vx * scale, this.goalY + this.vy * scale)
    }
    return { x: this.goalX, y: this.goalY }
  }

  retarget(x: number, y: number) {
    this.goalX = x
    this.goalY = y
    // Stop outward velocity at a clamped edge and limit any remaining overshoot.
    const dx = x - this.x
    const dy = y - this.y
    const limit = this.material.settle * 0.7
    this.horizontal.velocity = toward(this.horizontal.velocity, dx, limit)
    this.vertical.velocity = toward(this.vertical.velocity, dy, limit)
  }

  /** True only when a released object has fully settled and no more frames are needed. */
  step(dt: number): boolean {
    dt = Math.max(0, Math.min(dt, 1))
    const { follow, settle, flex } = this.material
    const frequency = this.released ? settle : follow
    const damping = this.released ? this.contact.damping : 1
    this.horizontal.advance(this.goalX, dt, frequency, damping)
    this.vertical.advance(this.goalY, dt, frequency, damping)
    const vx = this.horizontal.velocity
    const vy = this.vertical.velocity
    this.speed = Math.hypot(vx, vy)
    const bend = this.released ? 0 : flex / Math.hypot(760, this.speed)
    this.turn.advance((-vx + vy * 0.18) * bend, dt, 35, 0.78)
    this.leanX.advance(vy * bend * 0.75, dt, 42, 0.84)
    this.leanY.advance(-vx * bend * 0.85, dt, 42, 0.84)
    if (this.released) this.land(dt)
    else if (this.material.flex > 0) this.height.advance(1, dt, 58 / Math.sqrt(this.material.mass))

    if (
      !this.released ||
      !this.horizontal.near(this.goalX, 0.025) ||
      !this.vertical.near(this.goalY, 0.025) ||
      !this.height.near(0, 0.001) ||
      !this.turn.near(0, 0.005) ||
      !this.leanX.near(0, 0.005) ||
      !this.leanY.near(0, 0.005)
    )
      return false
    this.horizontal.reset(this.goalX)
    this.vertical.reset(this.goalY)
    this.turn.reset(0)
    this.leanX.reset(0)
    this.leanY.reset(0)
    this.height.reset(0)
    this.speed = 0
    return true
  }

  private land(dt: number) {
    // Solve time of contact exactly even if a dropped frame spans a bounce.
    // One height unit represents 20 mm. Less flexible objects rebound more.
    const h = this.height
    const gravity = 9.81 / 0.02
    const rebound = this.contact.restitution / (1 + this.material.flex * 0.18)
    while (dt > 0 && (h.value > 0 || h.velocity > 0)) {
      const hitSpeed = Math.sqrt(h.velocity * h.velocity + 2 * gravity * h.value)
      const untilHit = (h.velocity + hitSpeed) / gravity
      if (dt < untilHit) {
        h.value = Math.max(0, h.value + dt * (h.velocity - gravity * dt * 0.5))
        h.velocity -= gravity * dt
        return
      }
      dt -= untilHit
      h.value = 0
      h.velocity = hitSpeed * rebound
      if (h.velocity < 1.3) h.reset(0)
    }
  }
}

function toward(velocity: number, offset: number, limit: number) {
  const sign = Math.sign(offset)
  return sign * Math.min(Math.max(0, sign * velocity), Math.abs(offset) * limit)
}

// World-space axis-aligned bounds. x and y always indicate the centre.
export type Obstacle = { x: number; y: number; width: number; height: number }
type Point = Pick<Obstacle, 'x' | 'y'>

/** Sweep a moving box against fixed pins. Project remaining travel onto the
 *  contacted edge so a large pointer jump can't pass through a narrow pin.
 *  Intentionally overlapping pieces can still be pulled apart. */
export function slideAgainst(
  start: Obstacle,
  target: Point,
  obstacles: readonly Obstacle[],
): Point {
  let { x, y } = start
  let dx = target.x - x,
    dy = target.y - y
  const eps = 1e-6
  // In 2D the first hit can leave only one free axis and the next hit stops it.
  for (let pass = 0; pass < 2 && (dx || dy); pass++) {
    let first = 1
    let stopX = false,
      stopY = false
    for (const b of obstacles) {
      const w = (start.width + b.width) / 2
      const h = (start.height + b.height) / 2
      const rx = b.x - x,
        ry = b.y - y
      const insideX = Math.abs(rx) < w - eps,
        insideY = Math.abs(ry) < h - eps
      if ((insideX && insideY) || (!dx && !insideX) || (!dy && !insideY)) continue
      const nearX = dx ? (rx - Math.sign(dx) * w) / dx : -Infinity
      const farX = dx ? (rx + Math.sign(dx) * w) / dx : Infinity
      const nearY = dy ? (ry - Math.sign(dy) * h) / dy : -Infinity
      const farY = dy ? (ry + Math.sign(dy) * h) / dy : Infinity
      const entry = Math.max(nearX, nearY)
      if (entry < -eps || entry >= first || entry >= Math.min(farX, farY)) continue
      first = Math.max(0, entry)
      stopX = nearX >= nearY
      stopY = nearY >= nearX
    }
    x += dx * first
    y += dy * first
    dx = stopX ? 0 : dx * (1 - first)
    dy = stopY ? 0 : dy * (1 - first)
  }
  return { x, y }
}
