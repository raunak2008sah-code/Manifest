import type { Item } from './model'
import { faces, type Family } from './notes'
import { sound } from './sound'
import {
  options,
  textures,
  withFlap,
  mutate,
  isDone,
  dateField,
  zonedParts,
  toInstant,
} from './stationery-data'
import './stationery-editor.css'

function el<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  cls = '',
  text = '',
) {
  const node = document.createElement(tag)
  node.className = cls
  node.textContent = text
  parent.append(node)
  return node
}
function btn(parent: HTMLElement, name: string, run: () => void, cls = '') {
  const node = el(parent, 'button', cls, name)
  node.type = 'button'
  node.onclick = run
  return node
}
const zones = () =>
  Array.from(
    new Set([
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      'UTC',
      ...Intl.supportedValuesOf('timeZone'),
    ]),
  )
const short = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
type Render = (item: Item, face: HTMLElement) => void

// All controls and preview interactions update a private draft. Escape discards
// the entire transaction, including title, size, timer state and envelope contents.
export function editor(i: Item, render: Render, tick: Render): Promise<boolean> {
  const draft = structuredClone(i)
  const s = draft.stationery
  if (!s) return Promise.resolve(false)
  const isLetter = i.type === 'letter'
  const isDecor = i.type === 'decor'
  const flap = withFlap(s)
  const timed = ['countdown', 'task', 'reminder'].includes(s.id)
  const clock = ['clock', 'digital', 'world'].includes(s.id)
  const listing = ['checklist', 'goals'].includes(s.id)
  const watch = s.id === 'stopwatch'
  const count = s.id === 'countdown'
  const format = options.find((o) => o.id === s.id)!
  const dialog = document.createElement('dialog')
  dialog.className = 'st-dialog'
  dialog.setAttribute('aria-label', format.name)
  const titlebar = el(dialog, 'header')
  el(titlebar, 'h2', '', format.name)
  const cancel = () => dialog.close('cancel')
  btn(titlebar, 'Cancel', cancel, 'st-cancel')
  const save = btn(titlebar, 'Save', () => form.requestSubmit(), 'st-save')
  const panels = el(dialog, 'div', 'st-panels')
  const stage = el(panels, 'section', 'st-stage')
  const preview = el(stage, 'div', 'st-preview')
  const face = el(preview, 'div', 'face')
  const actions = el(stage, 'div', 'st-stage-row')
  const form = el(panels, 'form', 'st-form')
  const fields = el(form, 'section', 'st-fields')
  const styles = el(form, 'section', 'st-fields')
  el(styles, 'h3', 'st-wide', 'Appearance')
  const refreshers: (() => void)[] = []
  const validates: (() => boolean)[] = []
  function refresh() {
    const ratio = draft.width / draft.height
    preview.style.aspectRatio = String(ratio)
    preview.style.width = 'min(100%,calc((100cqh - 60px) * ' + ratio + '))'
    render(draft, face)
    for (const update of refreshers) update()
  }
  function row(parent: HTMLElement, name: string, wide = false) {
    const label = el(parent, 'label', wide ? 'st-wide' : '')
    el(label, 'span', '', name)
    return label
  }
  function input(
    parent: HTMLElement,
    name: string,
    value: string,
    set: (v: string) => void,
    type = 'text',
    wide = true,
    max = 48,
  ) {
    const field = el(row(parent, name, wide), 'input')
    field.type = type
    field.value = value
    field.maxLength = max
    field.oninput = () => {
      set(field.value)
      refresh()
    }
    return field
  }
  function number(
    parent: HTMLElement,
    name: string,
    value: number,
    min: number,
    max: number,
    set: (v: number) => void,
  ) {
    const f = input(
      parent,
      name,
      String(value),
      (v) => set(short(Number(v) || 0, min, max)),
      'number',
      false,
    )
    f.required = true
    f.min = String(min)
    f.max = String(max)
    return f
  }
  function area(name: string, value: string, set: (v: string) => void, rows: number, max: number) {
    const f = el(row(fields, name, true), 'textarea')
    f.rows = rows
    f.maxLength = max
    f.value = value
    f.oninput = () => {
      set(f.value)
      refresh()
    }
    return f
  }
  function select(
    parent: HTMLElement,
    name: string,
    value: string,
    choices: string[],
    set: (v: string) => void,
    wide = true,
  ) {
    const f = el(row(parent, name, wide), 'select')
    f.setAttribute('aria-label', name)
    for (const v of new Set([...choices, value])) {
      const opt = new Option(v[0].toUpperCase() + v.slice(1).replaceAll('_', ' '), v)
      if (name === 'Font family') opt.style.fontFamily = faces[v as Family]
      f.add(opt)
    }
    f.value = value
    f.onchange = () => {
      set(f.value)
      refresh()
    }
    return f
  }
  function check(
    parent: HTMLElement,
    name: string,
    key: 'border' | 'shadow' | 'stamp' | 'seal' | 'open',
    before?: () => void,
  ) {
    const label = el(parent, 'label', 'st-check')
    const f = el(label, 'input')
    f.type = 'checkbox'
    f.checked = s![key]
    el(label, 'span', '', name)
    f.onchange = () => {
      before?.()
      s![key] = f.checked
      refresh()
    }
    refreshers.push(() => {
      f.checked = s![key]
    })
  }
  function control(label: string, action: string) {
    const b = btn(actions, label, () => act(action))
    refreshers.push(() => {
      if (action === 'flap') b.textContent = s!.open ? 'Close envelope' : 'Open envelope'
      if (action === 'pause') b.textContent = s!.paused === undefined ? 'Pause' : 'Resume'
      if (action === 'start') b.textContent = s!.started ? 'Pause' : s!.elapsed ? 'Resume' : 'Start'
    })
    return b
  }
  function act(action: string) {
    if (!mutate(draft, action)) return
    if (action === 'flap') sound.paper(s!.open)
    else sound.menu()
    if (['pause', 'reset'].includes(action)) syncTarget()
    refresh()
  }
  face.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-stationery-action]')
    if (target?.dataset.stationeryAction) act(target.dataset.stationeryAction)
  })
  const title = (label = 'Title', max = 50) =>
    input(fields, label, draft.text, (v) => (draft.text = v), 'text', true, max)
  let syncTarget = () => {}
  if (!isLetter && !isDecor && !['date', 'calendar', 'quote'].includes(s.id)) {
    title().autofocus = !['task', 'reminder'].includes(s.id)
  }
  if (isLetter) {
    title('Recipient', 80)
    input(fields, 'Sender / signature', s.from, (v) => (s.from = v), 'text', true, 98)
    const body = area('Message', s.message, (v) => (s.message = v), 7, 12000)
    body.className = 'st-message'
    refreshers.push(() => {
      body.style.fontFamily = faces[s.font]
      body.style.fontSize = s.font === 'Caveat' ? '1.43rem' : '1.05rem'
    })
    area('Address', s.address, (v) => (s.address = v), 2, 250)
    input(fields, 'Heading', s.heading, (v) => (s.heading = v), 'text', true, 70)
    input(fields, 'Date', s.date, (v) => (s.date = v), 'date')
    if (flap) {
      control('Open envelope', 'flap')
      check(fields, 'Wax seal', 'seal')
      check(fields, 'Stamp', 'stamp')
    } else {
      check(fields, 'Stamp', 'stamp')
      check(fields, 'Wax seal', 'seal')
    }
    // The full message remains available even if its selected paper is too small.
    const reader = el(stage, 'section', 'st-reader')
    reader.tabIndex = 0
    reader.hidden = true
    reader.setAttribute('aria-label', 'Letter')
    const read = btn(actions, 'Read letter', () => {
      reader.hidden = !reader.hidden
      preview.hidden = !reader.hidden
      read.textContent = reader.hidden ? 'Read letter' : 'Show design'
      if (!reader.hidden) reader.focus({ preventScroll: true })
      sound.paper(!reader.hidden)
    })
    refreshers.push(() => {
      reader.style.fontFamily = faces[s.font]
      reader.style.backgroundColor = s.paper
      reader.style.color = s.ink
      reader.textContent = [s.heading, s.date, draft.text, s.address, s.message, s.from]
        .filter(Boolean)
        .join('\n\n')
    })
    if (flap && s.message) {
      sound.paper(true)
    }
    select(
      styles,
      flap ? 'Envelope shape' : 'Paper size',
      s.layout,
      flap ? ['classic', 'square', 'long'] : ['classic', 'portrait', 'landscape', 'square'],
      (v) => {
        s.layout = v
        const foldedWidth = flap ? 272 : 270
        const ratio =
          v === 'square'
            ? 1
            : v === 'long'
              ? 2.32
              : v === 'portrait'
                ? 1 / Math.SQRT2
                : v === 'landscape'
                  ? Math.SQRT2
                  : format.width / format.height
        draft.width =
          v === 'classic'
            ? format.width
            : v === 'landscape'
              ? 352
              : v === 'long'
                ? 334
                : foldedWidth
        draft.height = (draft.width / ratio) * (s.open && flap ? 1.75 : 1)
      },
    )
    select(styles, 'Paper texture', s.texture, textures, (v) => (s.texture = v))
    const size = number(styles, 'Type size', s.size, 3, 13, (v) => (s.size = v))
    size.step = '0.1'
    number(styles, 'Margin', s.margin, 3, 20, (v) => (s.margin = v))
  }
  if (timed) {
    const instant = zonedParts(s.at!, s.zones[0])
    const day = input(fields, 'Target date', instant.date, () => updateDate(), 'date', false)
    const time = input(fields, 'Target time', instant.time, () => updateDate(), 'time', false)
    day.required = time.required = true
    day.min = '1970-01-01'
    day.max = '9998-12-31'
    time.step = '1'
    const zone = select(fields, 'Time zone', s.zones[0], zones(), (v) => {
      s.zones[0] = v
      updateDate()
    })
    const info = el(fields, 'div', 'st-wide st-hint')
    info.textContent = count
      ? 'Pause holds the remaining time. Reset starts the original duration again.'
      : 'The due date appears on the card.'
    function updateDate() {
      const at = toInstant(day.value, time.value, zone.value)
      if (!Number.isFinite(at)) {
        time.setCustomValidity('Choose a valid time in this time zone.')
        return
      }
      time.setCustomValidity('')
      s!.at = at
      s!.duration = Math.max(0, at - Date.now())
      delete s!.paused
    }
    syncTarget = () => {
      const chosen = zonedParts(s.at!, s.zones[0])
      day.value = chosen.date
      time.value = chosen.time
    }
    if (count) {
      control('Pause', 'pause')
      control('Reset', 'reset')
      select(styles, 'Display', s.layout, ['classic', 'compact', 'minimal', 'large'], (v) => {
        s.layout = v
        const [w, h] = v === 'compact' ? [255, 82] : v === 'large' ? [433, 266] : [309, 167]
        draft.width = w
        draft.height = h
      })
    } else {
      area('Details', s.message, (v) => (s.message = v), 4, 550)
      const done = btn(actions, 'Complete', () => act('finish'))
      refreshers.push(() => {
        done.textContent = s.progress ? 'Reopen' : 'Complete'
      })
    }
  }
  if (clock) {
    for (const [index, z] of s.zones.entries()) {
      const name = s.id === 'world' ? 'Time zone ' + (index + 1) : 'Time zone'
      select(fields, name, z, zones(), (value) => {
        s.zones[index] = value
        if (
          s.id !== 'world' &&
          [z.split('/').pop()!.replaceAll('_', ' '), 'Local time'].includes(draft.text)
        ) {
          draft.text = value.split('/').pop()!.replaceAll('_', ' ')
          fields.querySelector('input')!.value = draft.text
        }
      })
    }
  }
  if (s.id === 'calendar' || s.id === 'date') {
    const calendar = s.id === 'calendar'
    const day = input(
      fields,
      calendar ? 'Highlight a date' : 'Fixed date',
      s.date,
      (v) => (s.date = v),
      'date',
    )
    btn(
      fields,
      'Follow today',
      () => {
        s.date = ''
        day.value = ''
        refresh()
      },
      'st-aux',
    )
    el(fields, 'small', 'st-wide st-hint', 'Leave the date empty to follow today.')
  }
  if (watch) {
    control('Start', 'start')
    control('Reset', 'reset')
  }
  if (listing) {
    const list = el(fields, 'div', 'st-wide st-tasks')
    if (s.id === 'goals')
      el(fields, 'small', 'st-wide st-hint', 'Checkmarks reset at local midnight.')
    const add = btn(
      fields,
      '+ Add item',
      () => {
        s.tasks.push({ name: '', done: '' })
        rebuild()
        refresh()
        list.querySelectorAll<HTMLInputElement>('input[type=text]')[s.tasks.length - 1]?.focus()
      },
      'st-aux',
    )
    function rebuild() {
      list.replaceChildren()
      s!.tasks.forEach((task, k) => {
        const row = el(list, 'div')
        const done = el(row, 'input')
        done.type = 'checkbox'
        done.setAttribute('aria-label', 'Complete item ' + (k + 1))
        done.checked = isDone(s!, task.done)
        done.onchange = () => act('task-' + k)
        const field = el(row, 'input')
        field.type = 'text'
        field.maxLength = 78
        field.placeholder = 'Item ' + (k + 1)
        field.setAttribute('aria-label', field.placeholder)
        field.value = task.name
        field.oninput = () => {
          task.name = field.value
          refresh()
        }
        btn(row, '×', () => {
          s!.tasks.splice(k, 1)
          rebuild()
          refresh()
        }).setAttribute('aria-label', 'Remove item ' + (k + 1))
      })
      add.disabled = s!.tasks.length >= 7
    }
    if (!s.tasks.length) s.tasks.push({ name: '', done: '' })
    rebuild()
    refreshers.push(() =>
      list
        .querySelectorAll<HTMLInputElement>('input[type=checkbox]')
        .forEach((b, k) => (b.checked = isDone(s, s.tasks[k].done))),
    )
    validates.push(() => {
      const first = list.querySelector<HTMLInputElement>('input[type=text]')
      if (!s.tasks.some((t) => t.name.trim())) {
        if (!first) add.click()
        const f = list.querySelector<HTMLInputElement>('input[type=text]')!
        f.setCustomValidity('Enter an item.')
        f.reportValidity()
        f.setCustomValidity('')
        return false
      }
      return true
    })
  }
  if (s.id === 'habit') {
    const week = el(fields, 'div', 'st-wide st-week')
    el(
      fields,
      'small',
      'st-wide st-hint',
      'Mark any of the last seven days. A year of activity stays with this tracker.',
    )
    for (let n = 6; n >= 0; n--) {
      const day = new Date()
      day.setDate(day.getDate() - n)
      const key = dateField(day)
      const b = btn(week, String(day.getDate()), () => act('day-' + key))
      b.setAttribute('aria-label', key)
      refreshers.push(() => b.setAttribute('aria-pressed', String(s.dates.includes(key))))
    }
  }
  if (s.id === 'number' || s.id === 'progress') {
    const f = number(fields, 'Value', s.progress, 0, 99999999, (v) => (s.progress = v))
    refreshers.push(() => {
      if (document.activeElement !== f) f.value = String(s.progress)
    })
    if (s.id === 'progress') {
      const goal = number(fields, 'Goal', s.goal, 1, 99999999, (v) => (s.goal = v))
      refreshers.push(() => {
        f.max = String(Math.max(1, goal.valueAsNumber || 1))
      })
    }
    control('−', 'minus').setAttribute('aria-label', 'Decrease')
    control('+', 'plus').setAttribute('aria-label', 'Increase')
  }
  if (s.id === 'quote') {
    area('Quote', s.message, (v) => (s.message = v), 4, 500).required = true
    input(fields, 'Author', s.from, (v) => (s.from = v))
  }
  if (isDecor) {
    if (['seal', 'stamp', 'label'].includes(s.id))
      title(s.id === 'seal' ? 'Initial' : 'Label', s.id === 'seal' ? 1 : s.id === 'stamp' ? 7 : 20)
    else fields.hidden = true
  }
  if (!isDecor || ['seal', 'stamp', 'label'].includes(s.id))
    select(styles, 'Font family', s.font, Object.keys(faces), (v) => (s.font = v as Family))
  const colors = el(styles, 'div', 'st-wide st-colors')
  function tint(label: string, key: 'accent' | 'paper' | 'ink') {
    const f = input(colors, label, s![key], (v) => (s![key] = v), 'color', false)
    f.setAttribute('aria-label', label)
    refreshers.push(() => {
      if (f.value !== s![key]) f.value = s![key]
    })
  }
  tint('Accent', 'accent')
  if (!isDecor || ['label', 'stamp', 'tape', 'icon'].includes(s.id))
    tint(isLetter ? 'Paper' : 'Background', 'paper')
  if (!isDecor) tint('Ink', 'ink')
  const palette = el(styles, 'div', 'st-wide st-presets')
  for (const [name, accent, paper, ink] of [
    ['Parchment', '#973f33', '#f5e4be', '#36271f'],
    ['Sage', '#346456', '#dce5d6', '#252e22'],
    ['Wisteria', '#674c78', '#eaddee', '#39253e'],
    ['Rose', '#a54455', '#f7d9cc', '#492c31'],
    ['Marine', '#417089', '#e1eff1', '#20323a'],
    ['Midnight', '#dea655', '#262b30', '#fbedc8'],
  ]) {
    const b = btn(palette, '', () => {
      s.accent = accent
      s.ink = ink
      s.paper = paper
      refresh()
    })
    b.style.background = 'linear-gradient(135deg,' + accent + ' 50%,' + paper + ' 50%)'
    b.title = name
    b.setAttribute('aria-label', name)
  }
  if (!isDecor && s.id !== 'clock') check(styles, 'Border', 'border')
  check(styles, 'Shadow', 'shadow')
  if (!actions.childElementCount) actions.hidden = true
  form.onsubmit = (e) => {
    e.preventDefault()
    if (!validates.every((fn) => fn())) return
    s.tasks = s.tasks.filter((t) => t.name.trim())
    i.text = draft.text
    i.stationery = s
    i.height = draft.height
    i.width = draft.width
    dialog.close('save')
  }
  for (const type of ['pointerdown', 'keydown', 'paste'])
    dialog.addEventListener(type, (e) => e.stopPropagation())
  dialog.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      save.click()
    }
  })
  return new Promise<boolean>((resolve) => {
    document.body.append(dialog)
    const timer = window.setInterval(() => tick(draft, face), 1000)
    dialog.onclose = () => {
      clearInterval(timer)
      dialog.remove()
      if (isLetter) sound.paper(false)
      resolve(dialog.returnValue === 'save')
    }
    dialog.showModal()
    refresh()
  })
}
