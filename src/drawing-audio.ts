import type { Instrument } from './drawing-tools'
import { contacts, type SurfaceID } from './physics'

// friction.flac holds six seamless 1.2 s textures, followed by six isolated
// 100 ms felt-tip slips. All waveforms are dry, mono and embedded offline.
const textures = ['graphite', 'chalk', 'felt', 'brush', 'rubber', 'nib'] as const
const seconds = 1.2
type Texture = (typeof textures)[number]
type Tip = {
  sound: Texture
  pitch: number
  cutoff: number
  level: number
  hardness: number
}
const pen: Tip = { sound: 'nib', pitch: 0.8, cutoff: 4300, level: 0.083, hardness: 0.76 }
const eraser: Tip = { sound: 'rubber', pitch: 0.88, cutoff: 2150, level: 0.107, hardness: 0.06 }
const tips: Partial<Record<Instrument, Tip>> = {
  pen,
  gel: { sound: 'nib', pitch: 0.69, cutoff: 3350, level: 0.065, hardness: 0.58 },
  fountain: { sound: 'nib', pitch: 0.96, cutoff: 6750, level: 0.09, hardness: 0.65 },
  liner: { sound: 'graphite', pitch: 1.08, cutoff: 4900, level: 0.063, hardness: 0.44 },
  calligraphy: { sound: 'nib', pitch: 0.88, cutoff: 5650, level: 0.094, hardness: 0.71 },
  pencil: { sound: 'graphite', pitch: 1, cutoff: 7200, level: 0.105, hardness: 0.55 },
  mechanical: { sound: 'graphite', pitch: 1.24, cutoff: 8400, level: 0.092, hardness: 0.86 },
  chalk: { sound: 'chalk', pitch: 0.94, cutoff: 5750, level: 0.131, hardness: 0.89 },
  pastel: { sound: 'chalk', pitch: 0.78, cutoff: 3680, level: 0.105, hardness: 0.35 },
  crayon: { sound: 'rubber', pitch: 1.38, cutoff: 3800, level: 0.103, hardness: 0.39 },
  marker: { sound: 'felt', pitch: 1, cutoff: 3250, level: 0.084, hardness: 0.21 },
  highlighter: { sound: 'felt', pitch: 0.79, cutoff: 2460, level: 0.083, hardness: 0.12 },
  brush: { sound: 'brush', pitch: 0.98, cutoff: 4300, level: 0.098, hardness: 0.04 },
  eraser,
  'stroke-eraser': eraser,
}
export const tipFor = (id: Instrument) => tips[id] ?? pen

// Pitch of the supporting layer and treble retained by the board.
const surfaces: Record<SurfaceID, [number, number]> = {
  fabric: [0.65, 0.76],
  chalk: [1.05, 1.05],
  cork: [0.56, 0.64],
  wood: [0.84, 0.91],
  glass: [1.42, 1.17],
  white: [1.2, 1.06],
  paper: [0.86, 1],
  notebook: [0.73, 0.89],
  blueprint: [0.95, 0.95],
}

const limit = (v: number) => Math.max(0, Math.min(1, v))
const between = (min: number, max: number) => min + Math.random() * (max - min)
const smooth = (param: AudioParam, value: number, time: number) =>
  param.setTargetAtTime(value, time, 0.016)

// One independent envelope per stroke. Gates are scheduled on the audio
// clock so a stalled renderer, lost pointer or long pause cannot leave a hiss.
class Friction {
  private readonly tip: AudioBufferSourceNode
  private readonly body: AudioBufferSourceNode
  private readonly tone: BiquadFilterNode
  private readonly gain: GainNode
  private readonly pitch = between(0.95, 1.05)
  private readonly bed: GainNode
  private slip?: AudioBufferSourceNode
  expires = 0

  constructor(
    private ctx: AudioContext,
    private bank: AudioBuffer,
    private profile: Tip,
    surface: SurfaceID,
  ) {
    this.gain = ctx.createGain()
    this.gain.gain.value = 0
    this.gain.connect(ctx.destination)
    this.tone = ctx.createBiquadFilter()
    this.tone.type = 'lowpass'
    this.tone.Q.value = -3
    this.tone.frequency.value = profile.cutoff
    this.tone.connect(this.gain)
    this.bed = ctx.createGain()
    this.bed.gain.value = 0.3
    this.bed.connect(this.gain)
    const loop = (texture: Texture, output: AudioNode, rate: number) => {
      const source = ctx.createBufferSource()
      source.buffer = bank
      source.loop = true
      source.loopStart = textures.indexOf(texture) * seconds
      source.loopEnd = source.loopStart + seconds
      source.playbackRate.value = rate
      source.connect(output)
      source.start(0, source.loopStart + Math.random() * seconds)
      return source
    }
    this.tip = loop(profile.sound, this.tone, this.pitch * profile.pitch)
    // Offset both the grain position and speed to avoid a repeating beat.
    let backing: Texture = 'rubber'
    if (profile.sound === 'rubber' || profile.sound === 'felt') backing = 'brush'
    if (surface === 'chalk' && profile.sound === 'rubber') backing = 'chalk'
    this.body = loop(backing, this.bed, surfaces[surface][0] * 0.81)
    this.tip.onended = () => this.gain.disconnect()
  }

