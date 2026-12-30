// Strokes stay in local coordinates. Dragging, rotating or resizing the drawing
// never resamples its original points or its chalk texture.
import {
  isChalk,
  isDrawingTool,
  isShape,
  preset,
  validStyle,
  type Tool,
  type StrokeStyle,
} from './drawing-tools'
export type Point = [number, number, number] // x, y, pressure
export type Cut = { size: number; points: Point[]; dust: boolean }
export type Stroke = StrokeStyle & { tool: Tool; points: Point[]; cuts?: Cut[] }
export type Drawing = { box: [number, number, number, number]; strokes: Stroke[] }

// Rebuild imported vectors from the finite, typed properties used by the renderer.
// SVG markup, event handlers, URLs and arbitrary CSS are never stored as input.
export function sanitizeDrawing(value: unknown): Drawing | undefined {
  const v = value as Partial<Drawing> | null
  const finite = (n: unknown): n is number =>
    typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e7
  if (
    !v ||
    !Array.isArray(v.box) ||
    v.box.length !== 4 ||
    !v.box.every(finite) ||
    v.box[2] <= 0 ||
    v.box[3] <= 0 ||
    !Array.isArray(v.strokes)
  )
    return
  const strokes: Stroke[] = []
  function validPoints(points: unknown): points is Point[] {
    return (
      Array.isArray(points) &&
      points.length > 0 &&
      points.every(
        (p) => Array.isArray(p) && p.length === 3 && p.every(finite) && p[2] >= 0 && p[2] <= 1,
      )
    )
  }
  for (const s of v.strokes) {
    if (!s || typeof s.tool !== 'string' || !isDrawingTool(s.tool) || !validPoints(s.points)) return
    const stroke: Stroke = {
      ...validStyle(s, preset(s.tool, 'paper')),
      tool: s.tool,
      points: s.points,
    }
    if (s.cuts !== undefined) {
      if (!Array.isArray(s.cuts)) return
      stroke.cuts = []
      for (const cut of s.cuts) {
        if (!cut || !validPoints(cut.points) || !finite(cut.size) || cut.size <= 0) return
        stroke.cuts.push({ size: cut.size, dust: cut.dust === true, points: cut.points })
      }
    }
    strokes.push(stroke)
  }
  return { box: v.box, strokes }
}

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value))
  return element
}

const round = (v: number) => Math.round(v * 100) / 100
const xy = (x: number, y: number) => round(x) + ' ' + round(y)
type Vertex = readonly [number, number, ...number[]]

// A quadratic through midpoints keeps an ink line continuous at every join,
// even when a mouse only provides a few samples per frame.
export function curve(points: Vertex[], smoothing = 100) {
  const [x, y] = points[0]
  let path = 'M' + xy(x, y)
  if (points.length === 1) return path + 'l.01 0'
  const k = Math.min(1, smoothing / 72) * 0.5
  for (let j = 1; j + 1 < points.length; j++) {
    const [a, b] = points[j]
    const [u, v] = points[j + 1]
    if (k < 0.5) path += 'L' + xy(a + (points[j - 1][0] - a) * k, b + (points[j - 1][1] - b) * k)
    if (k) path += 'Q' + xy(a, b) + ' ' + xy(a + (u - a) * k, b + (v - b) * k)
  }
  const last = points[points.length - 1]
  return path + 'L' + xy(last[0], last[1])
}

export function strokePath({ points, size, tool, smoothing }: Stroke) {
  if (points.length < 2) return curve(points)
  const [x, y] = points[0]
  const [a, b] = points[points.length - 1]
  const dx = a - x,
    dy = b - y
  const line = 'M' + xy(x, y) + 'L' + xy(a, b)
  if (tool === 'line') return line
  if (tool === 'connector') return 'M' + xy(x, y) + 'H' + round((x + a) / 2) + 'V' + b + 'H' + a
  if (tool === 'arrow') {
    const angle = Math.atan2(dy, dx)
    const length = Math.min(Math.hypot(dx, dy) * 0.54, 10 + size * 2.4)
    const wing = (angle: number) => xy(a - length * Math.cos(angle), b - length * Math.sin(angle))
    return line + 'M' + wing(angle - 0.53) + 'L' + xy(a, b) + 'L' + wing(angle + 0.53)
  }
  if (tool === 'rect') return 'M' + xy(x, y) + 'H' + a + 'V' + b + 'H' + x + 'Z'
  if (tool === 'ellipse') {
    if (!dx || !dy) return line
    const middle = (b + y) / 2
    const arc = 'A' + xy(Math.abs(dx / 2), Math.abs(dy / 2)) + ' 0 1 0 '
    return 'M' + xy(x, middle) + arc + xy(a, middle) + arc + xy(x, middle) + 'Z'
  }
  return curve(points, smoothing)
}

