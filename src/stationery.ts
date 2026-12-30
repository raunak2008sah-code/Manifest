import type { Item } from './model'
import { faces } from './notes'
import { sound } from './sound'
import { decoration, envelope, writingPaper } from './keepsakes'
import {
  mutate,
  withFlap,
  remaining,
  elapsed,
  zoneFormat,
  zonedParts,
  pad,
  dateField,
  isDone,
  type Stationery,
} from './stationery-data'
import { editor } from './stationery-editor'
import './stationery.css'
export {
  widgets,
  letters,
  decorations,
  prepareStationery,
  sanitizeStationery,
  needsSetup,
  type Stationery,
} from './stationery-data'

export async function editStationery(i: Item) {
  return editor(i, renderStationery, tickStationery)
}
export function stationeryAction(i: Item, action: string) {
  if (!mutate(i, action)) return false
  if (action === 'flap') sound.paper(i.stationery!.open)
  else sound.menu()
  return true
}

const makeClock = () => {
  let marks = ''
  for (let k = 0; k < 60; k++) {
    const angle = k * 6
    marks +=
      '<path d="M50 4v' +
      (k % 5 === 0 ? 4 : 1.8) +
      '" stroke-width="' +
      (k % 5 === 0 ? 1 : 0.4) +
      '" transform="rotate(' +
      angle +
      ' 50 50)"/>'
    if (k % 5 === 0)
      marks +=
        '<text x="' +
        (50 + 35 * Math.sin((angle * Math.PI) / 180)) +
        '" y="' +
        (53 - 35 * Math.cos((angle * Math.PI) / 180)) +
        '">' +
        (k / 5 || 12) +
        '</text>'
  }
  return (
    '<div class="brass-dial"><svg viewBox="0 0 100 100" aria-hidden="true">' +
    marks +
    '</svg><small></small><b class="hand hr"></b><b class="hand min"></b><b class="hand sec"></b><i></i></div>'
  )
}
const dial = makeClock()

function updateCalendar(face: HTMLElement, at?: number) {
  const now = new Date()
  const shown = at ? new Date(at) : now
  const day = dateField(now)
  const cal = face.querySelector<HTMLElement>('.cal-page')!
  if (cal.dataset.today === day) return
  cal.dataset.today = day
  const same = shown.getFullYear() === now.getFullYear() && shown.getMonth() === now.getMonth()
  const first = new Date(shown.getFullYear(), shown.getMonth(), 1).getDay()
  const length = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate()
  cal.querySelector('strong')!.textContent = shown.toLocaleDateString('en-US', { month: 'long' })
  cal.querySelector('small')!.textContent = String(shown.getFullYear())
  const grid = cal.querySelector('section')!
  const fragment = document.createDocumentFragment()
  for (const label of 'MTWTFSS') {
    const el = document.createElement('b')
    el.textContent = label
    fragment.append(el)
  }
  for (let n = 1; n <= length; n++) {
    const el = document.createElement('span')
    el.textContent = String(n)
    if (n === 1) el.style.gridColumnStart = String(((first + 6) % 7) + 1)
    if (at && shown.getDate() === n) el.classList.add('marked')
    if (same && now.getDate() === n) el.classList.add('today')
    fragment.append(el)
  }
  grid.replaceChildren(fragment)
}
function write(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value
}

