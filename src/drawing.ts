import { type Item, type Layout, clamp } from './model'
import { sound } from './sound'
import {
  curve,
  maskStroke,
  strokeNode,
  svg,
  type Drawing,
  type Point,
  type Stroke,
  type Cut,
} from './drawing-art'
import { drawingBar } from './drawing-bar'
import {
  isChalk,
  isEraser,
  isShape,
  type Instrument,
  type StrokeStyle,
  type Tool,
} from './drawing-tools'
import './drawing.css'

export { instruments } from './drawing-tools'
export { sanitizeDrawing, type Drawing } from './drawing-art'
export type DrawingResult = {
  drawing: Drawing
  x: number
  y: number
  width: number
  height: number
}

// Placement updates never rebuild SVGs. Stroke data is immutable after a drawing
// is saved, so rotating and scaling even a detailed drawing is a CSS operation.
const rendered = new WeakMap<HTMLElement, Drawing>()
export function renderDrawing(i: Item, face: HTMLElement) {
  const drawing = i.drawing
  if (!drawing || rendered.get(face) === drawing) return
  const art = svg('svg', {
    class: 'drawing-art',
    viewBox: drawing.box.join(' '),
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
    width: '100%',
    height: '100%',
  })
  for (const stroke of drawing.strokes) art.append(strokeNode(stroke, false))
  face.replaceChildren(art)
  rendered.set(face, drawing)
}

type Drag = {
  id: number
  mode: 'draw' | 'move' | 'select' | 'erase'
  tool: Instrument
  points: Point[]
  style: StrokeStyle
  previous: PointerEvent
  inverse: DOMMatrix
  preview?: SVGGElement
  cuts: Map<number, SVGPathElement>
  removed: Set<number>
  additive: boolean
  frame: number
}

const rounded = (value: number) => Math.round(value * 100) / 100
function offset(stroke: Stroke, dx: number, dy: number): Stroke {
  const translate = ([x, y, p]: Point): Point => [x + dx, y + dy, p]
  return {
    ...stroke,
    points: stroke.points.map(translate),
    cuts: stroke.cuts?.map((c) => ({ ...c, points: c.points.map(translate) })),
  }
}
function alignPoint(start: Point, end: Point, tool: Instrument) {
  const dx = end[0] - start[0],
    dy = end[1] - start[1]
  if (tool === 'rect' || tool === 'ellipse') {
    const side = Math.max(Math.abs(dx), Math.abs(dy))
    end[0] = start[0] + side * Math.sign(dx || 1)
    end[1] = start[1] + side * Math.sign(dy || 1)
  } else {
    const angle = (Math.round((Math.atan2(dy, dx) * 4) / Math.PI) * Math.PI) / 4
    const length = Math.hypot(dx, dy)
    end[0] = rounded(start[0] + Math.cos(angle) * length)
    end[1] = rounded(start[1] + Math.sin(angle) * length)
  }
}
function bounds(nodes: SVGGElement[], strokes: Stroke[], selected?: Set<number>) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  nodes.forEach((node, id) => {
    if (selected && !selected.has(id)) return
    const b = node.getBBox()
    const pad = strokes[id].size * 0.9
    left = Math.min(left, b.x - pad)
    right = Math.max(right, b.x + b.width + pad)
    top = Math.min(top, b.y - pad)
    bottom = Math.max(bottom, b.y + b.height + pad)
  })
  return new DOMRect(left, top, right - left, bottom - top)
}

