import './room.css'
import './controls.css'
import { Studio, addPage, inBook, newBoard } from './studio'
import { Boards, pageOf, copyBoard, surface, view } from './boards'
import { History, snapshot, type Complete } from './history'
import { isWriting, isStationery, uid } from './model'
import { startDrawing } from './drawing'
import {
  tickStationery,
  prepareStationery,
  needsSetup,
  sanitizeStationery,
  editStationery,
  stationeryAction,
} from './stationery'
import { alignSet, hideBounds, showBounds, transformSet, moveConstraints } from './selection'
import { openExport } from './export'
import { importProject, saveProject } from './project'
import { textStyle } from './notes'
import { syncAdjustment } from './toolbar'

import { sound } from './sound'
import friction from './friction.flac?inline'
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
  isPhoto,
  clamp,
  decode,
  type Item,
  type Kind,
  type Media,
} from './model'
import { Piece } from './piece'
import { Gesture } from './gesture'
import { Repository } from './repository'
import { tools, buildTools, positionTools, type Mode, type Action } from './toolbar'
import './studio.css'

sound.setDrawingSource(friction)
const room = document.querySelector<HTMLElement>('#room')!
const light = document.querySelector<HTMLButtonElement>('#switch')!

const pieces = document.querySelector<HTMLElement>('#pieces')!
const zone = document.querySelector<HTMLElement>('#add-zone')!
const add = document.querySelector<HTMLButtonElement>('#add')!
const menu = document.querySelector<HTMLElement>('#menu')!
const files = document.querySelector<HTMLInputElement>('#files')!
const alert = document.querySelector<HTMLElement>('#alert')!
const layout = new Layout()
let alertTimer = 0
const boards = new Boards(layout, report)
const members = new Set<Piece>()
let busySet = false,
  drawing = false,
  special: Piece | undefined
let editEnd: Complete | undefined, adjustEnd: Complete | undefined, gestureEnd: Complete | undefined
let copied: ReturnType<typeof snapshot> = []
let lit = false,
  highest = 0,
  mode: Mode = 'normal'
