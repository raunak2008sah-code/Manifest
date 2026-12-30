import './room.css'
import './controls.css'
import { sound } from './sound'
import { icon } from './icons'
import { wireSwitch } from './button'
import { wirePaste } from './paste'
import type { Clip } from './clipboard'
import { previewOpen } from './preview'
import { dismissPalette } from './note-tools'
import { sizePastedNote } from './notes'
import {
  Layout,
  create,
  assignMedia,
  clamp,
  decode,
  type Item,
  type Kind,
  type Media,
} from './model'
import { Piece, inks } from './piece'
import { Gesture } from './gesture'
import { Repository } from './repository'
import { tools, buildTools, positionTools, type Mode, type Action } from './toolbar'

const room = document.querySelector<HTMLElement>('#room')!
const light = document.querySelector<HTMLButtonElement>('#switch')!
const surface = document.querySelector<HTMLElement>('#surface')!
const pieces = document.querySelector<HTMLElement>('#pieces')!
const zone = document.querySelector<HTMLElement>('#add-zone')!
const add = document.querySelector<HTMLButtonElement>('#add')!
const menu = document.querySelector<HTMLElement>('#menu')!
const files = document.querySelector<HTMLInputElement>('#files')!
const alert = document.querySelector<HTMLElement>('#alert')!
const layout = new Layout()
layout.measure(surface)
let lit = false,
  highest = 0,
  mode: Mode = 'normal'
let selected: Piece | undefined
let gesture: Gesture | undefined
let editing: { piece: Piece; original: Item; fresh: boolean } | undefined
let cropStart: Item | undefined
let alertTimer = 0
function report(message: string) {
  clearTimeout(alertTimer)
  alert.textContent = message
  alert.hidden = false
  alertTimer = window.setTimeout(() => (alert.hidden = true), 9500)
}
alert.onclick = () => (alert.hidden = true)

const repo = new Repository({
  report,
  mount,
  active: (p) =>
    editing?.piece === p || gesture?.piece === p || (selected === p && mode === 'crop'),
  unmount: (p) => {
    if (editing?.piece === p) {
      editing = undefined
      p.endEdit()
    }
    if (gesture?.piece === p) endGesture(true)
    if (selected === p) {
      selected = undefined
      tools.hidden = true
      mode = 'normal'
      cropStart = undefined
    }
  },
})
function mount(i: Item) {
  highest = Math.max(highest, i.z)
  const piece = new Piece(i, layout, () =>
    report('An image could not be displayed. You can replace it from its controls.'),
  )
  pieces.append(piece.el)
  return piece
}
const ready = repo.load()
function createPiece(type: Kind, upload?: Media, paste?: Pick<Clip, 'text' | 'runs'>) {
  const item = create(type, ++highest, upload)
  if (paste) {
    item.text = paste.text
    if (type === 'note') {
      if (paste.runs) item.runs = paste.runs
      sizePastedNote(item, layout)
    }
  }
  layout.start(item, repo.all().length)
  const p = mount(item)
  if (paste && type === 'note') p.fitNote()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    p.el.classList.add('arrive')
    p.face.addEventListener('animationend', () => p.el.classList.remove('arrive'), { once: true })
  }
  repo.attach(p, upload)
  if (!lit) return
  sound.drop(type)
  if (!upload && !paste) {
    select(p)
    edit(p, true)
  } else if (!editing && !gesture) {
    select(p)
  }
}

wirePaste(
  surface,
  async (clip) => {
    sound.unlock()
    if (!lit) light.click()
    menuOpen(false)
    alert.hidden = true
    await ready
    let added = 0
    for (const image of clip.images) {
      try {
        const media = await decode(image)
        createPiece('photo', media, { text: added ? '' : clip.text })
        added++
      } catch {
        report('Could not open a pasted image. Try copying it as a PNG or JPEG.')
      }
    }
    if (!added && clip.text) createPiece('note', undefined, clip)
  },
  report,
)