// Sweep a soft nib along the path. Its width follows actual pen pressure,
// or the speed of the stroke when using a mouse or a finger.
function brushPath({ points, size, tool, rotation, pressure: enabled, smoothing }: Stroke) {
  const left: Vertex[] = [],
    right: Vertex[] = []
  for (let n = 0; n < points.length; n++) {
    const [x, y, pressure] = points[n]
    const [a, b] = points[Math.max(0, n - 1)]
    const [u, v] = points[Math.min(points.length - 1, n + 1)]
    const angle = Math.atan2(v - b, u - a)
    const p = enabled ? pressure : 0.74
    const nib = Math.abs(Math.sin(angle + (rotation * Math.PI) / 180))
    const taper = Math.min(1, (n + 1) / 3, (points.length - n) / 3)
    let r = size * (0.26 + 0.35 * p)
    if (tool === 'brush') r = size * (0.07 + 0.58 * p) * (0.38 + 0.62 * taper)
    if (tool === 'fountain') r = size * (0.24 + 0.36 * p) * (0.44 + 0.56 * nib)
    if (tool === 'calligraphy') r = size * (0.36 + 0.21 * p) * (0.13 + 0.87 * nib)
    const dx = r * Math.sin(angle),
      dy = r * Math.cos(angle)
    left.push([x - dx, y + dy])
    right.push([x + dx, y - dy])
  }
  return curve(left, smoothing) + curve(right.reverse(), smoothing).replace('M', 'L') + 'Z'
}

// Seeded flecks stay fixed as the stroke grows. Slightly offset narrow
// trails let the dark surface show through a dry chalk mark.
function grain(node: SVGGElement, path: string, stroke: Stroke, preview: boolean) {
  const { size, color, tool, texture } = stroke
  const chalk = isChalk(tool)
  let seed = 647
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const flecks = svg('g', {
    stroke: color,
    'stroke-width': Math.max(0.27, size * 0.105),
    opacity: texture / 100,
  })
  const count = chalk ? 14 : tool === 'crayon' ? 10 : 6
  for (let i = 0; i < (preview ? Math.ceil(count * 0.65) : count); i++) {
    const theta = 2.4 * i
    const r = (0.12 + noise() * (chalk ? 0.53 : 0.4)) * size
    const dash = Array.from({ length: 12 }, (_, index) =>
      round(0.18 + noise() * (index % 2 ? size * 0.64 : size * 0.23)),
    )
    flecks.append(
      svg('path', {
        d: path,
        transform: 'translate(' + xy(r * Math.sin(theta), r * Math.cos(theta)) + ')',
        'stroke-dasharray': dash.join(' '),
        opacity: 0.32 + noise() * 0.62,
      }),
    )
  }
  node.append(flecks)
}

let serial = 0
export function maskStroke(node: SVGGElement, cut: Cut, stroke: Stroke) {
  const content = node.querySelector<SVGGElement>('.draw-pigment')!
  let mask = node.querySelector('mask')
  if (!mask) {
    const id = 'draw-cut-' + ++serial
    // Nodes are built before they are mounted, so getBBox() may be empty.
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity
    for (const [x, y] of stroke.points) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    const padding = stroke.size * 4 + 12
    const extent = {
      x: left - padding,
      y: top - padding,
      width: right - left + 2 * padding,
      height: bottom - top + 2 * padding,
    }
    mask = svg('mask', { id, maskUnits: 'userSpaceOnUse', ...extent })
    mask.append(svg('rect', { ...extent, fill: 'white' }))
    node.append(mask)
    content.setAttribute('mask', 'url(#' + id + ')')
  }
  const path = svg('path', {
    d: curve(cut.points),
    stroke: 'black',
    'stroke-width': cut.size,
    opacity: cut.dust ? 0.925 : 1,
  })
  mask.append(path)
  return path
}
export function strokeNode(stroke: Stroke, editable: boolean, preview = false) {
  const node = svg('g', {
    fill: 'none',
    stroke: 'none',
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
    'data-width': stroke.size,
  })
  const path = strokePath(stroke)
  const { tool, size, color, opacity, texture, pattern, cap, join } = stroke
  if (editable) node.append(svg('path', { d: path, stroke: 'transparent', 'stroke-width': size }))
  const ink = svg('g', {
    class: 'draw-pigment',
    opacity: opacity / 100,
    'stroke-linecap': pattern === 'dotted' ? 'round' : cap,
    'stroke-linejoin': join,
  })
  const dashed = pattern !== 'solid'
  const pressure = stroke.pressure && !isShape(tool)
  const variable =
    !dashed &&
    stroke.points.length > 1 &&
    (pressure || ['calligraphy', 'brush', 'fountain'].includes(tool))
  const chalk = isChalk(tool)
  const tone = 1 - texture * (chalk ? 0.0075 : tool === 'crayon' ? 0.0062 : 0.004)
  const line = variable
    ? svg('path', { d: brushPath(stroke), fill: color })
    : svg('path', { d: path, stroke: color, 'stroke-width': size })
  line.setAttribute('opacity', String(tone))
  if (dashed)
    line.setAttribute(
      'stroke-dasharray',
      pattern === 'dashed' ? xy(size * 3.2, size * 2.4) : xy(0.01, Math.max(1, size * 2.3)),
    )
  ink.append(line)
  if (!dashed) {
    if (texture > 0) grain(ink, path, stroke, preview)
    if (tool === 'gel' || tool === 'marker' || tool === 'highlighter') {
      const light = tool === 'gel'
      ink.append(
        svg('path', {
          d: path,
          stroke: light ? '#ffffff' : color,
          'stroke-width': size * (light ? 0.14 : 0.22),
          opacity: light ? 0.38 : 0.34,
          transform: 'translate(0 ' + round(-size * (light ? 0.19 : 0.34)) + ')',
        }),
      )
    }
  }
  node.append(ink)
  for (const cut of stroke.cuts ?? []) maskStroke(node, cut, stroke)
  return node
}