  move(level: number, pitch: number, cutoff: number, body: number, resonance: number, hold: number) {
    const now = this.ctx.currentTime
    smooth(this.tip.playbackRate, this.pitch * this.profile.pitch * pitch, now)
    smooth(this.tone.frequency, cutoff, now)
    smooth(this.body.playbackRate, resonance, now)
    smooth(this.bed.gain, body, now)
    const amp = this.gain.gain
    amp.cancelScheduledValues(now)
    amp.setTargetAtTime(level, now, 0.009)
    amp.setTargetAtTime(0, now + hold, 0.012)
    // A later move extends both stops. After a pause, start fresh voices.
    this.expires = now + hold + 0.09
    this.tip.stop(this.expires)
    this.body.stop(this.expires)
  }

  catchFelt(rate: number) {
    const sound = this.ctx.createBufferSource()
    sound.buffer = this.bank
    sound.playbackRate.value = rate * between(0.89, 1.14)
    const amount = this.ctx.createGain()
    amount.gain.value = between(0.86, 1.24)
    sound.connect(amount).connect(this.gain)
    const start = textures.length * seconds + Math.floor(Math.random() * 6) * 0.1
    sound.start(0, start, 0.1)
    this.slip = sound
  }

  release() {
    const now = this.ctx.currentTime
    if (this.expires <= now) return
    const amp = this.gain.gain
    amp.cancelScheduledValues(now)
    amp.setTargetAtTime(0, now, 0.006)
    this.tip.stop(now + 0.042)
    this.body.stop(now + 0.042)
    this.slip?.stop(now + 0.042)
  }
}

export class DrawingAudio {
  source = ''
  private bank?: AudioBuffer
  private voice?: Friction
  private speed = 0
  private pressure = 0.5
  private dx = 0
  private dy = 0
  private lastMove = -1
  private nextSlip = 0
  private distance = 0
  private profile = pen
  private surface: SurfaceID = 'fabric'
  private width = 0
  private texture = 0

  async load(ctx: AudioContext) {
    this.nextSlip = 0
    if (this.bank || !this.source) return
    const data = atob(this.source.slice(this.source.indexOf(',') + 1))
    const bytes = new Uint8Array(data.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = data.charCodeAt(i)
    this.bank = await ctx.decodeAudioData(bytes.buffer)
  }

  begin(tool: Instrument, surface: SurfaceID, pressure: number, size: number, texture: number) {
    this.stop()
    this.profile = tipFor(tool)
    this.surface = surface
    this.pressure = limit(pressure)
    this.width = Math.min(1, Math.sqrt(size / 32))
    this.texture = limit(texture / 100)
    this.lastMove = -1
    this.dx = this.dy = this.distance = 0
  }

  move(
    ctx: AudioContext,
    dx: number,
    dy: number,
    ms: number,
    pressure: number,
    volume: number,
    preview = false,
  ) {
    if (!this.bank || ctx.state !== 'running') return
    const distance = Math.hypot(dx, dy)
    if (distance < 0.25) return
    const now = ctx.currentTime
    const dt = Math.max(2, Math.min(52, ms))
    const v = Math.min(1650, (distance * 1000) / dt)
    const blend = now - this.lastMove > 0.095 ? 1 : -Math.expm1(-dt / 31)
    this.speed += (v - this.speed) * blend
    this.pressure += (limit(pressure) - this.pressure) * blend
    // Compare this tangent with the smoothed direction. The tip loses
    // speed reversing a stroke and catches more strongly across wood grain.
    const x = dx / distance
    const y = dy / distance
    const turn = now - this.lastMove > 0.095 ? 0 : limit(-(this.dx * x + this.dy * y))
    this.dx += (x - this.dx) * blend
    this.dy += (y - this.dy) * blend
    this.distance += distance
    const board = this.surface
    const [resonance, brightness] = surfaces[board]
    const grit = contacts[board].grain
    const across = Math.abs(y) * (board === 'wood' ? 0.21 : 0.07)
    const force = this.pressure
    const energy = this.speed / (this.speed + 320)
    const tool = this.profile
    const amount =
      tool.level * volume * energy * (0.43 + force) *
      (0.75 + grit * 0.32 + this.width * 0.15 + across) * (1 - turn * 0.54)
    const rate = 0.77 + energy * 0.45 - 0.07 * force
    const cutoff =
      tool.cutoff * brightness * (0.65 + energy * 0.54 + this.texture * 0.2 - this.width * 0.2)
    if (!this.voice || now >= this.voice.expires)
      this.voice = new Friction(ctx, this.bank, tool, board)
    this.voice.move(
      amount,
      rate,
      cutoff,
      0.16 + this.width * 0.17 + grit * 0.1 + across,
      resonance * (0.56 + 0.36 * energy),
      preview ? 0.19 : 0.043,
    )
    if (
      tool.sound === 'felt' &&
      (board === 'white' || board === 'glass') &&
      now >= this.nextSlip &&
      force > 0.22 &&
      this.speed > 110 &&
      ((turn > 0.32 && this.distance > 34) || this.distance > 330)
    ) {
      this.voice.catchFelt(board === 'glass' ? 1.19 : 1)
      this.distance = 0
      this.nextSlip = now + between(0.28, 0.61)
    }
    this.lastMove = now
  }

  stop() {
    this.voice?.release()
    this.voice = undefined
  }
}