function menuOpen(open: boolean) {
  menu.hidden = !open
  add.setAttribute('aria-expanded', String(open))
  if (open) sound.menu()
}
wireSwitch(light, (on) => {
  if (!on) {
    endGesture(true)
    select()
  }
  lit = on
  room.classList.toggle('lit', lit)
  pieces.inert = zone.inert = !lit
  menuOpen(false)
  if (on && navigator.storage?.persisted) {
    void navigator.storage
      .persisted()
      .then((saved) => saved || navigator.storage.persist())
      .catch(() => {})
  }
})
add.onclick = (e) => {
  if (e.detail > 1) return
  sound.unlock()
  select()
  menuOpen(menu.hidden)
  if (!e.detail && !menu.hidden) menu.querySelector('button')?.focus()
}
for (const type of ['photo', 'polaroid', 'note', 'text'] as const) {
  const button = document.createElement('button')
  button.innerHTML = icon(type) + type[0].toUpperCase() + type.slice(1)
  button.onclick = () => {
    menuOpen(false)
    if (type === 'photo' || type === 'polaroid') pick(type)
    else createPiece(type)
  }
  menu.append(button)
}

let picker: { type: Kind; replace?: Piece } | undefined
function pick(type: Kind, replace?: Piece) {
  picker = { type, replace }
  files.value = ''
  files.multiple = !replace
  files.click()
}
files.oncancel = () => (picker = undefined)
files.onchange = async () => {
  const task = picker,
    list = Array.from(files.files ?? [])
  picker = undefined
  files.value = ''
  if (!task) return
  // Sequential decoding bounds peak memory for a large multi-select.
  for (const file of list) {
    try {
      const media = await decode(file)
      const p = task.replace
      if (!p) createPiece(task.type, media)
      else if (repo.get(p.item.id) === p && !p.el.inert) {
        if (gesture?.piece === p) endGesture(true)
        if (p === selected && mode === 'crop') {
          finishCrop(false)
          showTools(p)
        }
        assignMedia(p.item, media)
        p.render()
        repo.save(p, 0, media)
      } else {
        URL.revokeObjectURL(media.preview)
        report('The original item changed before replacement. Please choose the image again.')
      }
    } catch {
      report('Could not open this image. Try a JPEG, PNG, WebP or AVIF file.')
    }
  }
}

function select(p?: Piece) {
  if (p === selected && p) return
  if (editing) finishEdit()
  if (selected) {
    if (mode === 'crop') finishCrop(false)
    selected.select(false)
  }
  mode = 'normal'
  selected = p
  tools.hidden = true
  if (!p) return
  menuOpen(false)
  p.stop()
  if (p.item.z < highest) {
    p.item.z = ++highest
    p.el.style.zIndex = String(highest)
    repo.save(p)
  }
  p.select(true)
  showTools(p)
}
function showTools(p: Piece) {
  if (p !== selected || (editing && p.item.type !== 'note') || gesture?.moving) return
  buildTools(
    p,
    mode,
    (action) => {
      if (selected === p) command(p, action)
    },
    () => repo.save(p, 160),
    () => {
      if (selected !== p) return
      p.render()
      p.fitNote()
      positionTools(p)
      repo.save(p, 90)
    },
  )
}
let usingTools = false
tools.addEventListener('pointerdown', (e) => {
  usingTools = true
  if (editing && (e.target as Element).closest('button')) e.preventDefault()
})
function releaseTools() {
  usingTools = false
}
window.addEventListener('pointerup', releaseTools)
window.addEventListener('pointercancel', releaseTools)
function edit(p: Piece, fresh = false) {
  if (p.item.type === 'photo' || editing || mode !== 'normal') return
  p.stop()
  tools.hidden = true
  editing = { piece: p, original: structuredClone(p.item), fresh }
  p.beginEdit(
    () => {
      repo.save(p, 150)
      if (!tools.hidden) positionTools(p)
    },
    (event) => {
      if (
        p.item.type === 'note' &&
        (usingTools || tools.contains(event.relatedTarget as Node | null))
      )
        return
      finishEdit()
    },
  )
  if (p.item.type === 'note') showTools(p)
}
function finishEdit(cancel = false) {
  if (!editing) return
  const { piece: p, original, fresh } = editing
  editing = undefined
  if (cancel) {
    p.item.text = original.text
    p.item.height = original.height
    if (p.item.type === 'note') {
      const { runs, noteStyle, align, fontSize, angle } = original
      Object.assign(p.item, { runs, noteStyle, align, fontSize, angle })
    }
  }
  p.endEdit()
  if ((fresh && cancel) || (p.item.type === 'text' && !p.item.text.trim() && fresh)) {
    select()
    repo.remove(p)
    return
  }
  if (p.item.type === 'text' && !p.item.text.trim()) {
    p.item.text = original.text
    p.render()
  }
  repo.save(p)
  repo.resume(p)
  showTools(p)
}
function finishCrop(cancel: boolean) {
  if (!selected || !cropStart) return
  const p = selected
  if (cancel) {
    const { zoom, panX, panY } = cropStart
    Object.assign(p.item, { zoom, panX, panY })
    p.crop()
  }
  cropStart = undefined
  mode = 'normal'
  p.el.classList.remove('cropping')
  p.crop()
  repo.save(p)
  repo.resume(p)
}
function command(p: Piece, action: Action) {
  const i = p.item
  switch (action) {
    case 'preview':
      p.preview()
      return
    case 'edit':
      edit(p)
      return
    case 'replace':
      pick(i.type, p)
      return
    case 'delete':
      mode = 'delete'
      showTools(p)
      tools.querySelector('button')?.focus({ preventScroll: true })
      return
    case 'confirm':
      if (mode === 'delete') {
        select()
        repo.remove(p)
        add.focus({ preventScroll: true })
      }
      return
    case 'cancel':
    case 'done':
      if (editing?.piece === p) {
        finishEdit(action === 'cancel')
        selected?.el.focus({ preventScroll: true })
        return
      }
      if (mode === 'crop') finishCrop(action === 'cancel')
      mode = 'normal'
      showTools(p)
      p.el.focus({ preventScroll: true })
      return
    case 'crop':
      mode = 'crop'
      cropStart = { ...i }
      p.el.classList.add('cropping')
      p.crop()
      showTools(p)
      tools.querySelector('input')?.focus({ preventScroll: true })
      return
    case 'larger':
    case 'smaller':
      i.fontSize = clamp(
        i.fontSize + (action === 'larger' ? 2 : -2),
        14,
        i.type === 'text' ? 86 : 48,
      )
      break
    case 'color':
      i.color = (i.color + 1) % inks.length
      tools.querySelector<HTMLElement>('[data-action=color]')!.style.color = inks[i.color]
      break
    case 'text':
      i.font = i.font === 'serif' ? 'sans' : i.font === 'sans' ? 'script' : 'serif'
      break
    case 'align':
      i.align = i.align === 'left' ? 'center' : i.align === 'center' ? 'right' : 'left'
      break
    case 'level':
      i.angle = 0
      break
  }
  p.render()
  repo.save(p)
  positionTools(p)
}

