import type { Item } from './model'
import { faces, hex, type Family } from './notes'

export type Stationery = {
  id: string
  accent: string
  paper: string
  ink: string
  font: Family
  border: boolean
  shadow: boolean
  layout: string
  at?: number
  duration?: number
  paused?: number
  started?: number
  elapsed?: number
  zones: string[]
  tasks: { name: string; done: string }[]
  dates: string[]
  progress: number
  goal: number
  message: string
  from: string
  address: string
  date: string
  heading: string
  margin: number
  size: number
  texture: string
  open: boolean
  stamp: boolean
  seal: boolean
}

function choice(id: string, name: string, shape: string, width: number, height: number) {
  return {
    id,
    name,
    icon: '<svg aria-hidden="true" viewBox="0 0 24 24">' + shape + '</svg>',
    width,
    height,
  }
}
export const widgets = [
  choice(
    'countdown',
    'Countdown',
    '<path d="M5 3h14M5 21h14M7 3c0 7 2 6 5 9-3 3-5 2-5 9m10-18c0 7-2 6-5 9 3 3 5 2 5 9M9 8h6m-6 10h6"/>',
    309,
    167,
  ),
  choice(
    'stopwatch',
    'Stopwatch',
    '<circle cx="12" cy="14" r="8"/><path d="M12 14l3-4M10 2h4m-2 0v4m6 2 2-2"/>',
    244,
    127,
  ),
  choice(
    'digital',
    'Digital clock',
    '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M7 9v6m4-5h.2m-.2 4h.2m3-5h3v6h-3z"/>',
    235,
    112,
  ),
  choice(
    'world',
    'World clock',
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3q-8 9 0 18 8-9 0-18Z"/>',
    275,
    175,
  ),
  choice('clock', 'Clock', '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>', 204, 204),
  choice(
    'calendar',
    'Calendar',
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M7 14h.5m4 0h.5m4 0h.5M7 17h.5m4 0h.5"/>',
    255,
    267,
  ),
  choice(
    'date',
    'Date',
    '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M4 9h16M8 3v3m8-3v3m-5 8 2-2v6"/>',
    156,
    167,
  ),
  choice(
    'progress',
    'Progress',
    '<rect x="2" y="8" width="20" height="8" rx="2"/><path d="M5 10v4m3-4v4m3-4v4"/>',
    267,
    110,
  ),
  choice(
    'habit',
    'Habit tracker',
    '<circle cx="12" cy="12" r="9"/><path d="m7 12 4 4 6-8"/>',
    288,
    122,
  ),
  choice(
    'goals',
    'Daily goals',
    '<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="M11 13 22 2m-4 0v4h4"/>',
    260,
    249,
  ),
  choice('task', 'Task card', '<path d="M3 5h18v14H3ZM7 10l2 2 3-4m2 2h4M7 15h11"/>', 250, 157),
  choice(
    'reminder',
    'Reminder',
    '<path d="M4 17h16q-2-3-2-8a6 6 0 0 0-12 0q0 5-2 8Zm6 3q2 2 4 0M12 1v2"/>',
    261,
    148,
  ),
  choice(
    'quote',
    'Quote card',
    '<path d="M4 11h6v7H3v-7q0-6 6-6M15 11h6v7h-7v-7q0-6 6-6"/>',
    288,
    183,
  ),
  choice('number', 'Number', '<path d="m10 3-4 18M18 3l-4 18M4 8h17M3 16h17"/>', 200, 127),
  choice(
    'checklist',
    'Checklist',
    '<path d="m3 6 2 2 4-5M3 13l2 2 4-5M3 20l2 2 4-5M12 6h9m-9 7h9m-9 7h7"/>',
    260,
    270,
  ),
]
export const decorations = [
  choice(
    'botanical',
    'Olive sprig',
    '<path d="M5 21 17 9m-6 6C1 17 3 7 3 7s8 0 8 8Zm2-2c-2-10 8-10 8-10s0 10-8 10Zm-5 5c6 6 13-1 13-1s-7-5-13 1Z"/>',
    136,
    245,
  ),
  choice(
    'tape',
    'Washi tape',
    '<path d="M2 8 21 4l-1 3 2 1-1 3 2 3-19 4 1-3-2-1 1-3ZM10 7l-2 10m8-11-2 9"/>',
    187,
    44,
  ),
  choice('star', 'Gilt star', '<path d="m12 2 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>', 93, 89),
  choice(
    'seal',
    'Wax seal',
    '<path d="M5 12C1 2 20-2 20 11c5 9-10 15-15 6-3-2-2-4 0-5Z"/><circle cx="12" cy="12" r="5"/>',
    104,
    105,
  ),
  choice(
    'clip',
    'Paper clip',
    '<path d="m20 11-9 9C5 26-2 17 4 12l9-9c4-4 10 2 6 6l-9 9c-2 2-5-1-3-3l8-8"/>',
    53,
    147,
  ),
  choice(
    'label',
    'Gift tag',
    '<path d="M10 3h11v11l-8 8L2 11l8-8Z"/><circle cx="16" cy="8" r="1.5"/>',
    205,
    88,
  ),
  choice('arrow', 'Ink arrow', '<path d="M3 20Q4 4 21 8m-5-5 5 5-5 5"/>', 184, 83),
  choice('frame', 'Brass frame', '<path d="M2 4h20v16H2ZM5 7h14v10H5Z"/>', 300, 230),
  choice('divider', 'Flourish', '<path d="M2 12h6l4-4 4 4h6m-6 0-4 4-4-4"/>', 229, 34),
  choice('heart', 'Heart sticker', '<path d="M12 21C-8 5 9 0 12 8c4-8 20-3 0 13Z"/>', 99, 92),
  choice('icon', 'Moon sticker', '<path d="M15 3c-5 8 1 13 6 13a9 9 0 1 1-6-13Z"/>', 101, 101),
  choice('stamp', 'Postage stamp', '<path d="M4 3h16v18H4zM7 6h10v12H7zm0 9 4-5 6 6"/>', 122, 147),
]