let selected: Piece | undefined
let gesture: Gesture | undefined
let editing: { piece: Piece; original: Item; fresh: boolean } | undefined
let cropStart: Item | undefined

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
    editing?.piece === p ||
    special === p ||
    gesture?.piece === p ||
    (selected === p && activeCrop()) ||
    (busySet && members.has(p)),
  unmount: (p) => {
    members.delete(p)
    hideBounds()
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
  if (isStationery(i)) sanitizeStationery(i)
  const piece = new Piece(i, layout, () =>
    report('An image could not be displayed. You can replace it from its controls.'),
  )
  if (i.boardId && !boards.has(i.boardId)) boards.recover(i.boardId)
  piece.el.hidden = pageOf(i) !== boards.page
  piece.el.dataset.page = pageOf(i)
  pieces.append(piece.el)
  return piece
}
const history = new History(
  repo,
  boards,
  () => {
    menuOpen(false)
    select()
  },
  () => refresh(true),
  report,
)
const studio = new Studio({
  boards,
  history,
  current,
  selection: chosen,
  refresh,
  close: () => menuOpen(false),
  add: addKind,
  board: boardAction,
  object,
  draw,
  report,
})
const ready = repo.load().then(() => {
  boards.pageControls(
    (id) => {
      select()
      boards.turn(id)
      refresh()
    },
    () => boardAction('page'),
  )
})
window.setInterval(() => {
  if (lit && !document.hidden)
    for (const p of current()) if (p.item.type === 'widget') tickStationery(p.item, p.face)
}, 1000)
function current() {
  return repo.all().filter((p) => !p.el.hidden && !p.el.inert)
}
function chosen() {
  return [...members].filter((p) => p.el.isConnected && !p.el.hidden && !p.el.inert)
}
function blocked() {
  return Boolean(drawing || busySet || history.restoring || document.querySelector('dialog[open]'))
}
function activeCrop() {
  return !!cropStart
}
function relayout() {
  boards.measure()
  for (const p of current()) {
    p.stop()
    p.render()
  }
  if (selected && !tools.hidden) positionTools(selected)
  mark()
}
function refresh(reset = false) {
  if (reset) {
    select()
    boards.fit()
  }
  boards.apply()
  boards.save()
  for (const p of repo.all()) {
    p.el.hidden = pageOf(p.item) !== boards.page
    highest = Math.max(highest, p.item.z)
  }
  if (selected?.el.hidden) select()
  relayout()
  boards.pageControls(
    (id) => {
      select()
      boards.turn(id)
      refresh()
    },
    () => boardAction('page'),
  )
}
function mark() {
  const list = chosen()
  hideBounds()
  for (const p of current()) p.el.classList.toggle('multi', list.length > 1 && members.has(p))
  if (list.length > 1) {
    tools.hidden = true
    if (!list.some((p) => p.item.pinned)) showBounds(list, layout, beginSet)
  }
}
function beginSet(e: PointerEvent, kind: string) {
  const list = chosen()
  if (list.some((p) => p.item.pinned) || blocked()) return
  busySet = true
  hideBounds()
  sound.pickup(list[0].item.type)
  transformSet(list, layout, history, e, kind, (saved) => {
    busySet = false
    mark()
    if (saved) {
      for (const p of list) repo.save(p)
      sound.drop(list[0].item.type)
    }
  })
}
function toggle(p: Piece) {
  const set = new Set(chosen())
  if (set.has(p)) set.delete(p)
  else set.add(p)
  select()
  selected = Array.from(set)[0]
  for (const obj of set) members.add(obj)
  if (selected) {
    selected.select(true)
    if (set.size === 1 && menu.hidden) showTools(selected)
  }
  mark()
}
function setGroup(list: Piece[]) {
  select()
  selected = list[0]
  for (const obj of list) members.add(obj)
  if (selected) {
    selected.select(true)
    if (list.length === 1 && menu.hidden) showTools(selected)
  }
  mark()
}
function boardAction(name: string) {
  const b = boards.current
  if (name === 'export') {
    const list = chosen()
    select()
    boards.fit()
    relayout()
    openExport(boards, repo.all(), list, (name) =>
      saveProject(
        b,
        repo.all().filter((p) => inBook(p, boards)),
        name,
      ),
    )
    return
  }
  if (name === 'import') {
    importProject()
      .then((result) => {
        if (!result) return
        const end = history.begin([], true)
        boards.list.push(result.book)
        boards.active = result.book.id
        const added = restoreCopies(result.entries)
        refresh(true)
        end(added)
      })
      .catch((e) => report(e.message))
    return
  }
  select()
  const all = repo.all().filter((p) => inBook(p, boards) && !p.el.inert)
  const from = name === 'deletePage' || name === 'copyPage' ? current() : all
  const removing = name === 'delete' || name === 'deletePage'
  if (
    from.some((p) => isPhoto(p.item) && !p.blob) &&
    ['duplicate', 'copyPage', 'delete', 'deletePage'].includes(name)
  )
    return report('Let all photos load before changing this board.')
  const end = history.begin(removing ? from : [], true)
  let added: Piece[] = []
  if (name === 'new') {
    const fresh = newBoard('Board ' + (boards.list.length + 1), b.material)
    boards.list.push(fresh)
    boards.active = fresh.id
  } else if (name === 'page') addPage(boards)
  else if (name === 'duplicate') {
    const { fresh, map } = copyBoard(b, b.name + ' copy')
    boards.list.push(fresh)
    boards.active = fresh.id
    added = restoreCopies(snapshot(from), map)
  } else if (name === 'copyPage') {
    const before = b.page
    addPage(boards)
    added = restoreCopies(snapshot(from), new Map([[before, b.page]]))
  } else if (removing) {
    if (name === 'delete') {
      if (boards.list.length < 2) return
      boards.list = boards.list.filter((x) => x !== b)
      boards.active = boards.list[0].id
    } else {
      if (b.pages.length < 2) return
      b.pages = b.pages.filter((pg) => pg.id !== b.page)
      b.page = b.pages[0].id
    }
    for (const p of from) repo.remove(p)
  }
  refresh(true)
  end(added)
}
function restoreCopies(
  rows: ReturnType<typeof snapshot>,
  map?: Map<string, string>,
  offset = false,
) {
  const groups = new Map<string, string>()
  const added: Piece[] = []
  for (const { item: source, blob } of rows.slice().sort((a, b) => a.item.z - b.item.z)) {
    const i = structuredClone(source)
    i.boardId = map?.get(pageOf(i)) ?? (offset ? boards.page : pageOf(i))
    i.id = uid()
    i.z = ++highest
    i.rev = 0
    i.created = i.updated = Date.now()
    if (i.mediaId) i.mediaId = uid()
    if (i.group) {
      if (!groups.has(i.group)) groups.set(i.group, uid())
      i.group = groups.get(i.group)
    }
    if (offset) {
      i.pinned = false
      layout.place(i, i.x * layout.width + 24, i.y * layout.height + 24)
    }
    repo.restore(i, blob)
    added.push(repo.get(i.id)!)
  }
  return added
}
function duplicate(rows: ReturnType<typeof snapshot>) {
  if (!rows.length) return
  if (rows.some((r) => isPhoto(r.item) && !r.blob))
    return report('Wait for the photograph to load.')
  const end = history.begin()
  const added = restoreCopies(rows, undefined, true)
  end(added)
  setGroup(added)
  sound.drop(added[0].item.type)
}
function object(name: string, p?: Piece) {
  if (name === 'toggle' && p) return toggle(p)
  if (name === 'all') return setGroup(current().filter((p) => !p.item.pinned))
  if (name === 'clear') return select()
  if (name === 'export') return boardAction('export')
  if (p) {
    if (chosen().length > 1) select()
    select(p)
    if (name === 'select') {
      showTools(p)
      return
    }
    if (name === 'adjust') name = isPhoto(p.item) ? 'crop' : 'size'
    if (name === 'size' || name === 'crop' || name === 'more' || name === 'edit') {
      command(p, name)
      return
    }
  }
  const list = chosen()
  if (!list.length) return
  if (name === 'copy') return duplicate(snapshot(list))
  if (list.some((p) => p.item.pinned) && name !== 'pin') return
  if (name === 'delete') {
    command(list[0], 'delete')
    return
  }
  const end = history.begin(list)
  if (name === 'pin') {
    const lock = !list.some((p) => p.item.pinned)
    list.forEach((p) => (p.item.pinned = lock))
    sound.pin(lock)
  } else if (name === 'group' || name === 'ungroup') {
    const id = name === 'group' ? uid() : undefined
    list.forEach((p) => (p.item.group = id))
  } else if (name === 'match') {
    const { width, height } = list[0].item
    for (const p of list.slice(1)) {
      const i = p.item,
        scale = Math.min(width / i.width, height / i.height)
      i.width *= scale
      i.height *= scale
    }
  } else if (name === 'front' || name === 'back') {
    let z =
      name === 'front' ? highest : Math.min(0, ...current().map((p) => p.item.z)) - list.length - 1
    for (const p of list.slice().sort((a, b) => a.item.z - b.item.z)) {
      p.item.z = ++z
      p.item.keepLayer = true
    }
    highest = Math.max(highest, z)
  } else {
    const axis = ['left', 'right', 'centerX', 'spreadX'].includes(name) ? 'x' : 'y'
    alignSet(
      list,
      axis,
      name.startsWith('center')
        ? 'center'
        : name.startsWith('spread')
          ? 'spread'
          : ['left', 'top'].includes(name)
            ? 'start'
            : 'end',
    )
  }
  list.forEach((p) => {
    p.render()
    repo.save(p)
  })
  end()
  if (selected) showTools(selected)
  mark()
}
async function addKind(type: Kind, id?: string) {
  if (isStationery({ type } as Item)) {
    const i = create(type, ++highest)
    prepareStationery(i, id!)
    if (needsSetup(i) && !(await editStationery(i))) return
    layout.start(i, current().length)
    insert(i)
    return
  }
  if (type === 'photo' || type === 'polaroid') pick(type)
  else createPiece(type)
}
function insert(i: Item) {
  const end = history.begin()
  i.boardId = boards.page
  const p = mount(i)
  repo.attach(p)
  end([p])
  select(p)
  sound.drop(i.type)
}
async function editSpecial(p: Piece) {
  if (p.item.type === 'drawing') return draw('auto', p)
  const end = history.begin([p])
  special = p
  try {
    if ((await editStationery(p.item)) && repo.get(p.item.id) === p) {
      p.render()
      repo.save(p)
      end()
      sound.widget()
    }
  } finally {
    special = undefined
    repo.resume(p)
    showTools(p)
  }
}
function draw(tool: string, p?: Piece) {
  if (p?.item.pinned) return report('Unlock the drawing first.')
  if (!p && ['lasso', 'eraser', 'stroke-eraser'].includes(tool))
    return report('Choose a drawing to edit first.')
  select()
  boards.fit()
  relayout()
  drawing = true
  special = p
  view.classList.add('drawing-mode')
  pieces.inert = zone.inert = light.inert = true
  if (p) p.el.hidden = true
  startDrawing(
    surface,
    layout,
    (result) => {
      drawing = false
      special = undefined
      view.classList.remove('drawing-mode')
      pieces.inert = zone.inert = light.inert = false
      if (p) {
        p.el.hidden = false
        if (result) {
          const end = history.begin([p])
          if (!result.drawing.strokes.length) {
            repo.remove(p)
            end([])
            return
          }
          Object.assign(p.item, result)
          p.render()
          repo.save(p)
          end()
        }
        repo.resume(p)
        select(p)
      } else if (result && result.drawing.strokes.length) {
        const i = create('drawing', ++highest)
        Object.assign(i, result, { angle: 0 })
        insert(i)
      }
    },
    p?.item,
    tool,
  )
}

