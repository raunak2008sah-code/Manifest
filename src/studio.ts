import { icon, type Icon } from './icons'
import { isPhoto, isWriting, uid, type Kind } from './model'
import { node, button, pickList, check, field } from './panel'
import { instruments } from './drawing-tools'
import { widgets, decorations, letters } from './stationery'
import { surfaces } from './surfaces'
import { sound } from './sound'
import { newBoard, pageOf, type Boards } from './boards'
import type { History } from './history'
import type { Piece } from './piece'

const menu = document.querySelector<HTMLElement>('#menu')!
const channels = ['interface', 'paper', 'drawing', 'objects'] as const
const soundKey = 'fabric.volume'
const names = {
  boards: 'Boards & pages',
  surface: 'Materials',
  settings: 'Canvas settings',
  draw: 'Drawing',
  widget: 'Widgets',
  decor: 'Design elements',
  letter: 'Stationery',
  type: 'Typography',
  size: 'Crop & resize',
  layers: 'Layers & selection',
  export: 'Export board',
  speaker: 'Sound',
  view: 'Zoom & pan',
  library: 'My boards',
  pages: 'Pages',
}
type Section = keyof typeof names | 'home'
interface Commands {
  boards: Boards
  history: History
  current: () => Piece[]
  selection: () => Piece[]
  add: (kind: Kind, id?: string) => void
  draw: (tool: string, p?: Piece) => void
  object: (name: string, p?: Piece) => void
  refresh: (reset?: boolean) => void
  close: () => void
  board: (name: string) => void
  report: (s: string) => void
}
export class Studio {
  section: Section = 'home'
  constructor(private c: Commands) {
    try {
      const v = JSON.parse(localStorage.getItem(soundKey) ?? 'null')
      if (v) {
        sound.setMuted(!!v.muted)
        sound.setVolume(v.master)
        for (const ch of channels) sound.setVolume(v[ch], ch)
      }
    } catch {
      /* keep defaults */
    }
  }
  private remember() {
    const v = {
      muted: sound.muted,
      master: sound.volume(),
      ...Object.fromEntries(channels.map((ch) => [ch, sound.volume(ch)])),
    }
    try {
      localStorage.setItem(soundKey, JSON.stringify(v))
    } catch {
      this.c.report('Sound settings apply until you close this tab.')
    }
  }
  open(section: Section = 'home', scroll = 0) {
    this.section = section
    const c = this.c,
      { boards, history } = c,
      b = boards.current,
      selected = c.selection()
    const active = selected[0]
    const key = (s: Section) => () => this.open(s)
    const act = (fn: () => void) => () => {
      c.close()
      fn()
    }
    const apply = (fn: () => void, reset = false, redraw = true) => {
      const y = menu.scrollTop,
        complete = history.begin([], true)
      fn()
      c.refresh(reset)
      complete()
      if (redraw) this.open(section, y)
    }
    const change = (name: string) => () => {
      c.board(name)
      this.open(section)
    }
    const to = (k: string, p?: Piece) => act(() => c.object(k, p))
    const spawn = (kind: Kind, id?: string) => act(() => c.add(kind, id))
    menu.replaceChildren()
    menu.dataset.page = section
    const header = node(menu, 'div', 'menu-head')
    const title = (str: string) => node(menu, 'h3', '', str)
    const split = () => node(menu, 'div', 'split')
    const hint = (str: string) => node(menu, 'p', 'menu-hint', str)
    const link = (label: string, symbol: Icon, fn: () => void, arrow = false) => {
      const bt = button(menu, label, fn, symbol)
      if (arrow) node(bt, 'span', 'chev').innerHTML = icon('next')
      return bt
    }
    const go = (s: Exclude<Section, 'home'>, symbol: Icon) => link(names[s], symbol, key(s), true)
    const inputName = (label: string, value: string, fn: (s: string) => void) => {
      const el = field(menu, label, 'text', value, (str) => {
        if (str.trim()) apply(() => fn(str.trim()))
        else el.value = value
      })
      el.maxLength = 60
    }
    const soundButton = (parent: HTMLElement) => {
      const bt = button(
        parent,
        sound.muted ? 'Unmute' : 'Mute',
        () => {
          sound.setMuted(!sound.muted)
          this.remember()
          sound.menu()
          this.open(section)
        },
        sound.muted ? 'mute' : 'speaker',
        true,
      )
      bt.setAttribute('aria-pressed', String(sound.muted))
    }
    const objects = (list: Piece[], task: string, multi = false) => {
      if (!list.length) hint('No matching objects on this page yet.')
      const rows = node(menu, 'div', 'object-list')
      for (const p of list.slice().sort((a, b) => b.item.z - a.item.z)) {
        const i = p.item
        const label = (i.text || i.alt || i.stationery?.id || i.type)
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 42)
        const bt = button(
          rows,
          label,
          () => {
            if (multi) {
              c.object('toggle', p)
              this.open(section, menu.scrollTop)
            } else to(task, p)()
          },
          i.type === 'drawing' ? 'draw' : i.type,
        )
        bt.setAttribute('aria-pressed', String(selected.includes(p)))
        bt.dataset.piece = i.id
        if (i.pinned) node(bt, 'span', 'chev').innerHTML = icon('lock')
        else if (multi && selected.includes(p)) node(bt, 'span', 'chev').innerHTML = icon('done')
      }
    }
    if (section === 'home') {
      const name = button(header, b.name, key('boards'), undefined)
      name.title = 'Boards & pages'
      name.className = 'book-title'
      name.prepend(swatch(b.material))
      node(name, 'span', 'chev').innerHTML = icon('next')
      const quick = node(menu, 'div', 'quick')
      for (const kind of ['photo', 'polaroid', 'note', 'text'] as const)
        button(quick, kind[0].toUpperCase() + kind.slice(1), spawn(kind), kind)
      button(
        quick,
        'Draw',
        act(() => c.draw('auto')),
        'draw',
      )
      button(quick, 'Letter', spawn('letter', 'letter'), 'letter')
      for (const category of [
        'boards',
        'draw',
        'widget',
        'decor',
        'letter',
        'type',
        'size',
        'layers',
      ] as const) {
        const symbol = { type: 'text', size: 'crop' } as const
        go(category, category === 'type' || category === 'size' ? symbol[category] : category)
      }
      const bottom = node(menu, 'div', 'menu-bottom')
      button(
        bottom,
        'Export board',
        act(() => c.board('export')),
        'export',
      ).className = 'gold'
      button(bottom, 'Sound', key('speaker'), sound.muted ? 'mute' : 'speaker', true)
      const nav = node(menu, 'div', 'menu-nav')
      const travel = (forward: boolean) => {
        void history.travel(forward).then(() => this.open())
      }
      button(nav, 'Undo', () => travel(false), 'undo', true).disabled = !history.canUndo
      button(nav, 'Redo', () => travel(true), 'redo', true).disabled = !history.canRedo
      button(nav, 'Zoom out', () => {
        boards.zoom(boards.scale / 1.25)
        c.refresh()
        this.open()
      }).textContent = '−'
      const zoom = button(nav, 'Zoom & pan', key('view'))
      zoom.textContent = Math.round(boards.scale * 100) + '%'
      button(
        nav,
        'Zoom in',
        () => {
          boards.zoom(boards.scale * 1.25)
          c.refresh()
          this.open()
        },
        'plus',
        true,
      )
    } else {
      const parent = ['library', 'pages', 'surface', 'settings'].includes(section)
        ? 'boards'
        : 'home'
      button(header, 'Back', key(parent), 'back', true)
      node(header, 'strong', '', names[section])
      button(header, 'Close menu', c.close, 'cancel', true)
      if (section === 'boards') {
        go('library', 'boards')
        const r = split()
        button(r, 'New board', change('new'), 'plus')
        button(r, 'New page', change('page'), 'plus')
        go('pages', 'layers')
        go('settings', 'more')
        go('view', 'size')
        title('Surface')
        const list = node(menu, 'div', 'swatch-list')
        for (const mat of surfaces) {
          const bt = button(list, mat.name, () =>
            apply(() => {
              b.material = mat.id
              b.pattern = mat.id === 'notebook' ? 'Ruled' : 'Blank'
              b.margin = mat.id === 'notebook'
              b.tint = ''
              sound.surface()
            }),
          )
          bt.prepend(swatch(mat.id))
          bt.title = mat.description
          bt.dataset.surfaceChoice = mat.id
          bt.setAttribute('aria-pressed', String(mat.id === b.material))
        }
        if (b.material === 'wood')
          pickList(menu, 'Finish', ['Walnut', 'Oak'], b.finish === 'oak' ? 'Oak' : 'Walnut', (v) =>
            apply(() => (b.finish = v.toLowerCase())),
          )
        if (b.material === 'notebook')
          field(menu, 'Cover', 'color', b.cover, (v) => apply(() => (b.cover = v), false, false))
        if (['paper', 'notebook'].includes(b.material))
          pickList(menu, 'Texture', ['smooth', 'rough', 'linen'], b.texture, (v) =>
            apply(() => (b.texture = v)),
          )
      } else if (section === 'library') {
        inputName('Name', b.name, (name) => (b.name = name))
        link('New board', 'plus', change('new'))
        link('Duplicate board', 'copy', change('duplicate'))
        link(
          'Import project',
          'boards',
          act(() => c.board('import')),
        )
        title('Saved here')
        for (const book of boards.list) {
          const bt = button(menu, book.name, () => {
            boards.active = book.id
            c.refresh(true)
            this.open(section)
          })
          bt.prepend(swatch(book.material))
          bt.setAttribute('aria-pressed', String(book.id === boards.active))
        }
        if (boards.list.length > 1)
          link('Delete board', 'delete', () =>
            this.confirm('Delete this board and its pages?', change('delete')),
          ).className = 'danger'
      } else if (section === 'pages') {
        inputName(
          'Page',
          b.pages.find((p) => p.id === b.page)!.name,
          (name) => (b.pages.find((p) => p.id === b.page)!.name = name),
        )
        link('New page', 'plus', change('page'))
        link('Duplicate page', 'copy', change('copyPage'))
        const r = split(),
          index = b.pages.findIndex((p) => p.id === b.page)
        for (const dir of [-1, 1]) {
          const dest = index + dir
          button(
            r,
            dir < 0 ? 'Earlier' : 'Later',
            () =>
              apply(() => {
                b.pages.splice(dest, 0, ...b.pages.splice(index, 1))
              }),
            dir < 0 ? 'back' : 'next',
          ).disabled = dest < 0 || dest >= b.pages.length
        }
        for (const pg of b.pages) {
          const bt = button(
            menu,
            pg.name,
            () => {
              boards.turn(pg.id)
              c.refresh()
              this.open(section)
            },
            'note',
          )
          bt.setAttribute('aria-pressed', String(pg.id === b.page))
        }
        if (b.pages.length > 1)
          link('Delete page', 'delete', () =>
            this.confirm('Remove this page and its objects?', change('deletePage')),
          ).className = 'danger'
      } else if (section === 'settings') {
        const sizes: Record<string, number[]> = {
          'Fit window': [0, 0],
          Landscape: [1600, 900],
          Portrait: [900, 1600],
          Square: [1080, 1080],
          'A4 portrait': [1240, 1754],
          'Long page': [1080, 3200],
          Custom: [1280, 850],
        }
        pickList(
          menu,
          'Size',
          Object.keys(sizes),
          Object.keys(sizes).find((n) => sizes[n][0] === b.width && sizes[n][1] === b.height) ??
            'Custom',
          (v) =>
            apply(() => {
              ;[b.width, b.height] = sizes[v]
            }, true),
        )
        const dims = split()
        field(
          dims,
          'W',
          'number',
          b.width || boards.layout.width,
          (v) =>
            apply(() => {
              b.width = +v
              b.height ||= boards.layout.height
            }, true),
          [200, 8192],
        )
        field(
          dims,
          'H',
          'number',
          b.height || boards.layout.height,
          (v) =>
            apply(() => {
              b.height = +v
              b.width ||= boards.layout.width
            }, true),
          [200, 8192],
        )
        pickList(menu, 'Pattern', ['Blank', 'Ruled', 'Dots', 'Grid'], b.pattern, (v) =>
          apply(() => (b.pattern = v)),
        )
        const col = split()
        field(col, 'Tint', 'color', b.tint || '#ffe9a3', (v) =>
          apply(() => (b.tint = v), false, false),
        )
        button(col, 'Clear', () => apply(() => (b.tint = '')))
        for (const [prop, name] of [
          ['margin', 'Margins'],
          ['edges', 'Border'],
          ['shade', 'Shadows'],
          ['snap', 'Snap to grid & objects'],
          ['solid', 'Collide with pinned items'],
        ] as const)
          check(menu, name, b[prop], (v) => apply(() => (b[prop] = v)))
      } else if (section === 'view') {
        const r = split()
        button(r, 'Zoom out', () => {
          boards.zoom(boards.scale / 1.25)
          c.refresh()
          this.open(section)
        })
        button(r, 'Zoom in', () => {
          boards.zoom(boards.scale * 1.25)
          c.refresh()
          this.open(section)
        })
        link('Fit to screen', 'size', () => {
          boards.fit()
          c.refresh()
          this.open(section)
        })
        hint('Zoom with Ctrl or ⌘ and the wheel. Drag empty space to pan a zoomed board.')
      } else if (section === 'draw') {
        link(
          'Draw on board',
          'draw',
          act(() => c.draw('auto')),
        )
        if (active?.item.type === 'drawing' && !active.item.pinned)
          link('Edit drawing', 'edit', to('edit', active))
        const grid = node(menu, 'div', 'menu-grid')
        for (const option of instruments) {
          const erase = ['eraser', 'stroke-eraser', 'lasso'].includes(option.id)
          const drawing =
            active?.item.type === 'drawing'
              ? active
              : erase
                ? c
                    .current()
                    .filter((p) => p.item.type === 'drawing' && !p.item.pinned)
                    .sort((a, b) => b.item.z - a.item.z)[0]
                : undefined
          button(
            grid,
            option.name,
            act(() => c.draw(option.id, drawing)),
            erase ? 'group' : 'draw',
          )
        }
        hint('Select a drawing to edit its strokes. Erase and lasso default to the top drawing.')
      } else if (section === 'widget' || section === 'letter' || section === 'decor') {
        const grid = node(menu, 'div', 'menu-grid')
        for (const choice of section === 'widget'
          ? widgets
          : section === 'letter'
            ? letters
            : decorations) {
          const bt = button(grid, choice.name, spawn(section, choice.id), choice)
          bt.dataset.design = choice.id
        }
        if (section === 'widget' || section === 'letter') {
          link('Sticky note', 'note', spawn('note'))
          link('Custom text', 'text', spawn('text'))
        }
        if (section === 'decor') {
          go('draw', 'draw')
          link('Photo', 'photo', spawn('photo'))
          go('settings', 'more')
        }
      } else if (section === 'type' || section === 'size') {
        const type = section === 'type'
        if (type) {
          link('New text', 'text', spawn('text'))
          link('New note', 'note', spawn('note'))
        } else link('Add photo', 'photo', spawn('photo'))
        if (active && !active.item.pinned) {
          if (type && isWriting(active.item)) {
            link('Fonts & ink', 'text', to('select', active))
            link('Text effects', 'more', to('more', active))
          }
          if (!type) {
            if (isPhoto(active.item)) link('Crop image', 'crop', to('crop', active))
            link('Resize selection', 'size', to('size', active))
          }
        }
        title('Choose an object')
        objects(
          c.current().filter((p) => !p.item.pinned && (!type || isWriting(p.item))),
          type ? 'select' : 'adjust',
        )
      } else if (section === 'layers') {
        const entries = c.current()
        const count = selected.length
        const r = split()
        button(r, 'Select all', () => {
          c.object('all')
          this.open(section)
        })
        button(r, 'Clear', () => {
          c.object('clear')
          this.open(section)
        })
        if (count) {
          title(count + ' selected')
          const grid = node(menu, 'div', 'menu-grid')
          const op = (name: string, id: string, sym?: Icon) => button(grid, name, to(id), sym)
          const anyPin = selected.some((p) => p.item.pinned)
          op(anyPin ? 'Unlock' : 'Pin in place', 'pin', anyPin ? 'unlock' : 'pin')
          op('Duplicate', 'copy', 'copy')
          if (!anyPin) {
            op('To front', 'front', 'layers')
            op('To back', 'back', 'layers')
            op('Center X', 'centerX')
            op('Center Y', 'centerY')
            if (count > 1) {
              op('Group', 'group', 'group')
              op('Ungroup', 'ungroup', 'group')
              op('Align left', 'left')
              op('Align top', 'top')
              op('Align right', 'right')
              op('Align bottom', 'bottom')
              op('Fit to first', 'match')
              if (count > 2) {
                op('Spread X', 'spreadX')
                op('Spread Y', 'spreadY')
              }
            }
            op('Delete', 'delete', 'delete')
          }
          op('Export', 'export', 'export')
          link('Show selection', 'done', c.close)
        }
        title('Front to back')
        objects(entries, 'toggle', true)
      } else if (section === 'speaker') {
        const r = split()
        soundButton(r)
        node(r, 'span', '', sound.muted ? 'Sound off' : 'Sound on')
        for (const ch of [undefined, ...channels]) {
          const input = field(
            menu,
            ch ? ch[0].toUpperCase() + ch.slice(1) : 'Master',
            'range',
            Math.round(sound.volume(ch) * 100),
            (v) => {
              sound.setVolume(+v / 100, ch)
              this.remember()
            },
            [0, 100],
          )
          input.onchange = () => {
            if (ch === 'drawing') sound.previewDrawing()
            else if (ch === 'objects') sound.drop('note')
            else if (ch === 'paper') sound.paper(true)
            else sound.menu()
          }
        }
      }
    }
    menu.scrollTop = scroll
  }
  private confirm(text: string, yes: () => void) {
    menu.replaceChildren()
    node(menu, 'p', 'menu-hint', text)
    const r = node(menu, 'div', 'split')
    button(r, 'Cancel', () => this.open(this.section))
    button(r, 'Delete', yes, 'delete').className = 'danger'
  }
}
function swatch(material: string) {
  const el = document.createElement('i')
  el.className = 'material-sample'
  el.dataset.material = material
  return el
}
export function addPage(boards: Boards) {
  const b = boards.current,
    id = uid()
  b.pages.push({ id, name: 'Page ' + (b.pages.length + 1) })
  boards.turn(id)
}
export function inBook(p: Piece, boards: Boards) {
  return boards.current.pages.some((pg) => pg.id === pageOf(p.item))
}
export { newBoard }