export const letters = [
  choice(
    'letter',
    'Sealed letter',
    '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 7 6m4 0 7-6"/><circle cx="12" cy="13" r="2"/>',
    272,
    169,
  ),
  choice(
    'envelope',
    'Air mail',
    '<path d="M2 5h20v14H2zm1 1 9 8 9-8m-18 12 6-7m12 7-6-7"/>',
    302,
    145,
  ),
  choice(
    'postcard',
    'Postcard',
    '<path d="M2 5h20v14H2zm10 2v10m3-10h4v4h-4zm0 7h4m-4 2h3"/>',
    330,
    210,
  ),
  choice(
    'sheet',
    'Letter paper',
    '<path d="M5 2h10l4 4v16H5Zm10 0v5h4M8 11h8m-8 3h8m-8 3h5"/>',
    269,
    363,
  ),
  choice(
    'journal',
    'Ruled letter',
    '<path d="M6 2h14v20H6ZM3 7h4m-4 5h4m-4 5h4m4-10h5m-5 5h5m-5 5h5"/>',
    244,
    353,
  ),
]
export const options = [...widgets, ...decorations, ...letters]
export const pad = (n: number) => String(n).padStart(2, '0')
export const dateField = (d: Date) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
export const withFlap = (s: Stationery) => s.id === 'letter' || s.id === 'envelope'
export function needsSetup(i: Item) {
  return (
    i.type === 'letter' ||
    ['countdown', 'checklist', 'goals', 'task', 'reminder', 'quote'].includes(
      i.stationery?.id || '',
    )
  )
}
export function prepareStationery(item: Item, id: string) {
  const preset = options.find((opt) => opt.id === id) ?? letters[0]
  item.width = preset.width
  item.height = preset.height
  item.lockRatio = true
  const accent = ['botanical', 'label', 'checklist', 'progress', 'world'].includes(id)
    ? '#365e50'
    : ['star', 'clip', 'frame', 'divider', 'icon'].includes(id)
      ? '#bb8a42'
      : ['envelope', 'arrow', 'stamp'].includes(id)
        ? '#30476b'
        : '#963e33'
  const at = new Date()
  at.setDate(at.getDate() + 7)
  at.setHours(9, 0, 0, 0)
  const dark = ['countdown', 'digital', 'stopwatch', 'world'].includes(id)
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const zones =
    id === 'world'
      ? [
          local,
          ...['Europe/London', 'Asia/Tokyo', 'America/New_York']
            .filter((z) => z !== local)
            .slice(0, 2),
        ]
      : [local]
  const s: Stationery = {
    id: preset.id,
    accent,
    paper: dark ? '#242720' : id === 'letter' ? '#efdcba' : '#f7edd6',
    ink: dark ? '#f3deb0' : '#322a22',
    font: item.type === 'letter' || id === 'label' ? 'Caveat' : dark ? 'DM Sans' : 'EB Garamond',
    border: true,
    shadow: true,
    layout: 'classic',
    zones,
    tasks: [],
    dates: [],
    progress: 0,
    goal: 100,
    message: '',
    from: '',
    address: '',
    date: item.type === 'letter' ? dateField(new Date()) : '',
    heading: '',
    size: 7.4,
    margin: 8,
    texture: id === 'journal' ? 'Ruled' : 'Linen',
    open: false,
    seal: id === 'letter',
    stamp: id === 'envelope' || id === 'postcard',
  }
  item.stationery = s
  if (item.type === 'widget') item.angle = 0
  const titles: Record<string, string> = {
    countdown: 'One week',
    stopwatch: 'Stopwatch',
    digital: 'Local time',
    clock: 'Local time',
    world: 'World time',
    calendar: 'Calendar',
    date: 'Today',
    progress: 'Progress',
    goals: 'Daily goals',
    habit: 'Read',
    checklist: 'To do',
    task: 'Next task',
    reminder: 'Reminder',
    quote: '',
    number: 'Count',
    label: 'For you',
    seal: 'M',
    stamp: 'Poste',
  }
  item.text = item.type === 'letter' ? '' : (titles[preset.id] ?? preset.name)
  if (['countdown', 'task', 'reminder'].includes(id)) {
    s.at = at.valueOf()
    s.duration = s.at - Date.now()
  }
  if (id === 'clip' || id === 'tape' || id === 'botanical') item.angle = id === 'tape' ? -8 : 14
}

