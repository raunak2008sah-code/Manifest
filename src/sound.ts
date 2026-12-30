import { contactSurface, contacts, materials, type SurfaceID } from './physics'
import { DrawingAudio, tipFor } from './drawing-audio'
import type { Instrument } from './drawing-tools'

type Material = keyof typeof materials
export type SoundChannel = 'drawing' | 'paper' | 'objects' | 'interface'
const channels = {
  light: 'interface',
  menu: 'interface',
  widget: 'interface',
  surface: 'interface',
  pickup: 'paper',
  friction: 'paper',
  drop: 'objects',
  pin: 'objects',
  fold: 'paper',
  page: 'paper',
  touch: 'drawing',
  lift: 'drawing',
} as const
type Action = keyof typeof channels

// Principal contact modes in Hz, decay in seconds and relative impact level.
// Stone and glass ring briefly. Fibres and cork suppress the upper partials.
const modes: Record<SurfaceID, [number, number, number, number]> = {
  fabric: [246, 697, 0.011, 1],
  chalk: [416, 1321, 0.013, 0.79],
  cork: [179, 398, 0.009, 0.86],
  wood: [312, 847, 0.018, 0.94],
  glass: [752, 1965, 0.022, 0.51],
  white: [526, 1169, 0.016, 0.68],
  paper: [223, 756, 0.008, 0.73],
  notebook: [191, 591, 0.012, 0.8],
  blueprint: [263, 537, 0.009, 0.76],
}

// Discrete contacts use one short PCM buffer per gesture. Continuous
// drawing friction has its own envelope in drawing-audio.ts.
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

  impact(at: number, mass: number) {
    const [body, edge, decay, amount] = modes[contactSurface]
    const grain = contacts[contactSurface].grain
    this.strike(at, body, 0.36 * mass * amount, decay)
    this.strike(at, edge, 0.16 * mass * amount, decay * 0.48)
    this.brush(at, 0.013 + grain * 0.021, 0.43 * mass, 270, 5300 - grain * 2000)
    if (contactSurface === 'wood') this.strike(at + 0.003, 1192, 0.09 * mass, 0.008)
    if (contactSurface === 'notebook') this.paper(at + 0.006, 0.21 * mass)
  }

  tip(tool: Instrument, pressure: number, lift: boolean) {
    const { hardness, sound } = tipFor(tool)
    const [body, edge, decay, coupling] = modes[contactSurface]
    const force = (0.45 + 0.55 * pressure) * (lift ? 0.33 : 1)
    const chalk = sound === 'chalk'
    const nib = tool === 'mechanical' ? 2590 : chalk ? 1820 : 1310
    if (!lift) {
      this.strike(0, body, (0.08 + hardness * 0.22) * force * coupling, decay * 0.72)
      this.strike(0, edge, 0.13 * force * hardness, decay * 0.44)
      this.strike(0, nib * vary(), 0.12 * hardness * force, 0.0028)
      if (chalk) this.strike(0.005, 2350 * vary(), 0.059 * force, 0.002)
    }
    this.brush(0, 0.026 - 0.015 * hardness, 0.52 * force, 260, 1650 + 5100 * hardness)
  }
}

const drawing = new DrawingAudio()
const last = new Map<Action, number>()
const levels = { master: 1, drawing: 1, paper: 1, objects: 1, interface: 1 }
const playing = new Map<AudioBufferSourceNode, SoundChannel>()
let muted = false
const quiet = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)')
let context: AudioContext | undefined
let ready: Promise<void> | undefined

function play(
  action: Action,
  gap: number,
  volume: number,
  pitch: number,
  render: (clip: Foley) => void,
  channel: SoundChannel = channels[action],
) {
  const ctx = context
  if (!ctx || muted || !levels.master || !levels[channel] || document.hidden) return
  const now = performance.now()
  if (now - (last.get(action) ?? -Infinity) < gap) return
  last.set(action, now)

  const start = () => {
    if (ctx.state !== 'running' || document.hidden || performance.now() - now > 300) return
    if (muted || !levels.master || !levels[channel] || playing.size >= 6) return
    const clip = new Foley()
    render(clip)
    const scale =
      volume * vary() * levels.master * levels[channel] * (quiet && quiet.matches ? 0.65 : 1)
    const buffer = ctx.createBuffer(1, clip.samples.length, rate)
    const out = buffer.getChannelData(0)
    for (let i = 0; i < out.length; i++) out[i] = clip.samples[i]! * scale
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = pitch * (0.98 + Math.random() * 0.04)
    source.connect(ctx.destination)
    source.onended = () => {
      playing.delete(source)
      source.disconnect()
    }
    source.start()
    playing.set(source, channel)
  }
  try {
    if (ctx.state === 'running') start()
    else void ready?.then(start).catch(() => {})
  } catch {
    /* Audio is optional, including on browsers with partial support. */
  }
}