function dayLabel(date: Date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
function target(s: Stationery) {
  return new Date(s.at ?? 0).toLocaleString('en-US', {
    timeZone: s.zones[0],
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })
}
const get = (el: HTMLElement, selector: string) => el.querySelector<HTMLElement>(selector)!
function button(el: HTMLElement, action: string, label: string) {
  el.dataset.stationeryAction = action
  el.setAttribute('aria-label', label)
  el.title = label
}
function actionRow(el: HTMLElement, s: Stationery) {
  const reset = s.id === 'stopwatch' || s.id === 'countdown'
  const clock = s.id === 'stopwatch'
  const first = clock
    ? s.started
      ? 'Pause'
      : s.elapsed
        ? 'Resume'
        : 'Start'
    : reset
      ? s.paused === undefined
        ? 'Pause'
        : 'Resume'
      : '−'
  const second = reset ? 'Reset' : '+'
  el.innerHTML = '<span></span><span></span>'
  const a = get(el, 'span'),
    b = get(el, 'span:last-child')
  write(a, first)
  write(b, second)
  button(a, clock ? 'start' : reset ? 'pause' : 'minus', reset ? first : 'Decrease')
  button(b, reset ? 'reset' : 'plus', reset ? second : 'Increase')
}
function checklist(face: HTMLElement, s: Stationery) {
  const sec = get(face, 'section')
  const done = s.tasks.filter((t) => isDone(s, t.done)).length
  write(get(face, 'small'), done + ' / ' + s.tasks.length)
  sec.replaceChildren()
  for (const [n, task] of s.tasks.entries()) {
    const row = document.createElement('span')
    row.textContent = task.name
    row.classList.toggle('checked', isDone(s, task.done))
    button(row, 'task-' + n, 'Toggle ' + task.name)
    sec.append(row)
  }
}
function updateDay(face: HTMLElement, s: Stationery, now: Date) {
  const body = face.firstElementChild as HTMLElement
  const today = dateField(now)
  if (body.dataset.date === today) return
  body.dataset.date = today
  if (s.id === 'goals' || s.id === 'checklist') checklist(face, s)
  else if (s.id === 'date') {
    const day = s.date ? new Date(s.date + 'T12:00') : now
    write(get(face, 'strong'), day.toLocaleDateString('en-US', { weekday: 'long' }))
    write(get(face, 'b'), String(day.getDate()))
    write(get(face, 'small'), day.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }))
  } else if (s.id === 'habit') {
    const start = new Date(now)
    start.setDate(now.getDate() - 6)
    const week = get(face, 'section')
    week.replaceChildren()
    for (let k = 0; k < 7; k++) {
      const date = dateField(start)
      const d = document.createElement('span')
      d.innerHTML = '<small></small><b></b>'
      const name = start.toLocaleDateString('en-US', { weekday: 'short' })
      write(get(d, 'small'), name)
      write(get(d, 'b'), String(start.getDate()))
      button(d, 'day-' + date, 'Toggle ' + dayLabel(start))
      d.classList.toggle('checked', s.dates.includes(date))
      week.append(d)
      start.setDate(start.getDate() + 1)
    }
  }
}
function setFlap(face: HTMLElement, s: Stationery) {
  face.classList.toggle('st-open', s.open)
  const flap = get(face, '[data-stationery-action]')
  button(flap, 'flap', s.open ? 'Close envelope' : 'Open envelope')
}
export function tickStationery(i: Item, face: HTMLElement) {
  const s = i.stationery
  if (!s || !face.firstElementChild || i.type !== 'widget') return
  const now = Date.now()
  switch (s.id) {
    case 'clock': {
      const [h, m, sec] = zonedParts(now, s.zones[0]).time.split(':').map(Number)
      const values = [(h % 12) * 30 + m / 2 + sec / 120, 6 * m + sec / 10, 6 * sec]
      face.querySelectorAll<HTMLElement>('.hand').forEach((el, j) => {
        el.style.transform = 'rotate(' + values[j] + 'deg)'
      })
      break
    }
    case 'digital':
      write(get(face, 'b'), zonedParts(now, s.zones[0]).time)
      break
    case 'world': {
      face.querySelectorAll<HTMLElement>('b').forEach((el, j) => {
        const fields = zoneFormat(s.zones[j]).format(now)
        write(el, fields.split(', ')[1]?.slice(0, 5) || fields.slice(-8, -3))
        write(el.nextElementSibling!, fields.slice(0, 5))
      })
      break
    }
    case 'stopwatch': {
      const passed = Math.floor(elapsed(s, now) / 1000)
      write(
        get(face, 'b'),
        [Math.floor(passed / 3600), Math.floor(passed / 60) % 60, passed % 60].map(pad).join(':'),
      )
      break
    }
    case 'countdown': {
      const left = Math.ceil(remaining(s, now) / 1000)
      const values = [
        Math.floor(left / 86400),
        Math.floor(left / 3600) % 24,
        Math.floor(left / 60) % 60,
        left % 60,
      ]
      face.querySelectorAll<HTMLElement>('.count-tile b').forEach((el, j) => {
        const value = pad(values[j])
        if (el.textContent !== value) {
          write(el, value)
          if (value.length > 2) el.style.fontSize = 23 / value.length + 'cqw'
          else el.style.removeProperty('font-size')
        }
      })
      const time = get(face, 'time')
      write(time, !left ? 'Time reached' : s.paused !== undefined ? 'Paused' : time.dataset.target!)
      break
    }
    case 'calendar':
      updateCalendar(face, s.date ? new Date(s.date + 'T12:00').valueOf() : undefined)
      break
    case 'task':
    case 'reminder': {
      const time = get(face, 'time')
      const due = now >= (s.at ?? 0) && !s.progress
      time.classList.toggle('due', due)
      write(time, s.progress ? 'Completed' : (due ? 'Due · ' : '') + time.dataset.target!)
      break
    }
    case 'date':
    case 'habit':
    case 'goals':
      updateDay(face, s, new Date(now))
      break
  }
}
const cache = new WeakMap<HTMLElement, Stationery>()
export function renderStationery(i: Item, face: HTMLElement) {
  const s = i.stationery
  if (!s) return
  // Keep the same paper while the flap is moving. Resize is handled by container units.
  const prior = cache.get(face)
  const key = JSON.stringify([i.text, s])
  if (signatures.get(face) === key) return
  signatures.set(face, key)
  if (
    withFlap(s) &&
    prior &&
    prior.open !== s.open &&
    JSON.stringify([titles.get(face), { ...prior, open: s.open }]) === key
  ) {
    setFlap(face, s)
    prior.open = s.open
    return
  }
  cache.set(face, { ...s })
  titles.set(face, i.text)
  face.classList.add('stationery')
  face.dataset.object = s.id
  face.dataset.kind = i.type
  face.dataset.layout = s.layout
  face.dataset.texture = s.texture
  face.classList.toggle('st-flat', !s.shadow)
  face.classList.toggle('st-unlined', !s.border)
  face.classList.remove('st-open')
  face.style.setProperty('--accent', s.accent)
  face.style.setProperty('--paper', s.paper)
  face.style.setProperty('--ink', s.ink)
  face.style.setProperty('--type', faces[s.font])
  face.style.setProperty('--inset', s.margin + 'cqw')
  face.style.setProperty('--letters', s.size + 'cqw')
  if (i.type === 'decor') {
    decoration(face, s.id, i.text)
    return
  }
  if (i.type === 'letter') {
    if (withFlap(s)) {
      envelope(face, i)
      setFlap(face, s)
    } else writingPaper(face, i)
    return
  }
  switch (s.id) {
    case 'clock':
      face.innerHTML = dial
      write(get(face, 'small'), i.text)
      break
    case 'calendar':
      face.innerHTML =
        '<div class="cal-page"><header><strong></strong><small></small></header><section></section></div>'
      break
    case 'checklist':
    case 'goals':
      face.innerHTML =
        '<div class="task-leaf"><header><strong></strong><small></small></header><section></section></div>'
      write(get(face, 'strong'), i.text)
      checklist(face, s)
      break
    case 'countdown':
      face.innerHTML =
        '<div class="count-wrap"><strong></strong><section>' +
        ['Days', 'Hours', 'Min', 'Sec']
          .map((label) => '<div class="count-tile"><b></b><small>' + label + '</small></div>')
          .join('') +
        '</section><footer><time></time><div class="quick-row"></div></footer></div>'
      write(get(face, 'strong'), i.text)
      get(face, 'time').dataset.target = target(s)
      break
    case 'date':
      face.innerHTML = '<div class="st-date"><strong></strong><b></b><small></small></div>'
      break
    case 'world': {
      face.innerHTML = '<div class="st-world"><strong></strong></div>'
      write(get(face, 'strong'), i.text)
      for (const zone of s.zones) {
        const row = document.createElement('section')
        row.innerHTML = '<span></span><b></b><small></small>'
        write(get(row, 'span'), zone.split('/').pop()!.replaceAll('_', ' '))
        face.firstElementChild!.append(row)
      }
      break
    }
    case 'stopwatch':
    case 'digital':
    case 'number':
      face.innerHTML =
        '<div class="st-display"><strong></strong><b></b><div class="quick-row"></div></div>'
      write(get(face, 'strong'), i.text)
      if (s.id === 'number') write(get(face, 'b'), String(s.progress))
      if (s.id === 'digital') get(face, '.quick-row').remove()
      break
    case 'habit':
      face.innerHTML = '<div class="st-habit"><strong></strong><section></section></div>'
      write(get(face, 'strong'), i.text)
      break
    case 'progress':
      face.innerHTML =
        '<div class="st-progress"><header><strong></strong><small></small></header><section><span></span></section><footer><span></span><div class="quick-row"></div></footer></div>'
      write(get(face, 'strong'), i.text)
      write(get(face, 'small'), Math.round((s.progress / s.goal) * 100) + '%')
      get(face, 'section span').style.width = Math.min(100, (s.progress / s.goal) * 100) + '%'
      write(get(face, 'footer span'), s.progress + ' / ' + s.goal)
      break
    case 'task':
    case 'reminder': {
      face.innerHTML =
        '<div class="st-card"><header><small></small><time></time></header><strong></strong><p></p></div>'
      write(get(face, 'small'), s.id)
      get(face, 'time').dataset.target = target(s)
      const title = get(face, 'strong')
      write(title, i.text)
      button(title, 'finish', 'Toggle completion')
      title.classList.toggle('checked', !!s.progress)
      write(get(face, 'p'), s.message)
      break
    }
    case 'quote':
      face.innerHTML = '<div class="st-quote"><p></p><small></small></div>'
      write(get(face, 'p'), s.message)
      write(get(face, 'small'), s.from)
      break
  }
  const row = face.querySelector<HTMLElement>('.quick-row')
  if (row) actionRow(row, s)
  tickStationery(i, face)
}
const signatures = new WeakMap<HTMLElement, string>()
const titles = new WeakMap<HTMLElement, string>()