export function startDrawing(
  surface: HTMLElement,
  layout: Layout,
  finish: (value?: DrawingResult) => void,
  item?: Item,
  initialTool?: string,
) {
  const material = document.documentElement.dataset.surface || 'fabric'
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches
  const controller = new AbortController()
  const { signal } = controller
  const host = surface.closest<HTMLElement>('#view') ?? surface
  const overlay = document.createElement('div')
  overlay.id = 'drawing'
  overlay.setAttribute('role', 'group')
  overlay.setAttribute('aria-label', 'Drawing editor')
  const ui = document.createElement('div')
  ui.id = 'draw-ui'
  const original = item?.drawing
  const width = layout.width,
    height = layout.height
  const canvas = svg('svg', {
    id: 'drawing-sheet',
    viewBox: '0 0 ' + width + ' ' + height,
    preserveAspectRatio: 'none',
    'aria-label': 'Draw on board',
  })
  const stage = svg('g')
  // Keep the drawing in its original coordinate system while editing, even
  // when the user has rotated, stretched or moved the finished piece.
  const transform = new DOMMatrix()
  if (original && item) {
    const [x, y, w, h] = original.box
    const scale = layout.scale(item)
    const center = layout.center(item)
    transform
      .translateSelf(center.x, center.y)
      .rotateSelf(item.angle)
      .scaleSelf((item.width * scale) / w, (item.height * scale) / h)
      .translateSelf(-x - w / 2, -y - h / 2)
    stage.setAttribute('transform', transform.toString())
  }
  const units = 1 / Math.sqrt(Math.abs(transform.a * transform.d - transform.b * transform.c))
  const tip = svg('circle', {
    r: 1,
    cx: 0,
    cy: 0,
    class: 'draw-cursor',
    'vector-effect': 'non-scaling-stroke',
    visibility: 'hidden',
  })
  const outline = svg('rect', {
    class: 'draw-outline',
    visibility: 'hidden',
    'vector-effect': 'non-scaling-stroke',
  })
  const layer = svg('g')
  stage.append(layer, outline, tip)
  canvas.append(stage)
  overlay.append(canvas)
  surface.append(overlay)
  host.append(ui)
  surface.classList.add('is-drawing')

  let drag: Drag | undefined
  let strokes = original?.strokes.slice() ?? []
  const before: Stroke[][] = [],
    after: Stroke[][] = []
  let nodes: SVGGElement[] = []
  const selected = new Set<number>()
  let selectedBox: DOMRect | undefined
  const bar = drawingBar(ui, material, initialTool, {
    finish: complete,
    undo: () => history(before, after),
    redo: () => history(after, before),
    clear: () => {
      selected.clear()
      sync()
    },
    remove: () => {
      if (selected.size) commit(strokes.filter((_, i) => !selected.has(i)))
    },
    copy: () => {
      if (!selected.size) return
      const next = strokes.slice()
      for (const index of selected) next.push(offset(strokes[index], units * 12, units * 12))
      selected.clear()
      for (let n = strokes.length; n < next.length; n++) selected.add(n)
      commit(next, true)
    },
    update: (change) => {
      if (!selected.size) return
      if (change.size !== undefined) change.size *= units
      commit(
        strokes.map((s, n) => (selected.has(n) ? { ...s, ...change } : s)),
        true,
      )
    },
  })

  function sync(loadStyle = false) {
    let source: StrokeStyle | undefined
    selectedBox = undefined
    if (selected.size) {
      const b = (selectedBox = bounds(nodes, strokes, selected))
      const pad = 4 * units
      outline.setAttribute('x', String(b.x - pad))
      outline.setAttribute('y', String(b.y - pad))
      outline.setAttribute('width', String(b.width + 2 * pad))
      outline.setAttribute('height', String(b.height + 2 * pad))
      const stroke = strokes[[...selected][0]]
      if (loadStyle) source = { ...stroke, size: stroke.size / units }
    }
    outline.setAttribute('visibility', selected.size ? 'visible' : 'hidden')
    nodes.forEach((node, n) => node.classList.toggle('draw-picked', selected.has(n)))
    bar.state(
      !!before.length,
      !!after.length,
      !!strokes.length || !!original,
      selected.size,
      source,
    )
  }
  // History entries share unchanged stroke records, not bitmap snapshots.
  function setStrokes(next: Stroke[], keep = false) {
    if (!keep) selected.clear()
    const old = new Map(strokes.map((s, n) => [s, nodes[n]]))
    strokes = next
    nodes = strokes.map((s) => old.get(s) ?? strokeNode(s, true))
    layer.replaceChildren(...nodes)
    sync(keep)
  }
  function history(from: Stroke[][], to: Stroke[][]) {
    if (drag || !from.length) return
    to.push(strokes)
    setStrokes(from.pop()!)
  }
  function commit(next: Stroke[], keep = false) {
    before.push(strokes)
    if (before.length > 100) before.shift()
    after.length = 0
    setStrokes(next, keep)
  }
  function result(): DrawingResult | undefined {
    if (!strokes.length) {
      if (!item || !original) return
      return {
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        drawing: { box: original.box, strokes: [] },
      }
    }
    if (original && item && !before.length)
      return { x: item.x, y: item.y, width: item.width, height: item.height, drawing: original }
    const b = bounds(nodes, strokes)
    const cx = b.x + b.width / 2,
      cy = b.y + b.height / 2
    const center = transform.transformPoint(new DOMPoint(cx, cy))
    const w = Math.max(34 * units, b.width + 6 * units),
      h = Math.max(34 * units, b.height + 6 * units)
    return {
      drawing: { box: [cx - w / 2, cy - h / 2, w, h], strokes },
      x: center.x / width,
      y: center.y / height,
      width: (w * Math.hypot(transform.a, transform.b)) / layout.base,
      height: (h * Math.hypot(transform.c, transform.d)) / layout.base,
    }
  }
  function complete(save: boolean) {
    if (signal.aborted) return
    if (drag) endStroke(!save)
    const value = save ? result() : undefined
    controller.abort()
    bar.cleanup()
    surface.classList.remove('is-drawing')
    overlay.remove()
    ui.remove()
    finish(value)
  }
  nodes = strokes.map((s) => strokeNode(s, true))
  layer.append(...nodes)
  sync()

  // Hit testing only uses the smooth centre path, independent of how many
  // flecks, bristles or highlights a material needs for rendering.
  type Target = { index: number; path: SVGPathElement; box: DOMRect }
  let targets: Target[] = []
  function prepareTargets(size: number) {
    targets = nodes.map((node, index) => {
      const path = node.firstElementChild as SVGPathElement
      const diameter = strokes[index].size + size
      path.setAttribute('stroke-width', String(diameter))
      const { x, y, width, height } = path.getBBox()
      return {
        index,
        path,
        box: new DOMRect(x - diameter / 2, y - diameter / 2, width + diameter, height + diameter),
      }
    })
  }
  function hits([x, y]: Point) {
    const point = new DOMPoint(x, y)
    return targets.filter(
      ({ path, box }) =>
        x >= box.left &&
        x <= box.right &&
        y >= box.top &&
        y <= box.bottom &&
        path.isPointInStroke(point),
    )
  }
  function lasso(g: Drag) {
    const points = g.points
    if (!g.additive) selected.clear()
    const picked: number[] = []
    const distance = Math.hypot(points[0][0] - points.at(-1)![0], points[0][1] - points.at(-1)![1])
    if (points.length < 4 && distance < 5 * units) {
      const target = hits(points[0]).at(-1)
      if (target) picked.push(target.index)
    } else {
      const polygon = svg('path', { d: curve(points, 0) + 'Z', fill: 'transparent' })
      stage.append(polygon)
      for (const { index, path } of targets) {
        const length = path.getTotalLength()
        const count = clamp(Math.ceil(length / (6 * units)), 1, 160)
        for (let j = 0; j <= count; j++) {
          if (polygon.isPointInFill(path.getPointAtLength((length * j) / count))) {
            picked.push(index)
            break
          }
        }
      }
      polygon.remove()
    }
    for (const index of picked) {
      if (selected.has(index) && g.additive) selected.delete(index)
      else selected.add(index)
    }
    sync(true)
  }
  function cutFor(g: Drag, index: number): Cut {
    return { size: g.style.size, points: g.points, dust: isChalk(strokes[index].tool) }
  }
  function erase(g: Drag, start: Point, end: Point) {
    const dx = end[0] - start[0],
      dy = end[1] - start[1]
    const steps = clamp(Math.ceil(Math.hypot(dx, dy) / (g.style.size * 0.42)), 1, 512)
    for (let n = 1; n <= steps; n++) {
      const point: Point = [start[0] + (dx * n) / steps, start[1] + (dy * n) / steps, 0.5]
      for (const { index } of hits(point)) {
        if (g.tool === 'stroke-eraser') {
          g.removed.add(index)
          nodes[index].setAttribute('visibility', 'hidden')
        } else if (!g.cuts.has(index)) {
          g.cuts.set(index, maskStroke(nodes[index], cutFor(g, index), strokes[index]))
        }
      }
    }
  }

  function preview(g: Drag) {
    if (drag !== g) return
    g.frame = 0
    const pts = g.points
    const last = pts.at(-1)!
    if (g.mode === 'erase') {
      if (g.cuts.size) {
        const path = curve(pts)
        for (const cut of g.cuts.values()) cut.setAttribute('d', path)
      }
      return
    }
    if (g.mode === 'move') {
      const translate = 'translate(' + (last[0] - pts[0][0]) + ' ' + (last[1] - pts[0][1]) + ')'
      for (const index of selected) nodes[index].setAttribute('transform', translate)
      outline.setAttribute('transform', translate)
      return
    }
    g.preview?.remove()
    if (g.mode === 'select') {
      g.preview = svg('g')
      g.preview.append(
        svg('path', {
          d: curve(pts, 0) + 'Z',
          class: 'draw-outline',
          'vector-effect': 'non-scaling-stroke',
        }),
      )
    } else {
      // Bound live-preview work for very long continuous stylus strokes. The
      // saved path uses every retained sample, including pressure readings.
      const step = Math.ceil(pts.length / 1450)
      const points = step === 1 ? pts : pts.filter((_, n) => n % step === 0 || n === pts.length - 1)
      g.preview = strokeNode({ ...g.style, tool: g.tool as Tool, points }, false, true)
    }
    stage.insertBefore(g.preview, tip)
  }

  let lastDust = 0
  function dust(x: number, y: number, tool: Instrument, color: string) {
    if (quiet || (!isChalk(tool) && !(isEraser(tool) && material === 'chalk'))) return
    const now = performance.now()
    if (now - lastDust < 45) return
    lastDust = now
    for (let j = 0; j < 3; j++) {
      const fleck = svg('circle', {
        cx: x,
        cy: y,
        r: (0.4 + Math.random()) * units,
        stroke: 'none',
        fill: isEraser(tool) ? '#fef4dd' : color,
      })
      stage.append(fleck)
      const vx = (Math.random() - 0.5) * 22,
        vy = -Math.random() * 9
      const frames = Array.from({ length: 6 }, (_, n) => {
        const t = n / 5
        return {
          opacity: 0.65 * (1 - t),
          transform: 'translate(' + vx * t * units + 'px,' + (vy * t + 29 * t * t) * units + 'px)',
        }
      })
      const animation = fleck.animate(frames, { duration: 300 + Math.random() * 240 })
      animation.onfinish = () => fleck.remove()
    }
  }
  function where(e: PointerEvent, inverse: DOMMatrix): Point {
    const p = {
      x: inverse.a * e.clientX + inverse.c * e.clientY + inverse.e,
      y: inverse.b * e.clientX + inverse.d * e.clientY + inverse.f,
    }
    return [rounded(p.x), rounded(p.y), e.pointerType === 'pen' ? clamp(e.pressure, 0.08, 1) : 0.65]
  }
  function cursor(point: Point, e: PointerEvent) {
    const tool = drag?.tool ?? bar.tool
    const visible = tool !== 'lasso' && e.pointerType !== 'touch'
    tip.setAttribute('visibility', visible ? 'visible' : 'hidden')
    if (!visible) return
    tip.setAttribute('cx', String(point[0]))
    tip.setAttribute('cy', String(point[1]))
    tip.setAttribute('r', String(Math.max(1.5, bar.style.size / 2) * units))
    tip.setAttribute('fill', isEraser(tool) ? 'transparent' : bar.style.color)
  }
  function down(e: PointerEvent) {
    if (drag || !e.isPrimary || !(e.button === 0 || e.button === 5)) return
    const inverse = stage.getScreenCTM()?.inverse()
    if (!inverse) return
    e.preventDefault()
    bar.close()
    canvas.setPointerCapture(e.pointerId)
    const tool = e.button === 5 ? 'eraser' : bar.tool
    const start = where(e, inverse)
    const style = { ...bar.style, size: (e.button === 5 ? 26 : bar.style.size) * units }
    let mode: Drag['mode'] = 'draw'
    if (isEraser(tool)) {
      prepareTargets(style.size)
      mode = 'erase'
    } else if (tool === 'lasso') {
      prepareTargets(9 * units)
      const b = selectedBox
      mode =
        !e.shiftKey &&
        b &&
        start[0] >= b.left &&
        start[0] <= b.right &&
        start[1] >= b.top &&
        start[1] <= b.bottom
          ? 'move'
          : 'select'
    }
    drag = {
      id: e.pointerId,
      mode,
      tool,
      points: [start],
      style,
      previous: e,
      inverse,
      cuts: new Map(),
      removed: new Set(),
      additive: e.shiftKey,
      frame: 0,
    }
    if (mode === 'erase') erase(drag, start, start)
    sound.unlock()
    if (mode === 'draw' || mode === 'erase')
      sound.touch(tool, start[2], style.size / units, style.texture)
    ui.classList.add('draw-active')
    cursor(start, e)
    preview(drag)
  }
  function sample(g: Drag, e: PointerEvent) {
    const next = where(e, g.inverse)
    const last = g.points.at(-1)!
    const length = Math.hypot(next[0] - last[0], next[1] - last[1]) / units
    if (length < 0.52) return
    const ms = Math.max(2, e.timeStamp - g.previous.timeStamp)
    const speed = (length * 1000) / ms
    g.previous = e
    if (e.pointerType !== 'pen' || e.type === 'pointerup') {
      const target = clamp(0.95 - speed * 0.00048, 0.24, 0.9)
      next[2] = rounded(last[2] * 0.65 + target * 0.35)
    }
    if ((g.mode === 'draw' && isShape(g.tool)) || g.mode === 'move') {
      if (e.shiftKey && g.mode === 'draw') alignPoint(g.points[0], next, g.tool)
      g.points[1] = next
    } else {
      if (g.mode === 'erase') erase(g, last, next)
      g.points.push(next)
    }
    if (g.mode === 'draw' || g.mode === 'erase') {
      dust(next[0], next[1], g.tool, g.style.color)
    }
  }
  function move(e: PointerEvent) {
    if (!drag) {
      const inverse = stage.getScreenCTM()?.inverse()
      if (inverse) cursor(where(e, inverse), e)
      return
    }
    if (e.pointerId !== drag.id) return
    const current = drag
    const prev = current.previous
    for (const event of e.getCoalescedEvents?.() ?? []) sample(current, event)
    sample(current, e)
    // One audio update per delivered move, independent of stylus sampling
    // frequency and board zoom. Keep every retained sample for the artwork.
    if (current.previous !== prev && (current.mode === 'draw' || current.mode === 'erase')) {
      const next = current.previous
      sound.trace(
        next.clientX - prev.clientX,
        next.clientY - prev.clientY,
        next.timeStamp - prev.timeStamp,
        next.pointerType === 'pen' ? current.points.at(-1)![2] : 0.6,
      )
    }
    cursor(current.points.at(-1)!, e)
    if (!current.frame) current.frame = requestAnimationFrame(() => preview(current))
  }
  function endStroke(cancel: boolean) {
    if (!drag) return
    const g = drag
    drag = undefined
    if (canvas.hasPointerCapture(g.id)) canvas.releasePointerCapture(g.id)
    cancelAnimationFrame(g.frame)
    g.preview?.remove()
    outline.removeAttribute('transform')
    if (g.mode === 'draw' || g.mode === 'erase') sound.lift(g.tool, g.points.at(-1)![2], cancel)
    ui.classList.remove('draw-active')
    for (const index of g.removed) nodes[index].removeAttribute('visibility')
    for (const cut of g.cuts.values()) cut.remove()
    if (g.mode === 'move') for (const index of selected) nodes[index].removeAttribute('transform')
    if (cancel) return
    const points = g.points
    if (g.mode === 'select') lasso(g)
    else if (g.mode === 'move') {
      if (points.length < 2) return
      const dx = points[1][0] - points[0][0],
        dy = points[1][1] - points[0][1]
      commit(
        strokes.map((s, n) => (selected.has(n) ? offset(s, dx, dy) : s)),
        true,
      )
    } else if (g.mode === 'erase') {
      if (g.removed.size) commit(strokes.filter((_, index) => !g.removed.has(index)))
      else if (g.cuts.size)
        commit(
          strokes.map((s, n) =>
            g.cuts.has(n) ? { ...s, cuts: [...(s.cuts ?? []), cutFor(g, n)] } : s,
          ),
        )
    } else {
      const stroke: Stroke = { ...g.style, tool: g.tool as Tool, points }
      before.push(strokes)
      if (before.length > 100) before.shift()
      after.length = 0
      strokes = [...strokes, stroke]
      const node = strokeNode(stroke, true)
      layer.append(node)
      nodes.push(node)
      bar.remember()
      sync()
    }
  }
  canvas.onpointerdown = down
  canvas.onpointermove = move
  canvas.onpointerleave = () => tip.setAttribute('visibility', 'hidden')
  canvas.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return
    sample(drag, e)
    endStroke(false)
  }
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) endStroke(true)
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  window.addEventListener('blur', () => endStroke(true), { signal })
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing) return
      const field = e.target instanceof HTMLInputElement && e.target.type === 'text'
      const key = e.key.toLowerCase()
      const ctrl = e.ctrlKey || e.metaKey
      if (key === 'escape') {
        if (drag) endStroke(true)
        else if (!bar.close()) {
          if (selected.size) {
            selected.clear()
            sync()
          } else complete(false)
        }
      } else if (field || drag) return
      else if (ctrl && key === 'enter') complete(true)
      else if (ctrl && key === 'z') e.shiftKey ? history(after, before) : history(before, after)
      else if (ctrl && key === 'y') history(after, before)
      else if (ctrl && key === 'a' && bar.tool === 'lasso') {
        strokes.forEach((_, n) => selected.add(n))
        sync(true)
      } else if (selected.size && (key === 'delete' || key === 'backspace')) {
        commit(strokes.filter((_, n) => !selected.has(n)))
      } else if (
        !ctrl &&
        !e.altKey &&
        !(e.target instanceof HTMLSelectElement) &&
        bar.shortcut(key)
      ) {
        // Handled by the drawing controls.
      } else return
      e.preventDefault()
      e.stopPropagation()
    },
    { signal, capture: true },
  )
}