export const sound = {
  setDrawingSource(uri: string) {
    drawing.source = uri
  },
  get muted() {
    return muted
  },
  setMuted(value: boolean) {
    muted = value
    if (muted) {
      drawing.stop()
      for (const source of playing.keys()) source.stop()
    }
  },
  setVolume(value: number, channel?: SoundChannel) {
    if (!Number.isFinite(value)) return
    levels[channel ?? 'master'] = Math.min(1, Math.max(0, value))
    if (value <= 0) {
      if (!channel || channel === 'drawing') drawing.stop()
      for (const [source, name] of playing) if (!channel || name === channel) source.stop()
    }
  },
  volume(channel?: SoundChannel) {
    return levels[channel ?? 'master']
  },
  // Called only on a user gesture. Resume inside the gesture itself.
  unlock() {
    try {
      if (!context || context.state === 'closed') {
        context = new AudioContext({ latencyHint: 'interactive' })
        void drawing.load(context).catch(() => {})
        window.addEventListener(
          'pagehide',
          () => {
            drawing.stop()
            const old = context
            context = ready = undefined
            playing.clear()
            last.clear()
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
    if (type === 'drawing') return
    const mass = materials[type].mass
    play(
      'pickup',
      85,
      0.17,
      1.15 - 0.2 * mass,
      (clip) => {
        if (type === 'widget' || type === 'decor') return clip.impact(0, 0.63)
        clip.paper(0, type === 'text' ? 0.29 : 0.83)
        clip.strike(0.008, 510, 0.19 * mass, 0.004)
      },
      type === 'widget' || type === 'decor' ? 'objects' : 'paper',
    )
  },
  friction(speed: number, type: Material = 'photo') {
    if ((quiet && quiet.matches) || speed < 110 || type === 'drawing') return
    if (performance.now() - (last.get('pickup') ?? -Infinity) < 125) return
    const strength = intensity(speed)
    play(
      'friction',
      570 - strength * 190,
      0.042 + strength * 0.042,
      0.86 + strength * 0.2,
      (clip) => {
        const grain = contacts[contactSurface].grain
        clip.brush(0, 0.12, 0.46 + grain * 0.47, 210, 1250 + grain * 3500)
        if (type !== 'widget' && type !== 'decor') clip.paper(0.007, 0.43)
      },
      type === 'widget' || type === 'decor' ? 'objects' : 'paper',
    )
  },
  drop(type: Material, speed = 0) {
    if (type === 'drawing') return
    const mass = materials[type].mass
    play('drop', 75, 0.23 + intensity(speed) * 0.07, 1.24 - 0.27 * mass, (clip) => {
      clip.impact(0, mass)
      if (type === 'widget' || type === 'decor') clip.impact(0.019, 0.18 * mass)
      else clip.paper(0.024 * vary(), type === 'note' ? 0.45 : 0.31 * mass)
    })
  },
  touch(tool: Instrument, pressure: number, width: number, texture: number) {
    drawing.begin(tool, contactSurface, pressure, width, texture)
    play('touch', 38, 0.133, 1, (clip) => clip.tip(tool, pressure, false))
  },
  trace(dx: number, dy: number, ms: number, pressure: number, preview = false) {
    if (!context || muted || !levels.master || !levels.drawing || document.hidden) return
    if (quiet && quiet.matches) return
    try {
      drawing.move(context, dx, dy, ms, pressure, levels.master * levels.drawing, preview)
    } catch {
      // Keep the drawing editor usable with partial Web Audio support.
      drawing.stop()
    }
  },
  lift(tool: Instrument, pressure: number, cancelled: boolean) {
    drawing.stop()
    if (!cancelled) play('lift', 45, 0.11, 1.15, (clip) => clip.tip(tool, pressure, true))
  },
  previewDrawing() {
    this.unlock()
    this.touch('pencil', 0.66, 3, 68)
    this.trace(11, 4, 18, 0.66, true)
  },
  paper(open: boolean) {
    play('fold', 85, 0.2, open ? 1.07 : 0.84, (clip) => {
      clip.paper(0, 0.77)
      clip.paper(0.052, 0.56)
      clip.strike(open ? 0.008 : 0.092, 426, 0.16, 0.005)
    })
  },
  page(forward = true) {
    play('page', 125, 0.19, forward ? 0.76 : 0.69, (clip) => {
      clip.paper(0, 0.51)
      clip.brush(0.014, 0.134, 0.59, 202, 2460)
      clip.paper(0.071, 0.72)
      clip.strike(0.105, 194, 0.22, 0.013)
    })
  },
  pin(attach: boolean) {
    play('pin', 70, 0.19, attach ? 0.93 : 1.14, (clip) => {
      clip.brush(0, 0.03, 0.45, 630, 5680)
      clip.strike(0.008, 2113, 0.16, 0.007)
      clip.impact(attach ? 0.015 : 0, attach ? 0.94 : 0.56)
    })
  },
  surface() {
    play('surface', 100, 0.2, 0.94, (clip) => {
      clip.brush(0, 0.12, 0.64, 226, 980 + contacts[contactSurface].grain * 2260)
      clip.impact(0.04, 1.05)
    })
  },
  widget() {
    play('widget', 85, 0.125, 1, (clip) => {
      clip.strike(0, 1067, 0.27, 0.003)
      clip.strike(0.008, 590, 0.2, 0.006)
      clip.brush(0, 0.012, 0.26, 850, 4420)
    })
  },
}
