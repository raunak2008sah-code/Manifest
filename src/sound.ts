type Material = 'photo' | 'polaroid' | 'note' | 'text'
type Action = 'light' | 'menu' | 'pickup' | 'friction' | 'drop'

// Each sound is one short, mono PCM buffer. The only live node is a
// one-shot source, even for a switch with several separate impacts.
const rate = 24_000
const vary = () => 0.92 + Math.random() * 0.16
const intensity = (speed: number) => Math.min(1, Math.abs(speed) / 1200)

class Foley {
  readonly samples = new Float32Array(Math.ceil(rate * 0.16))

  // The contact excites several inharmonic resonances which die away
  // at different rates. Time offsets and decay constants are in seconds.
  strike(at: number, hz: number, level: number, decay: number) {
    const start = Math.round(at * rate)
    const step = (Math.PI * 2 * hz) / rate
    const damping = Math.exp(-1 / (decay * rate))
    const end = Math.min(this.samples.length, start + Math.ceil(rate * decay * 7))
    for (let i = start; i < end; i++) {
      const phase = (i - start) * step
      this.samples[i] = this.samples[i]! + level * Math.sin(phase)
      level *= damping
    }
  }

  // A brief band of friction noise between two one-pole low-pass filters.
  brush(at: number, duration: number, level: number, low: number, high: number) {
    const start = Math.round(at * rate)
    const count = Math.round(duration * rate)
    const lo = 1 - Math.exp((-2 * Math.PI * low) / rate)
    const hi = 1 - Math.exp((-2 * Math.PI * high) / rate)
    let slow = 0,
      fast = 0
    for (let i = 0; i < count && i + start < this.samples.length; i++) {
      const white = Math.random() * 2 - 1
      slow += lo * (white - slow)
      fast += hi * (white - fast)
      const t = i / count
      const envelope = Math.min(1, t * 9) * (1 - t) ** 2
      this.samples[i + start] = this.samples[i + start]! + (fast - slow) * envelope * level
    }
  }

  press() {
    // The detent and brass cap bottom out, followed by a faint recoil.
    this.brush(0, 0.012, 0.28, 1050, 7600)
    this.strike(0, 1740, 0.12, 0.003)
    const stop = 0.012 * vary()
    this.brush(stop, 0.016, 0.44, 390, 6600)
    this.strike(stop, 485, 0.3, 0.006)
    this.strike(stop, 897, 0.24, 0.005)
    this.strike(stop, 2273, 0.13, 0.004)
    this.strike(stop, 3877, 0.035, 0.008)
    this.brush(stop + 0.009, 0.009, 0.15, 900, 5200)
  }

  paper(at: number, level: number) {
    this.brush(at, 0.091, level * 0.74, 230, 2000)
    // Irregular, overlapping creases give each movement a different texture.
    for (let i = 0; i < 7; i++) {
      this.brush(
        at + Math.random() * 0.048,
        0.006 + Math.random() * 0.024,
        level * (0.22 + Math.random() * 0.55),
        670,
        5100 * vary(),
      )
    }
  }
}

const weight = { text: 0.35, note: 0.68, photo: 1, polaroid: 1.24 }
const last = new Map<Action, number>()
const quiet = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)')
let context: AudioContext | undefined
let ready: Promise<void> | undefined

function play(
  action: Action,
  gap: number,
  volume: number,
  pitch: number,
  render: (clip: Foley) => void,
) {
  const ctx = context
  if (!ctx || document.hidden) return
  const now = performance.now()
  if (now - (last.get(action) ?? -Infinity) < gap) return
  last.set(action, now)

  const start = () => {
    if (ctx.state !== 'running' || document.hidden || performance.now() - now > 300) return
    const clip = new Foley()
    render(clip)
    const scale = volume * vary() * (quiet && quiet.matches ? 0.65 : 1)
    const buffer = ctx.createBuffer(1, clip.samples.length, rate)
    const out = buffer.getChannelData(0)
    for (let i = 0; i < out.length; i++) out[i] = clip.samples[i]! * scale
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = pitch * (0.98 + Math.random() * 0.04)
    source.connect(ctx.destination)
    source.onended = () => source.disconnect()
    source.start()
  }
  try {
    if (ctx.state === 'running') start()
    else void ready?.then(start).catch(() => {})
  } catch {
    /* Audio is optional, including on browsers with partial support. */
  }
}

export const sound = {
  // Called only on a user gesture. Resume inside the gesture itself.
  unlock() {
    try {
      if (!context || context.state === 'closed') {
        context = new AudioContext({ latencyHint: 'interactive' })
        window.addEventListener(
          'pagehide',
          () => {
            const old = context
            context = ready = undefined
            void old?.close().catch(() => {})
          },
          { once: true },
        )
      }
      if (context.state !== 'running') ready = context.resume().catch(() => {})
    } catch {
      /* Silent fallback if Web Audio is unavailable. */
    }
  },
  light(on: boolean) {
    play('light', 55, on ? 0.42 : 0.37, on ? 1 : 0.86, (clip) => clip.press())
  },
  menu() {
    play('menu', 110, 0.16, 1, (clip) => {
      clip.strike(0, 580, 0.26, 0.005)
      clip.brush(0, 0.021, 0.37, 470, 4100)
    })
  },
  pickup(type: Material) {
    play('pickup', 85, 0.17, 1.15 - 0.2 * weight[type], (clip) => {
      clip.paper(0, type === 'text' ? 0.29 : 0.83)
      clip.strike(0.008, 510, 0.19 * weight[type], 0.004)
    })
  },
  friction(speed: number) {
    if ((quiet && quiet.matches) || speed < 110) return
    if (performance.now() - (last.get('pickup') ?? -Infinity) < 125) return
    const strength = intensity(speed)
    play(
      'friction',
      570 - strength * 190,
      0.042 + strength * 0.042,
      0.86 + strength * 0.2,
      (clip) => clip.paper(0, 0.62),
    )
  },
  drop(type: Material, speed = 0) {
    const mass = weight[type]
    play('drop', 75, 0.23 + intensity(speed) * 0.07, 1.24 - 0.27 * mass, (clip) => {
      clip.strike(0, 246, 0.36 * mass, 0.011)
      clip.strike(0, 697, 0.16 * mass, 0.005)
      clip.brush(0, 0.027, 0.43 * mass, 270, 4000)
      clip.paper(0.024 * vary(), type === 'note' ? 0.45 : 0.31 * mass)
    })
  },
}