// Calendar fields are civil dates. Timers store instants so they survive travel and DST.
const formats = new Map<string, Intl.DateTimeFormat>()
export function zoneFormat(zone: string) {
  let formatter = formats.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formats.set(zone, formatter)
  }
  return formatter
}
export function zonedParts(at: number, zone: string) {
  const [day, month, year, hour, minute, second] = zoneFormat(zone).format(at).match(/\d+/g)!
  return { date: [year, month, day].join('-'), time: [hour, minute, second].join(':') }
}
export function toInstant(date: string, time: string, zone: string) {
  const wall = Date.parse(date + 'T' + time + 'Z')
  if (!Number.isFinite(wall)) return NaN
  // Probe both sides of a clock change. Skip missing local times and prefer the
  // earlier instant when clocks repeat the same hour.
  const delta = 86400000
  for (const trial of [wall - delta, wall + delta]) {
    const p = zonedParts(trial, zone)
    const offset = Date.parse(p.date + 'T' + p.time + 'Z') - trial
    const guess = wall - offset
    const check = zonedParts(guess, zone)
    if (check.date === date && check.time.slice(0, time.length) === time) return guess
  }
  return NaN
}
function validZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone.length > 64 || !zone) return false
  try {
    zoneFormat(zone)
    return true
  } catch {
    return false
  }
}
export const textures = ['Linen', 'Ruled', 'Dots', 'Graph', 'Plain']
export function sanitizeStationery(item: Item) {
  if (!['letter', 'decor', 'widget'].includes(item.type)) return
  const list = item.type === 'letter' ? letters : item.type === 'decor' ? decorations : widgets
  const raw = item.stationery
  const mock = { ...item }
  prepareStationery(mock, list.find((v) => v.id === raw?.id)?.id ?? list[0].id)
  const s = mock.stationery!
  item.stationery = s
  const cut = (value: unknown, max = 128) => (typeof value === 'string' ? value.slice(0, max) : '')
  item.text = cut(item.text, 512)
  if (!raw) return
  for (const k of ['paper', 'ink', 'accent'] as const) if (hex(raw[k])) s[k] = raw[k]
  for (const k of ['open', 'stamp', 'seal', 'shadow', 'border'] as const)
    if (typeof raw[k] === 'boolean') s[k] = raw[k]
  if (Object.hasOwn(faces, raw.font)) s.font = raw.font
  if (textures.includes(raw.texture)) s.texture = raw.texture
  if (
    [
      'classic',
      'compact',
      'minimal',
      'large',
      'square',
      'long',
      'portrait',
      'landscape',
      'round',
      'straight',
      'cut',
    ].includes(raw.layout)
  )
    s.layout = raw.layout
  for (const k of ['duration', 'started', 'elapsed', 'paused', 'at'] as const) {
    const n = raw[k]
    if (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 253402300799999) s[k] = n
  }
  for (const [key, min, max] of [
    ['progress', 0, 99999999],
    ['goal', 1, 99999999],
    ['size', 3, 13],
    ['margin', 3, 20],
  ] as const) {
    if (Number.isFinite(raw[key])) s[key] = Math.max(min, Math.min(max, raw[key]))
  }
  s.message = cut(raw.message, 12000)
  s.from = cut(raw.from)
  s.address = cut(raw.address, 512)
  s.heading = cut(raw.heading)
  const validDate = (d: unknown): d is string =>
    typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d))
  s.date = validDate(raw.date) ? raw.date : ''
  if (Array.isArray(raw.zones))
    s.zones = s.zones.map((old, j) => (validZone(raw.zones[j]) ? raw.zones[j] : old))
  if (Array.isArray(raw.tasks))
    s.tasks = raw.tasks.slice(0, 7).map((t) => ({ name: cut(t?.name), done: cut(t?.done, 10) }))
  if (Array.isArray(raw.dates)) s.dates = raw.dates.slice(-370).filter(validDate)
}
export const remaining = (s: Stationery, now = Date.now()) =>
  Math.max(0, s.paused ?? (s.at ?? 0) - now)