function find(target: EventTarget | null) {
  const id = (target as HTMLElement)?.closest<HTMLElement>('.piece')?.dataset.id
  return id ? repo.get(id) : undefined
}
document.addEventListener('pointerdown', (e) => {
  if (tap && find(e.target) !== tap.p) tap = undefined
  if (!lit || previewOpen() || e.button !== 0 || !e.isPrimary || gesture) return
  const target = e.target as HTMLElement
  if (!tools.contains(target)) dismissPalette(tools)
  if (
    zone.contains(target) ||
    tools.contains(target) ||
    light.contains(target) ||
    alert.contains(target) ||
    target.closest('#touch-paste')
  )
    return
  menuOpen(false)
  if (target.closest('textarea')) return
  const p = find(target)
  if (editing) finishEdit()
  if (!p || p.el.inert) {
    select()
    return
  }
  sound.unlock()
  e.preventDefault()
  p.stop()
  select(p)
  if (mode === 'delete') {
    mode = 'normal'
    showTools(p)
  }
  p.el.focus({ preventScroll: true })
  const kind =
    mode === 'crop'
      ? 'pan'
      : target.closest('.resize')
        ? 'resize'
        : target.closest('.rotate')
          ? 'rotate'
          : 'move'
  gesture = new Gesture(p, e, kind)
})
window.addEventListener('pointermove', (e) => {
  if (!gesture) return
  const p = gesture.piece
  gesture.update(
    e,
    () => {
      tools.hidden = true
      p.el.classList.add('moving')
    },
    () => {
      if (selected === p && !gesture && !tools.hidden) positionTools(p)
    },
  )
})
let tap: { p: Piece; at: number; x: number; y: number; kind: Gesture['kind'] } | undefined
function endGesture(cancel = false, e?: PointerEvent) {
  if (!gesture || (e && e.pointerId !== gesture.id)) return
  const g = gesture,
    p = g.piece
  gesture = undefined
  g.end(cancel, e?.timeStamp)
  p.el.classList.remove('moving')
  if (g.moving) {
    tap = undefined
    repo.save(p)
    showTools(p)
  } else if (!cancel && e && mode === 'normal') {
    const double =
      tap?.p === p &&
      tap.kind === g.kind &&
      e.timeStamp - tap.at < 425 &&
      Math.hypot(tap.x - e.clientX, tap.y - e.clientY) < (e.pointerType === 'touch' ? 24 : 8)
    if (double && g.kind === 'rotate') command(p, 'level')
    if (g.kind === 'move') {
      if (double && p.item.type === 'photo') p.preview()
      else if (
        double ||
        (p.item.type === 'polaroid' &&
          document.elementFromPoint(e.clientX, e.clientY)?.closest('.copy'))
      )
        edit(p)
    }
    tap = double ? undefined : { p, at: e.timeStamp, x: e.clientX, y: e.clientY, kind: g.kind }
  }
  repo.resume(p)
}
window.addEventListener('pointerup', (e) => endGesture(false, e))
window.addEventListener('pointercancel', (e) => endGesture(true, e))
pieces.addEventListener('lostpointercapture', (e) => endGesture(true, e))
window.addEventListener('blur', () => endGesture(true))

