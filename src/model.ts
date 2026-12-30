import type { NoteStyle, TextStyle } from './notes'
import type { TextRun } from './clipboard'

export type Kind = 'photo' | 'polaroid' | 'note' | 'text'
export type Item = {
  id: string
  type: Kind
  x: number
  y: number
  width: number
  height: number
  angle: number
  z: number
  created: number
  updated: number
  rev: number
  mediaId?: string
  imageWidth: number
  imageHeight: number
  alt: string
  zoom: number
  panX: number
  panY: number
  text: string
  noteStyle?: NoteStyle
  textStyle?: TextStyle
  runs?: TextRun[]
  fontSize: number
  font: 'script' | 'serif' | 'sans'
  color: number
  align: 'left' | 'center' | 'right'
  paper: 'ivory' | 'cream' | 'none'
  pin: number
}
export interface Media {
  blob: Blob
  preview: string
  mediaId: string
  imageWidth: number
  imageHeight: number
  alt: string
}
export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))
export const rad = (deg: number) => (deg * Math.PI) / 180
export const isPhoto = (i: Item) => i.type === 'photo' || i.type === 'polaroid'
export const uid = () => crypto.randomUUID()

export function create(type: Kind, z: number, media?: Media): Item {
  const note = type === 'note',
    text = type === 'text'
  const time = Date.now()
  const item: Item = {
    type,
    id: uid(),
    created: time,
    updated: time,
    rev: 0,
    x: 0.5,
    y: 0.5,
    width: note ? 244 : text ? 348 : 231,
    height: note ? 222 : text ? 108 : 278,
    angle: text ? 0 : (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 3.2),
    z,
    text: '',
    fontSize: note ? 26 : text ? 38 : 24,
    font: text ? 'serif' : 'script',
    color: 0,
    align: note ? 'left' : 'center',
    paper: note ? 'cream' : type === 'polaroid' ? 'ivory' : 'none',
    pin: 0.45 + 0.1 * Math.random(),
    imageWidth: 0,
    imageHeight: 0,
    alt: '',
    zoom: 1,
    panX: 0.5,
    panY: 0.5,
  }
  if (media) {
    assignMedia(item, media)
    if (type === 'photo') {
      const aspect = media.imageWidth / media.imageHeight
      item.width = Math.min(300, 310 * aspect)
      item.height = item.width / aspect
    }
  }
  return item
}

export function assignMedia(i: Item, m: Media) {
  i.mediaId = m.mediaId
  i.imageWidth = m.imageWidth
  i.imageHeight = m.imageHeight
  i.alt = m.alt
  i.zoom = 1
  i.panX = i.panY = 0.5
}

// Coordinates follow the board. A single common scale preserves proportions,
// with a minimum so the type and controls remain usable on a narrow screen.
export class Layout {
  width = 1
  height = 1
  base = 1
  measure(surface: HTMLElement) {
    this.width = surface.clientWidth
    this.height = surface.clientHeight
    const minimum = clamp(0.59 + (this.width - 390) * 0.00048, 0.59, 0.71)
    this.base = clamp(Math.min(this.width / 1220, this.height / 755), minimum, 1.45)
  }
  scale(i: Item) {
    return Math.min(this.base, (this.width * 0.89) / i.width, (this.height * 0.86) / i.height)
  }
  constrain(i: Item, x: number, y: number) {
    const s = this.scale(i)
    const mx = Math.min(i.width * s * 0.49, this.width * 0.45)
    const my = Math.min(i.height * s * 0.49, this.height * 0.45)
    return { x: clamp(x, mx, this.width - mx), y: clamp(y, my, this.height - my) }
  }
  center(i: Item) {
    return this.constrain(i, i.x * this.width, i.y * this.height)
  }
  place(i: Item, x: number, y: number) {
    const at = this.constrain(i, x, y)
    i.x = at.x / this.width
    i.y = at.y / this.height
    return at
  }
  // A small stagger only on creation. Existing pieces never move.
  start(i: Item, n: number) {
    const r = n === 0 ? 0 : Math.min(0.235, 0.065 * Math.sqrt(n))
    this.place(
      i,
      this.width * (0.5 + r * Math.cos(n * 2.4)),
      this.height * (0.49 + r * Math.sin(n * 2.4)),
    )
  }
  resize(i: Item, original: Item, dx: number, dy: number) {
    const { width: w, height: h } = original
    const maxW = Math.min(910, (this.width * 0.89) / this.base)
    const maxH = Math.min(785, (this.height * 0.86) / this.base)
    if (isPhoto(i)) {
      const factor = 1 + (dx * w + dy * h) / (w * w + h * h)
      const max = Math.min(maxW / w, maxH / h)
      const scale = clamp(
        factor,
        Math.min(max, Math.max(102 / Math.max(w, h), 46 / Math.min(w, h))),
        max,
      )
      i.width = w * scale
      i.height = h * scale
    } else {
      i.width = clamp(w + dx, 120, maxW)
      i.height = clamp(h + dy, i.type === 'note' ? 110 : 56, maxH)
    }
  }
}

export async function decode(file: File): Promise<Media> {
  if (!file.size || file.type === 'image/svg+xml') throw Error('Unsupported image')
  const src = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = src
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw Error('Unsupported image')
    return {
      blob: file.slice(0, file.size, file.type),
      preview: src,
      mediaId: uid(),
      imageWidth: image.naturalWidth,
      imageHeight: image.naturalHeight,
      alt:
        file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .slice(0, 150) || 'Photograph',
    }
  } catch (error) {
    URL.revokeObjectURL(src)
    throw error
  }
}
