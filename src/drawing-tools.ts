import { clamp } from './model'

const names = {
  pen: 'Ballpoint pen',
  gel: 'Gel pen',
  fountain: 'Fountain pen',
  pencil: 'Pencil',
  mechanical: 'Mechanical pencil',
  chalk: 'Chalk',
  pastel: 'Soft chalk',
  crayon: 'Crayon',
  marker: 'Marker',
  highlighter: 'Highlighter',
  brush: 'Paintbrush',
  liner: 'Fine liner',
  calligraphy: 'Calligraphy pen',
  line: 'Line',
  arrow: 'Arrow',
  connector: 'Elbow connector',
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  eraser: 'Eraser',
  'stroke-eraser': 'Stroke eraser',
  lasso: 'Freehand selection',
}

export type Instrument = keyof typeof names
export type Tool = Exclude<Instrument, 'eraser' | 'stroke-eraser' | 'lasso'>
export const instruments = (Object.keys(names) as Instrument[]).map((id) => ({
  id,
  name: names[id],
}))
export const isTool = (id: string): id is Instrument => Object.hasOwn(names, id)
export const isShape = (id: string) =>
  ['line', 'arrow', 'connector', 'rect', 'ellipse'].includes(id)
export const isChalk = (id: string) => id === 'chalk' || id === 'pastel'
export const isEraser = (id: string) => id === 'eraser' || id === 'stroke-eraser'
export const isDrawingTool = (id: string): id is Tool =>
  isTool(id) && !isEraser(id) && id !== 'lasso'
export const isColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value)

export type StrokeStyle = {
  size: number
  opacity: number
  smoothing: number
  texture: number
  rotation: number
  pressure: boolean
  color: string
  pattern: 'solid' | 'dashed' | 'dotted'
  cap: 'round' | 'square' | 'butt'
  join: 'round' | 'miter' | 'bevel'
}

export const paperInks = [
  '#232730',
  '#186394',
  '#376050',
  '#327f84',
  '#7d4697',
  '#a94a76',
  '#ad3037',
  '#c2702e',
  '#f3cd44',
  '#fff9e0',
]
export const boardInks = [
  '#fff8e3',
  '#ffd779',
  '#f2955b',
  '#ff928c',
  '#ffbbda',
  '#bfa9f7',
  '#91c6ff',
  '#82dddf',
  '#97e5ad',
  '#272520',
]
export function lightSurface(material: string) {
  return ['paper', 'notebook', 'white', 'cork', 'wood'].includes(material)
}
export function defaultTool(material: string): Instrument {
  if (material === 'white' || material === 'glass') return 'marker'
  if (material === 'chalk') return 'chalk'
  if (material === 'paper' || material === 'notebook') return 'pencil'
  if (material === 'blueprint') return 'liner'
  if (material === 'cork') return 'crayon'
  if (material === 'wood') return 'brush'
  return 'pen'
}
export function preset(id: Instrument, material: string): StrokeStyle {
  const darkInk = lightSurface(material)
  const style: StrokeStyle = {
    size: 3,
    opacity: 100,
    smoothing: 52,
    texture: 0,
    rotation: 35,
    pressure: true,
    color: darkInk ? paperInks[0] : boardInks[0],
    pattern: 'solid',
    cap: 'round',
    join: 'round',
  }
  const defaults: Partial<Record<Instrument, Partial<StrokeStyle>>> = {
    pen: { size: material === 'fabric' ? 3 : 2, texture: 8, opacity: 92 },
    gel: { size: 4, smoothing: 72, opacity: 98 },
    fountain: { size: 5, smoothing: 57, rotation: 42 },
    pencil: { size: 3, texture: 68, smoothing: 28, opacity: 86 },
    mechanical: { size: 1.5, texture: 27, smoothing: 36, opacity: 93 },
    chalk: { size: 6, texture: 86, smoothing: 32 },
    pastel: { size: 13, texture: 52, smoothing: 38, opacity: 83 },
    crayon: { size: 9, texture: 74, smoothing: 32, color: darkInk ? '#8b3134' : '#ffc064' },
    marker: {
      size: material === 'glass' ? 6 : 5,
      opacity: material === 'glass' ? 88 : 94,
      smoothing: 70,
      texture: 12,
      color: material === 'white' ? '#184486' : style.color,
    },
    highlighter: {
      size: 19,
      color: '#ffdc42',
      opacity: 45,
      cap: 'square',
      pressure: false,
      texture: 8,
    },
    brush: { size: 12, texture: 16, smoothing: 68 },
    liner: { size: 1.5, pressure: false, smoothing: 65 },
    calligraphy: { size: 11, rotation: 46, cap: 'butt', smoothing: 70 },
    eraser: { size: 27, pressure: false },
    'stroke-eraser': { size: 14, pressure: false },
  }
  return { ...style, ...defaults[id] }
}

export function validStyle(source: Partial<StrokeStyle>, defaults: StrokeStyle): StrokeStyle {
  const number = (value: number | undefined, fallback: number, max = 100, min = 0) =>
    typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback
  const { size, opacity, smoothing, texture, rotation, pressure, color, pattern, cap, join } =
    source
  return {
    size: number(size, defaults.size, 500, 0.05),
    opacity: number(opacity, defaults.opacity, 100, 1),
    smoothing: number(smoothing, defaults.smoothing),
    texture: number(texture, defaults.texture),
    rotation: number(rotation, defaults.rotation, 180),
    pressure: typeof pressure === 'boolean' ? pressure : defaults.pressure,
    color: isColor(color) ? color : defaults.color,
    pattern:
      pattern === 'solid' || pattern === 'dashed' || pattern === 'dotted'
        ? pattern
        : defaults.pattern,
    cap: cap === 'square' || cap === 'round' || cap === 'butt' ? cap : defaults.cap,
    join: join === 'round' || join === 'miter' || join === 'bevel' ? join : defaults.join,
  }
}
