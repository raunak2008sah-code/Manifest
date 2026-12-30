// Frequencies in rad/s. Coast is the maximum extra travel in CSS pixels.
const materials = {
  photo: { follow: 88, settle: 39, flex: 2.3, coast: 14 },
  polaroid: { follow: 76, settle: 35, flex: 1.6, coast: 17 },
  note: { follow: 94, settle: 43, flex: 3.2, coast: 11 },
  text: { follow: 110, settle: 52, flex: 0.8, coast: 6 },
}
type Material = keyof typeof materials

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

  constructor(type: Material, x: number, y: number) {
    this.material = materials[type]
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
      const idle = Math.max(0, time - (this.lastTime ?? time))
      const speed = Math.hypot(this.vx, this.vy)
      const coast = this.material.coast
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
    const damping = this.released ? 0.83 : 1
    this.horizontal.advance(this.goalX, dt, frequency, damping)
    this.vertical.advance(this.goalY, dt, frequency, damping)
    const vx = this.horizontal.velocity
    const vy = this.vertical.velocity
    this.speed = Math.hypot(vx, vy)
    const bend = this.released ? 0 : flex / Math.hypot(760, this.speed)
    this.turn.advance((-vx + vy * 0.18) * bend, dt, 35, 0.78)
    this.leanX.advance(vy * bend * 0.75, dt, 42, 0.84)
    this.leanY.advance(-vx * bend * 0.85, dt, 42, 0.84)
    this.height.advance(this.released ? 0 : 1, dt, this.released ? 40 : 58)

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
}

function toward(velocity: number, offset: number, limit: number) {
  const sign = Math.sign(offset)
  return sign * Math.min(Math.max(0, sign * velocity), Math.abs(offset) * limit)
}
