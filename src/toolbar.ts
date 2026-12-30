import { icon, type Icon } from './icons'
import { clamp, rad, isPhoto, isWriting } from './model'
import { adjustment } from './adjust'
import type { Piece } from './piece'
import { writingTools, placePalette } from './note-tools'

const labels = {
  more: 'Typography and size',
  size: 'Size and finish',
  pin: 'Unpin object',
  copy: 'Duplicate',
  preview: 'Preview image',
  replace: 'Replace image',
  crop: 'Crop and reposition',
  edit: 'Edit writing',
  delete: 'Remove',
  level: 'Straighten',
  cancel: 'Cancel',
  done: 'Done',
  confirm: 'Remove',
}
export type Action = keyof typeof labels
export type Mode = 'normal' | 'crop' | 'size' | 'more' | 'delete'
export const tools = document.querySelector<HTMLElement>('#tools')!
export let syncAdjustment: () => void = () => {}

export function buildTools(
  p: Piece,
  mode: Mode,
  action: (a: Action) => void,
  zoom: () => void,
  format: () => void,
  before: () => () => void,
) {
  tools.replaceChildren()
  const i = p.item
  syncAdjustment = () => {}
  tools.classList.toggle('note-tools', isWriting(i) && mode === 'normal' && !i.pinned)
  const adjusting = mode === 'crop' || mode === 'size' || mode === 'more'
  tools.classList.toggle('adjust', adjusting)
  tools.removeAttribute('data-tab')
  function add(a: Action) {
    const button = document.createElement('button')
    button.dataset.action = a
    const name =
      a === 'edit'
        ? i.type === 'polaroid'
          ? 'Edit caption'
          : i.type === 'letter'
            ? 'Open letter'
            : 'Edit ' + i.type
        : labels[a]
    button.title = name
    button.setAttribute('aria-label', name)
    button.innerHTML = a === 'confirm' ? 'Remove' : icon(a as Icon)
    button.onclick = () => action(a)
    tools.append(button)
  }
  if (mode === 'delete') {
    add('cancel')
    add('confirm')
  } else if (i.pinned) {
    add('pin')
    add('copy')
  } else if (adjusting) {
    syncAdjustment = adjustment(
      tools,
      p,
      action,
      zoom,
      mode === 'crop' ? 'Crop' : mode === 'more' ? 'Type' : 'Size',
    )
  } else if (isWriting(i)) {
    writingTools(tools, p, action, format, before)
  } else {
    if (i.type !== 'photo') add('edit')
    if (isPhoto(i)) {
      add('preview')
      add('replace')
      add('crop')
    }
    add('size')
    add('copy')
    add('level')
    add('delete')
  }
  tools.hidden = false
  positionTools(p)
}

// Position handles at the two most accessible corners if the usual
// top-right or bottom-right corner has been placed beyond the fabric.
export function positionTools(p: Piece) {
  const i = p.item,
    b = p.layout,
    scale = b.scale(i)
  const center = b.center(i)
  const x = center.x + b.offsetX,
    y = center.y + b.offsetY
  const halfW = (i.width * scale) / 2 + 5,
    halfH = (i.height * scale) / 2 + 5
  const c = Math.cos(rad(i.angle)),
    s = Math.sin(rad(i.angle))
  const width = b.viewportWidth,
    height = b.viewportHeight
  const corners = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ].map(([sx, sy]) => {
    const cx = x + sx * halfW * c - sy * halfH * s,
      cy = y + sy * halfH * c + sx * halfW * s
    return { sx, sy, cx, cy, room: Math.min(cx, cy, width - cx, height - cy) }
  })
  const used = new Set<number>()
  for (const which of ['resize', 'rotate']) {
    const handle = p.el.querySelector<HTMLElement>('.' + which)!
    const desired = which === 'resize' ? 1 : -1
    const scores = corners.map(({ room, sx, sy }, n) =>
      used.has(n) ? -Infinity : Math.min(room, 20) + (sy === desired ? 4 : 0) + (sx === 1 ? 3 : 0),
    )
    const n = scores.indexOf(Math.max(...scores))
    const { sx, sy, cx, cy } = corners[n]
    used.add(n)
    handle.classList.toggle('flip-x', sx < 0)
    handle.classList.toggle('flip-y', sy !== desired)
    const dx = clamp(cx, 18, width - 18) - cx,
      dy = clamp(cy, 18, height - 18) - cy
    handle.style.transform = `translate(${dx * c + dy * s}px,${dy * c - dx * s}px)`
  }
  const h = tools.offsetHeight,
    w = tools.offsetWidth
  const extent = Math.abs(c) * halfH + Math.abs(s) * halfW
  let top = y + extent + 21
  if (top + h + 7 > height) top = y - extent - 21 - h
  if (top < 6) {
    // On large notes prefer the open side over covering the writing.
    const span = Math.abs(c) * halfW + Math.abs(s) * halfH
    const side = x + span + 19 + w + 6 < width ? x + span + 19 : x - span - 19 - w
    if (side >= 6) {
      tools.style.left = side + 'px'
      tools.style.top = clamp(y - h / 2, 6, height - h - 6) + 'px'
      placePalette(tools)
      return
    }
    top = y > height / 2 ? 6 : height - h - 6
  }
  let left = clamp(x - w / 2, 6, width - w - 6)
  const switchBox = document.querySelector('#switch')!.getBoundingClientRect()
  const surface = tools.parentElement!.getBoundingClientRect()
  if (left + w > switchBox.left - surface.left - 5 && top < switchBox.bottom - surface.top + 5) {
    left = Math.max(6, switchBox.left - surface.left - 6 - w)
  }
  tools.style.left = left + 'px'
  tools.style.top = top + 'px'
  placePalette(tools)
}