document.addEventListener('focusin', (e) => {
  const p = find(e.target)
  if (lit && p && p !== selected && !gesture) select(p)
  if (!zone.contains(e.target as Node)) menuOpen(false)
})
document.addEventListener('keydown', (e) => {
  if (!lit || previewOpen() || e.isComposing) return
  if (e.key === 'Escape') {
    e.preventDefault()
    if (dismissPalette(tools, true)) return
    if (gesture) return endGesture(true)
    if (editing) {
      finishEdit(true)
      selected?.el.focus({ preventScroll: true })
      return
    }
    if (!menu.hidden) {
      menuOpen(false)
      add.focus()
      return
    }
    if (selected && mode !== 'normal') {
      command(selected, 'cancel')
      return
    }
    if (selected) {
      selected.el.blur()
      select()
    }
    return
  }
  if (e.key === 'Tab' && selected && !tools.hidden && !editing) {
    const first = tools.querySelector<HTMLElement>('select, button, input')
    const resize = selected.el.querySelector<HTMLElement>('.resize')
    if (!e.shiftKey && e.target === resize && first) {
      e.preventDefault()
      first.focus({ preventScroll: true })
      return
    }
    if (e.shiftKey && e.target === first && resize && mode === 'normal') {
      e.preventDefault()
      resize.focus({ preventScroll: true })
      return
    }
    if (
      !e.shiftKey &&
      e.target === Array.from(tools.querySelectorAll('button,select,input')).at(-1)
    ) {
      e.preventDefault()
      const next = selected.el.nextElementSibling as HTMLElement | null
      if (!next) select()
      ;(next ?? add).focus({ preventScroll: true })
      return
    }
  }
  if (editing) {
    if (e.key === 'Enter' && (editing.piece.item.type === 'polaroid' || e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      finishEdit()
      selected?.el.focus({ preventScroll: true })
    }
    return
  }
  const p = selected
  if (!p || gesture || e.altKey || e.metaKey || e.ctrlKey) return
  const handle = (e.target as HTMLElement).closest('button')
  if ((e.target as HTMLElement).closest('#tools,#add-zone,#switch') || mode !== 'normal') return
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    command(p, 'delete')
    return
  }
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (handle?.classList.contains('rotate')) command(p, 'level')
    else if (handle?.classList.contains('resize')) p.el.focus()
    else command(p, p.item.type === 'photo' ? 'preview' : 'edit')
    return
  }
  const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
  const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
  if (!dx && !dy) return
  e.preventDefault()
  const i = p.item,
    step = e.shiftKey ? 10 : 1
  p.stop()
  if (handle?.classList.contains('rotate')) i.angle = clamp(i.angle + step * (dx + dy), -65, 65)
  else if (handle?.classList.contains('resize')) layout.resize(i, { ...i }, step * dx, step * dy)
  else {
    const { x, y } = layout.center(i)
    layout.place(i, x + step * dx, y + step * dy)
  }
  p.render()
  positionTools(p)
  repo.save(p, 65)
})
new ResizeObserver(() => {
  endGesture(true)
  layout.measure(surface)
  for (const p of repo.all()) {
    p.stop()
    p.render()
  }
  if (selected && !tools.hidden) positionTools(selected)
}).observe(surface)