export const elapsed = (s: Stationery, now = Date.now()) =>
  (s.elapsed ?? 0) + (s.started ? Math.max(0, now - s.started) : 0)
export const isDone = (s: Stationery, done: string) =>
  s.id === 'goals' ? done === dateField(new Date()) : !!done

// Synchronous, reversible mutations for the board transaction and history layer.
export function mutate(i: Item, action: string, now = Date.now()) {
  const s = i.stationery
  if (!s) return false
  switch (action) {
    case 'flap':
      if (!withFlap(s)) return false
      s.open = !s.open
      i.height *= s.open ? 1.75 : 1 / 1.75
      break
    case 'pause':
      if (s.paused === undefined) s.paused = remaining(s, now)
      else {
        s.at = now + s.paused
        delete s.paused
      }
      break
    case 'reset':
      if (s.id === 'stopwatch') {
        s.elapsed = 0
        delete s.started
      } else if (s.duration) {
        s.at = now + s.duration
        delete s.paused
      }
      break
    case 'start':
      if (s.started) {
        s.elapsed = elapsed(s, now)
        delete s.started
      } else s.started = now
      break
    case 'plus':
    case 'minus':
      s.progress = Math.min(
        s.id === 'number' ? 99999999 : s.goal,
        Math.max(0, s.progress + (action === 'plus' ? 1 : -1)),
      )
      break
    case 'finish':
      s.progress = s.progress ? 0 : 1
      break
    default: {
      if (action.startsWith('task-')) {
        const t = s.tasks[Number(action.slice(5))]
        if (!t) return false
        t.done = isDone(s, t.done) ? '' : dateField(new Date(now))
      } else if (action.startsWith('day-')) {
        const d = action.slice(4)
        if (!/^\d{4}-\d\d-\d\d$/.test(d) || d > dateField(new Date(now))) return false
        s.dates = s.dates.includes(d) ? s.dates.filter((v) => v !== d) : [...s.dates, d].slice(-370)
      } else return false
    }
  }
  return true
}
