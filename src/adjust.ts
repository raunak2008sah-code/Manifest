import { isPhoto, isWriting, locked, clamp, type Item } from './model'
import { button, node, field, pickList, check } from './panel'
import type { Action } from './toolbar'
import type { Piece } from './piece'
import { textStyle, noteStyle, type TextStyle } from './notes'

export const shapes = ['Square corners', 'Rounded', 'Oval', 'Arch', 'Ticket']
const tones = ['Original', 'Mono', 'Sepia', 'Warm', 'Cool', 'Faded', 'Vivid']
export function fitDimensions(i: Item, mw: number, mh: number, w: number, h: number) {
  const s = Math.min(mw / w, mh / h, 1)
  i.width = w * s
  i.height = h * s
}
export function adjustment(
  parent: HTMLElement,
  p: Piece,
  action: (a: Action) => void,
  update: () => void,
  initial: string,
) {
  const i = p.item,
    photo = isPhoto(i),
    writing = isWriting(i),
    l = p.layout
  const mw = l.width / l.base,
    mh = l.height / l.base
  const bar = node(parent, 'div', 'strip')
  const cancel = button(bar, 'Cancel', () => action('cancel'), 'cancel', true)
  cancel.dataset.action = 'cancel'
  const body = node(parent, 'div', 'adjust-body')
  const foot = node(parent, 'div', 'strip adjust-bottom')
  let sync = () => {}
  const apply = () => {
    p.render()
    if (writing) p.fitWriting()
    update()
    sync()
  }
  const tabs = photo
    ? ['Crop', 'Size', 'Finish']
    : writing
      ? ['Type', 'Size', 'Finish']
      : ['Size', 'Finish']
  const buttons = tabs.map((name) => button(bar, name, () => tab(name)))
  const done = button(bar, 'Done', () => action('done'), 'done', true)
  done.dataset.action = 'done'
  function tab(name: string) {
    sync = () => {}
    buttons.forEach((bt, n) => bt.setAttribute('aria-pressed', String(name === tabs[n])))
    body.replaceChildren()
    foot.replaceChildren()
    parent.dataset.tab = name
    if (name === 'Crop') crop()
    if (name === 'Size') size()
    if (name === 'Finish') finish()
    if (name === 'Type') type()
    sync()
    update()
  }
  const row = () => node(body, 'div', 'strip')
  const range = (title: string, value: number, func: (n: number) => void, min = 0, max = 200) => {
    const el = field(
      body,
      title,
      'range',
      value,
      (v) => {
        func(Number(v))
        el.title = title + ' · ' + v
        apply()
      },
      [min, max],
    )
    return el
  }
  function crop() {
    const r = row()
    const slider = field(
      r,
      'Zoom',
      'range',
      i.zoom,
      (v) => {
        i.zoom = Number(v)
        apply()
      },
      [1, 6, 0.01],
    )
    slider.id = 'zoom'
    const val = node(r, 'output')
    const choices = [
      'Free',
      'Original',
      '1:1',
      '4:3',
      '3:2',
      '16:9',
      '4:5',
      '2:3',
      '9:16',
      'Circle',
      'Custom',
    ]
    const ratio = pickList(body, 'Aspect ratio', choices, 'Free', (v) => {
      if (v === 'Custom') {
        custom.hidden = false
        return
      }
      custom.hidden = true
      if (v === 'Free') {
        i.lockRatio = false
        apply()
        return
      }
      const [x, y] = v.split(':').map(Number)
      const native = i.imageWidth / i.imageHeight
      changeRatio(
        v === 'Circle' ? 1 : v === 'Original' ? ((i.turns ?? 0) % 2 ? 1 / native : native) : x / y,
        v === 'Circle',
      )
    })
    const custom = row()
    custom.hidden = true
    const a = field(custom, 'W', 'number', '5', () => {}, [1, 1000])
    const b = field(custom, 'H', 'number', '4', () => {}, [1, 1000])
    button(custom, 'Set', () => changeRatio(+a.value / +b.value, false))
    function changeRatio(r: number, circle: boolean) {
      if (i.type === 'polaroid') r *= 0.745 / 0.89
      const w = Math.sqrt(i.width * i.height * r)
      fitDimensions(i, mw * 0.89, mh * 0.86, w, w / r)
      i.lockRatio = true
      i.frameShape = circle ? 'oval' : 'square'
      i.panX = i.panY = 0.5
      apply()
    }
    const rotate = (by: number) => {
      i.turns = ((i.turns ?? 0) + by + 4) % 4
      i.panX = i.panY = 0.5
      apply()
    }
    const ops = row()
    button(ops, 'Rotate left', () => rotate(3), 'rotate', true)
    button(ops, 'Rotate right', () => rotate(1), 'rotate', true).className = 'reverse'
    button(
      ops,
      'Flip horizontally',
      () => {
        i.flip = !i.flip
        apply()
      },
      'flip',
      true,
    )
    button(
      ops,
      'Flip vertically',
      () => {
        i.flipY = !i.flipY
        apply()
      },
      'flip',
      true,
    ).className = 'vertical'
    button(
      ops,
      'Center image',
      () => {
        i.panX = i.panY = 0.5
        apply()
      },
      'center',
      true,
    )
    node(foot, 'small', '', 'Drag image or edges')
    button(foot, 'Reset crop', () => {
      i.zoom = 1
      i.panX = i.panY = 0.5
      i.turns = 0
      i.flip = i.flipY = false
      i.frameShape = 'square'
      ratio.value = 'Original'
      ratio.dispatchEvent(new Event('change'))
      apply()
    })
    sync = () => {
      slider.value = String(i.zoom)
      val.textContent = Math.round(i.zoom * 100) + '%'
    }
  }
  function size() {
    const r = row()
    const set = (w: number, h: number) => {
      fitDimensions(i, mw, mh, Math.max(1, w), Math.max(1, h))
      apply()
    }
    const width = field(
      r,
      'W',
      'number',
      '',
      (v) => set(+v, locked(i) ? (+v * i.height) / i.width : i.height),
      [1, Math.ceil(mw), 0.1],
    )
    const lock = button(
      r,
      'Lock proportions',
      () => {
        i.lockRatio = !locked(i)
        tab('Size')
      },
      locked(i) ? 'lock' : 'unlock',
      true,
    )
    lock.setAttribute('aria-pressed', String(locked(i)))
    const height = field(
      r,
      'H',
      'number',
      '',
      (v) => set(locked(i) ? (+v * i.width) / i.height : i.width, +v),
      [1, Math.ceil(mh), 0.1],
    )
    const angle = range('Angle', i.angle, (v) => (i.angle = v), -180, 180)
    const loc = row()
    const x = field(
      loc,
      'X %',
      'number',
      '',
      (v) => {
        i.x = +v / 100
        apply()
      },
      [0, 100, 0.1],
    )
    const y = field(
      loc,
      'Y %',
      'number',
      '',
      (v) => {
        i.y = +v / 100
        apply()
      },
      [0, 100, 0.1],
    )
    button(
      loc,
      'Center both',
      () => {
        i.x = i.y = 0.5
        apply()
      },
      'center',
      true,
    )
    button(foot, 'Fit', () => {
      i.x = i.y = 0.5
      const f = Math.min(mw / i.width, mh / i.height) * 0.88
      set(i.width * f, i.height * f)
    })
    button(foot, 'Fill', () => {
      i.x = i.y = 0.5
      i.angle = 0
      if (photo || !locked(i)) set(mw, mh)
      else {
        const f = Math.min(mw / i.width, mh / i.height)
        set(i.width * f, i.height * f)
      }
    })
    button(foot, 'Straighten', () => {
      i.angle = 0
      apply()
    })
    sync = () => {
      angle.value = String(i.angle)
      angle.title = 'Angle · ' + Math.round(i.angle) + '°'
      width.value = String(+i.width.toFixed(1))
      height.value = String(+i.height.toFixed(1))
      x.value = String(+(i.x * 100).toFixed(1))
      y.value = String(+(i.y * 100).toFixed(1))
    }
  }
  function finish() {
    if (photo) {
      pickList(
        body,
        'Mask',
        shapes,
        shapes.find((s) => s.toLowerCase().startsWith(i.frameShape ?? 'square')) ?? shapes[0],
        (v) => {
          i.frameShape = v.split(' ')[0].toLowerCase()
          apply()
        },
      )
      pickList(
        body,
        'Filter',
        tones,
        tones.find((s) => s.toLowerCase() === i.tone) ?? 'Original',
        (v) => {
          i.tone = v.toLowerCase()
          apply()
        },
      )
      range('Light', i.brightness ?? 100, (v) => (i.brightness = v), 25, 180)
      range('Contrast', i.contrast ?? 100, (v) => (i.contrast = v), 20)
      range('Color', i.saturation ?? 100, (v) => (i.saturation = v))
    }
    range('Opacity', (i.opacity ?? 1) * 100, (v) => (i.opacity = v / 100), 5, 100)
    const r = row()
    field(
      r,
      'Border',
      'number',
      i.border ?? 0,
      (v) => {
        i.border = +v
        apply()
      },
      [0, 25],
    )
    field(r, 'Color', 'color', i.borderColor ?? '#f7edd3', (v) => {
      i.borderColor = v
      apply()
    })
    button(foot, 'Reset finish', () => {
      Object.assign(i, {
        tone: 'original',
        opacity: 1,
        brightness: 100,
        saturation: 100,
        contrast: 100,
        frameShape: 'square',
        border: 0,
      })
      tab('Finish')
      apply()
    })
  }
  function type() {
    const get = () => (i.type === 'note' ? i.noteStyle! : i.textStyle!)
    const change = (change: Partial<TextStyle>) => {
      if (i.type === 'note') i.noteStyle = noteStyle({ ...i.noteStyle, ...change })
      else i.textStyle = textStyle(i, { ...i.textStyle, ...change })
      apply()
    }
    const r = row()
    for (const [k, n] of [
      ['underline', 'Underline'],
      ['strike', 'Strike'],
      ['shadow', 'Shadow'],
    ] as const) {
      const bt = button(r, n, () => {
        change({ [k]: !get()[k] })
        bt.setAttribute('aria-pressed', String(!!get()[k]))
      })
      bt.setAttribute('aria-pressed', String(!!get()[k]))
    }
    range('Spacing', get().tracking ?? 0, (v) => change({ tracking: clamp(v, -2, 14) }), -2, 14)
    pickList(
      body,
      'Vertical',
      ['Top', 'Middle', 'Bottom'],
      get().vertical === 'end'
        ? 'Bottom'
        : (get().vertical ?? (i.type === 'note' ? 'start' : 'center')) === 'center'
          ? 'Middle'
          : 'Top',
      (v) => change({ vertical: v === 'Top' ? 'start' : v === 'Middle' ? 'center' : 'end' }),
    )
    const rr = row()
    check(rr, 'Wrap', get().wrap !== false, (v) => change({ wrap: v }))
    check(rr, 'Auto height', get().auto !== false, (v) => change({ auto: v }))
    if (i.type === 'text') {
      field(foot, 'Background', 'color', get().background ?? '#273526', (v) =>
        change({ background: v }),
      )
      button(foot, 'Clear', () => change({ background: undefined }))
    }
  }
  tab(tabs.includes(initial) ? initial : tabs[0])
  return () => sync()
}