function createPiece(type: Kind, upload?: Media, paste?: Pick<Clip, 'text' | 'runs'>) {
  const end = history.begin()
  const item = create(type, ++highest, upload)
  item.boardId = boards.page
  if (type === 'text') {
    if (['white', 'paper', 'notebook', 'cork'].includes(boards.current.material))
      item.textStyle = textStyle(item, {
        ink: '#292620',
        family: boards.current.material === 'white' ? 'Permanent Marker' : 'Kalam',
      })
    if (boards.current.material === 'chalk')
      item.textStyle = textStyle(item, { ink: '#fff9e4', family: 'Permanent Marker' })
    if (boards.current.material === 'blueprint')
      item.textStyle = textStyle(item, { ink: '#d7f7ff', family: 'Space Mono' })
  }
  if (paste) {
    item.text = paste.text
    if (type === 'note') {
      if (paste.runs) item.runs = paste.runs
      sizePastedNote(item, layout)
    }
  }
  layout.start(item, current().length)
  const p = mount(item)
  if (paste && type === 'note') p.fitWriting()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    p.el.classList.add('arrive')
    p.face.addEventListener('animationend', () => p.el.classList.remove('arrive'), { once: true })
  }
  repo.attach(p, upload)
  if (upload || paste || !lit) end([p])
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
  if (open) {
    tools.hidden = true
    hideBounds()
    studio.open()
    sound.menu()
  } else if (selected && lit && !gesture && !editing && !drawing && tools.hidden && members.size) {
    showTools(selected)
    mark()
  }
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
  if (editing) finishEdit()
  if (activeCrop()) finishCrop(false)
  if (mode === 'delete') mode = 'normal'
  menuOpen(menu.hidden)
  if (!e.detail && !menu.hidden) menu.querySelector('button')?.focus()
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
        if (p === selected && activeCrop()) {
          finishCrop(false)
          showTools(p)
        }
        const complete = history.begin([p])
        assignMedia(p.item, media)
        p.render()
        repo.save(p, 0, media)
        complete()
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
    if (activeCrop()) finishCrop(false)
    selected.select(false)
  }
  for (const obj of members) obj.el.classList.remove('multi')
  members.clear()
  hideBounds()
  mode = 'normal'
  selected = p
  tools.hidden = true
  if (!p) return
  menu.hidden = true
  add.setAttribute('aria-expanded', 'false')
  p.stop()
  if (p.item.z < highest && !p.item.pinned && !p.item.keepLayer && !p.item.group) {
    p.item.z = ++highest
    p.el.style.zIndex = String(highest)
    repo.save(p)
  }
  members.add(p)
  if (p.item.group)
    for (const other of current()) if (other.item.group === p.item.group) members.add(other)
  p.select(true)
  showTools(p)
  mark()
}
function showTools(p: Piece) {
  if (
    p !== selected ||
    !menu.hidden ||
    (editing && !isWriting(p.item)) ||
    gesture?.moving ||
    drawing
  )
    return
  if (members.size > 1 && mode !== 'delete') {
    tools.hidden = true
    return
  }
  buildTools(
    p,
    mode,
    (a) => {
      if (selected === p) command(p, a)
    },
    () => {
      if (!tools.hidden) positionTools(p)
    },
    () => {
      if (selected !== p) return
      p.render()
      p.fitWriting()
      positionTools(p)
      if (!editing) repo.save(p, 90)
    },
    () => (editing ? () => {} : history.begin([p], false, 'style' + p.item.id)),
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
  if (p.item.type === 'photo' || editing || mode !== 'normal' || p.item.pinned) return
  if (!isWriting(p.item) && p.item.type !== 'polaroid') {
    void editSpecial(p)
    return
  }
  editEnd = history.begin(fresh ? [] : [p])
  p.stop()
  tools.hidden = true
  editing = { piece: p, original: structuredClone(p.item), fresh }
  p.beginEdit(
    () => {
      repo.save(p, 150)
      if (!tools.hidden) positionTools(p)
    },
    (event) => {
      if (!isPhoto(p.item) && (usingTools || tools.contains(event.relatedTarget as Node | null)))
        return
      finishEdit()
    },
  )
  if (!isPhoto(p.item)) showTools(p)
}
function finishEdit(cancel = false) {
  if (!editing) return
  const { piece: p, original, fresh } = editing
  editing = undefined
  if (cancel) {
    p.item.text = original.text
    p.item.height = original.height
    if (!isPhoto(p.item)) {
      const { runs, noteStyle, textStyle, align, fontSize, angle } = original
      Object.assign(p.item, { runs, noteStyle, textStyle, align, fontSize, angle })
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
  if (!cancel) editEnd?.([p])
  editEnd = undefined
  repo.resume(p)
  showTools(p)
}
function finishCrop(cancel: boolean) {
  if (!selected || !cropStart) return
  const p = selected
  if (cancel) p.item = { ...cropStart, rev: p.item.rev, updated: p.item.updated }
  else adjustEnd?.()
  adjustEnd = undefined
  cropStart = undefined
  mode = 'normal'
  p.el.classList.remove('cropping')
  p.render()
  if (!cancel) repo.save(p)
  repo.resume(p)
}
function command(p: Piece, action: Action) {
  const i = p.item
  switch (action) {
    case 'pin':
      object('pin')
      return
    case 'copy':
      object('copy')
      return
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
        const targets = chosen().filter((x) => !x.item.pinned)
        const end = history.begin(targets)
        select()
        targets.forEach((x) => repo.remove(x))
        end([])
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
      if (activeCrop()) finishCrop(action === 'cancel')
      mode = 'normal'
      showTools(p)
      p.el.focus({ preventScroll: true })
      return
    case 'more':
    case 'size':
    case 'crop':
      if (members.size > 1) {
        beginGroupSize()
        return
      }
      mode = action
      cropStart = structuredClone(i)
      adjustEnd = history.begin([p])
      if (action === 'crop') i.lockRatio = false
      p.el.classList.add('cropping')
      p.crop()
      showTools(p)
      if (action === 'crop') tools.querySelector('input')?.focus({ preventScroll: true })
      return
    case 'level':
      {
        const end = history.begin([p])
        i.angle = 0
        end()
      }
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
  if (!lit || blocked() || previewOpen() || e.button !== 0 || !e.isPrimary || gesture) return
  const target = e.target as HTMLElement
  if (!tools.contains(target)) dismissPalette(tools)
  if (
    zone.contains(target) ||
    target.closest('#pages,#selection') ||
    tools.contains(target) ||
    light.contains(target) ||
    alert.contains(target) ||
    target.closest('#touch-paste')
  )
    return
  if (!menu.hidden) menuOpen(false)
  if (target.closest('textarea')) return
  const p = find(target)
  if (editing) finishEdit()
  if (!p || p.el.inert) {
    select()
    if (boards.scale > 1 && view.contains(target)) startPan(e)
    else if (boards.current.material === 'notebook' && surface.contains(target))
      boards.swipe(e, () => refresh())
    return
  }
  if (e.shiftKey) {
    e.preventDefault()
    toggle(p)
    return
  }
  if (target.closest('.pin') && !activeCrop()) {
    e.preventDefault()
    select(p)
    object('pin')
    return
  }
  if (members.has(p) && members.size > 1) {
    beginSet(e, 'move')
    return
  }
  const quick = target.closest<HTMLElement>('[data-stationery-action]')?.dataset.stationeryAction
  if (quick && !p.item.pinned && isStationery(p.item)) {
    select(p)
    const end = history.begin([p])
    const before = p.item.height
    if (stationeryAction(p.item, quick)) {
      if (quick === 'flap') {
        const center = layout.center({ ...p.item, height: before })
        const shift = ((p.item.height - before) * layout.scale(p.item)) / 2
        const angle = (p.item.angle * Math.PI) / 180
        layout.place(p.item, center.x + Math.sin(angle) * shift, center.y - Math.cos(angle) * shift)
      }
      p.render()
      repo.save(p)
      end()
      showTools(p)
    }
    return
  }
  sound.unlock()
  e.preventDefault()
  p.stop()
  select(p)
  if (p.item.pinned) return
  if (members.size > 1) {
    beginSet(e, 'move')
    return
  }
  if (mode === 'delete') {
    mode = 'normal'
    showTools(p)
  }
  p.el.focus({ preventScroll: true })
  const kind = target.closest('.edge-grip,.resize')
    ? 'resize'
    : activeCrop() && tools.dataset.tab === 'Crop'
      ? 'pan'
      : target.closest('.rotate')
        ? 'rotate'
        : 'move'
  gestureEnd = activeCrop() ? undefined : history.begin([p])
  gesture = new Gesture(
    p,
    e,
    kind,
    kind === 'move'
      ? moveConstraints(
          p,
          current().filter((x) => x !== p),
          boards.current,
        )
      : undefined,
  )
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
  hideBounds()
  p.el.classList.remove('moving')
  if (g.moving) {
    tap = undefined
    if (!activeCrop()) {
      if (!cancel) {
        gestureEnd?.()
        repo.save(p)
      }
      showTools(p)
    } else {
      tools.hidden = false
      syncAdjustment()
      positionTools(p)
    }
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
  if (!lit || blocked() || previewOpen() || e.isComposing) return
  const cmd = e.ctrlKey || e.metaKey,
    key = e.key.toLowerCase()
  const inField = (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')
  if (cmd && !inField && !editing) {
    if (key === 'z' || key === 'y') {
      e.preventDefault()
      void history.travel(key === 'y' || e.shiftKey)
      return
    }
    if (key === 'a') {
      e.preventDefault()
      object('all')
      return
    }
    if (key === 'd' && selected) {
      e.preventDefault()
      object('copy')
      return
    }
    if (key === 'g' && selected) {
      e.preventDefault()
      object(e.shiftKey ? 'ungroup' : 'group')
      return
    }
    if (key === 'c' && selected) {
      e.preventDefault()
      copied = snapshot(chosen())
      const value = copied.map((c) => c.item.text).join('\n')
      const dummy = document.createElement('textarea')
      dummy.value = value || 'Board objects'
      dummy.style.position = 'fixed'
      dummy.style.left = '-9999px'
      document.body.append(dummy)
      dummy.select()
      const copy = (ev: ClipboardEvent) => {
        ev.preventDefault()
        ev.clipboardData?.setData('text/plain', dummy.value)
        ev.clipboardData?.setData('application/x-fabric-copy', copyKey)
      }
      document.addEventListener('copy', copy, { once: true })
      try {
        document.execCommand('copy')
      } finally {
        document.removeEventListener('copy', copy)
        dummy.remove()
        selected.el.focus({ preventScroll: true })
      }
      return
    }
  }
  if (activeCrop() && !inField && e.key === 'Enter' && selected) {
    e.preventDefault()
    command(selected, 'done')
    return
  }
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
  if (p.item.pinned) return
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
  const end = history.begin(chosen(), false, 'key' + p.item.id)
  const i = p.item,
    step = e.shiftKey ? 10 : 1
  p.stop()
  if (handle?.classList.contains('rotate')) i.angle = clamp(i.angle + step * (dx + dy), -65, 65)
  else if (handle?.classList.contains('resize')) layout.resize(i, { ...i }, step * dx, step * dy)
  else {
    for (const obj of chosen()) {
      const { x, y } = layout.center(obj.item)
      layout.place(obj.item, x + step * dx, y + step * dy)
      if (obj !== p) {
        obj.render()
        repo.save(obj, 65)
      }
    }
    if (members.size > 1) mark()
  }
  p.render()
  positionTools(p)
  repo.save(p, 65)
  end()
})
new ResizeObserver(() => {
  endGesture(true)
  relayout()
}).observe(view)
const copyKey = uid()
document.addEventListener(
  'paste',
  (e) => {
    if (
      !blocked() &&
      copied.length &&
      e.clipboardData?.getData('application/x-fabric-copy') === copyKey &&
      !(e.target as HTMLElement)?.closest?.('input,textarea,select')
    ) {
      e.preventDefault()
      if (!lit) light.click()
      duplicate(copied)
    }
  },
  { capture: true },
)
function startPan(e: PointerEvent) {
  const ox = boards.dx,
    oy = boards.dy
  const controller = new AbortController(),
    signal = controller.signal
  window.addEventListener(
    'pointermove',
    (m) => {
      boards.dx = ox + m.clientX - e.clientX
      boards.dy = oy + m.clientY - e.clientY
      boards.measure()
    },
    { signal },
  )
  for (const type of ['pointerup', 'pointercancel', 'blur'])
    window.addEventListener(type, () => controller.abort(), { signal })
}
view.addEventListener(
  'wheel',
  (e) => {
    if (!lit || blocked() || gesture || editing || (e.target as Element).closest('#tools,#menu'))
      return
    if (activeCrop() && selected && tools.dataset.tab === 'Crop') {
      e.preventDefault()
      selected.item.zoom = clamp(selected.item.zoom * Math.exp(-e.deltaY * 0.002), 1, 6)
      selected.crop()
      syncAdjustment()
      return
    }
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    const v = view.getBoundingClientRect()
    boards.zoom(boards.scale * Math.exp(-e.deltaY * 0.002), e.clientX - v.left, e.clientY - v.top)
    relayout()
  },
  { passive: false },
)
function beginGroupSize() {
  mark()
  report('Drag the lower corner of the selection to resize it as a group.')
}
