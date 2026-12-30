import { type Board, cleanBoard, copyBoard, pageOf } from './boards'
import { type Piece } from './piece'
import { isPhoto, isStationery, create, type Item, clamp, decode } from './model'
import { sanitizeDrawing } from './drawing'
import { sanitizeStationery } from './stationery'
import { asURL } from './export-scene'
import { hex } from './notes'
export function download(data: Blob, name: string) {
  const el = document.createElement('a')
  el.href = URL.createObjectURL(data)
  el.download = name.replace(/[\\/:*?"<>|]/g, '_')
  document.body.append(el)
  el.click()
  el.remove()
  setTimeout(() => URL.revokeObjectURL(el.href), 30000)
}
export async function saveProject(book: Board, pieces: Piece[], name: string) {
  const entries = await Promise.all(
    pieces.map(async (p) => {
      if (isPhoto(p.item) && !p.blob) throw Error('Wait for all photos to load before saving.')
      return { item: p.item, image: p.blob ? await asURL(p.blob) : undefined }
    }),
  )
  const data = JSON.stringify({ format: 'fabric-board', version: 1, book, entries })
  download(new Blob([data], { type: 'application/json' }), name + '.fabric')
}
type Entry = { item: Item; blob?: Blob }
export async function importProject() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.fabric,.json'
  const file = await new Promise<File | undefined>((resolve) => {
    input.onchange = () => resolve(input.files?.[0])
    input.oncancel = () => resolve(undefined)
    input.click()
  })
  if (!file) return
  const fail = () => Error('This file is not a valid Fabric Board project.')
  const data = JSON.parse(await file.text())
  if (
    data?.format !== 'fabric-board' ||
    data.version !== 1 ||
    !Array.isArray(data.entries) ||
    !data.book?.pages?.length
  )
    throw fail()
  const src = cleanBoard(data.book)
  const { fresh: book, map } = copyBoard(src, src.name + ' · imported')
  const entries: Entry[] = []
  for (const entry of data.entries) {
    const i = entry.item as Item
    if (
      !i ||
      !['photo', 'polaroid', 'text', 'note', 'drawing', 'widget', 'letter', 'decor'].includes(
        i.type,
      ) ||
      !map.has(pageOf(i)) ||
      typeof i.text !== 'string' ||
      ![i.x, i.y, i.width, i.height, i.z, i.angle].every(Number.isFinite) ||
      i.width <= 0 ||
      i.height <= 0
    )
      throw fail()
    const item = create(i.type, i.z)
    for (const k of [
      'x',
      'y',
      'width',
      'height',
      'angle',
      'text',
      'noteStyle',
      'textStyle',
      'align',
      'runs',
      'color',
      'font',
      'stationery',
      'drawing',
      'borderColor',
      'frameShape',
      'tone',
      'lockRatio',
      'pinned',
      'group',
      'flip',
      'flipY',
      'keepLayer',
    ] as const) {
      if (i[k] !== undefined) Object.assign(item, { [k]: i[k] })
    }
    for (const [k, min, max] of [
      ['zoom', 1, 6],
      ['panX', 0, 1],
      ['panY', 0, 1],
      ['opacity', 0, 1],
      ['border', 0, 25],
      ['turns', 0, 3],
      ['brightness', 0, 200],
      ['saturation', 0, 200],
      ['contrast', 0, 200],
      ['pin', 0, 1],
      ['fontSize', 1, 520],
    ] as const) {
      const n = i[k]
      if (typeof n === 'number' && Number.isFinite(n)) item[k] = clamp(n, min, max)
    }
    if (!hex(item.borderColor)) delete item.borderColor
    if (typeof item.group !== 'string') delete item.group
    item.boardId = map.get(pageOf(i))
    if (isStationery(item)) sanitizeStationery(item)
    if (item.type === 'drawing') {
      item.drawing = sanitizeDrawing(i.drawing)
      if (!item.drawing) throw fail()
    }
    let blob: Blob | undefined
    if (isPhoto(item)) {
      if (
        typeof entry.image !== 'string' ||
        !/^data:(?:image\/(?:png|jpeg|gif|webp|avif|bmp)|application\/octet-stream);base64,/i.test(
          entry.image,
        )
      )
        throw fail()
      blob = await (await fetch(entry.image)).blob()
      const media = await decode(new File([blob], 'Board photo', { type: blob.type }))
      URL.revokeObjectURL(media.preview)
      item.imageWidth = media.imageWidth
      item.imageHeight = media.imageHeight
      item.mediaId = media.mediaId
      item.alt = typeof i.alt === 'string' ? i.alt : 'Photograph'
    }
    entries.push({ item, blob })
  }
  return { book, entries }
}
