import type { Boards } from './boards'
import { type Piece } from './piece'
import { ExportScene, raster, type Box } from './export-scene'
import { makePDF, pageSize } from './export-pdf'
import { node, field, button, check, pickList } from './panel'
import { download } from './project'
import { clamp } from './model'
import './export.css'

export function openExport(
  boards: Boards,
  pieces: Piece[],
  selected: Piece[],
  native: (name: string) => Promise<void>,
) {
  const b = boards.current,
    scene = new ExportScene(b, boards.layout, pieces, selected)
  const dialog = node(document.body, 'dialog')
  dialog.id = 'export-dialog'
  dialog.setAttribute('aria-label', 'Export board')
  const head = node(dialog, 'header')
  node(head, 'h2', '', 'Export board')
  const close = () => dialog.close()
  button(head, 'Close', close)
  const panels = node(dialog, 'div', 'export-panels')
  const stage = node(panels, 'section', 'export-stage')
  const img = node(stage, 'img')
  img.alt = 'Board export preview'
  img.draggable = false
  const info = node(stage, 'output')
  const form = node(panels, 'section', 'export-form')
  const name = field(form, 'File name', 'text', b.name, () => {})
  let scale = 2,
    shape: Box = { ...scene.page },
    url = '',
    timer = 0,
    request = 0,
    printing = false
  const book = 'Editable project',
    area = 'Custom region',
    objects = 'Selection',
    all = 'All pages'
  const format = pickList(form, 'Format', ['PNG', 'JPEG', 'PDF', 'SVG', book], 'PNG', () => {
    if (format.value === book) scope.value = all
    else if (scope.value === all && format.value !== 'PDF') scope.value = 'Current page'
    update()
  })
  const scope = pickList(
    form,
    'Export',
    ['Current page', objects, area, all],
    'Current page',
    () => {
      if (scope.value === all) format.value = 'PDF'
      update()
    },
  )
  scope.options[1].disabled = !selected.length
  const region = node(form, 'div', 'region')
  const set = (label: string, k: keyof Box, max: number) => {
    const start = k === 'x' || k === 'y' ? 0 : 1
    return field(
      region,
      label,
      'number',
      shape[k],
      (v) => {
        shape[k] = +v
        update()
      },
      [start, max],
    )
  }
  const x = set('X', 'x', scene.width - 1),
    y = set('Y', 'y', scene.height - 1),
    w = set('Width', 'width', scene.width),
    h = set('Height', 'height', scene.height)
  const page = pickList(
    form,
    'Page',
    b.pages.map((p, n) => n + 1 + ' · ' + p.name),
    '',
    update,
  )
  page.selectedIndex = b.pages.findIndex((p) => p.id === b.page)
  const size = pickList(form, 'Paper', ['Board', 'A4', 'Letter'], 'Board', update)
  const include = check(form, 'Background', true, update)
  const resolution = pickList(form, 'Scale', ['1×', '2×', '3×', '4×', 'Custom'], '2×', (v) => {
    if (v !== 'Custom') scale = parseInt(v)
    update()
  })
  const px = field(
    form,
    'Width in px',
    'number',
    scene.width * 2,
    (v) => {
      scale = +v / getBox().width
      resolution.value = 'Custom'
      update()
    },
    [1, 12288],
  )
  const quality = field(form, 'Quality', 'range', 94, update, [10, 100])
  const note = node(form, 'p', 'export-note')
  const actions = node(form, 'div', 'actions')
  const print = button(actions, 'Print', () => void output(true))
  const save = button(actions, 'Download', () => void output(false))
  save.className = 'gold'
  function getBox() {
    if (scope.value === objects) return scene.selectedBounds()
    if (scope.value === area) return shape
    return scene.page
  }
  function show(input: HTMLElement, on: boolean) {
    input.parentElement!.hidden = !on
  }
  function chosenPage() {
    return b.pages[page.selectedIndex]?.id ?? b.page
  }
  function params() {
    const box = getBox(),
      s = resolution.value === 'Custom' ? scale : scale * ((b.width || scene.width) / scene.width)
    return {
      box,
      width: Math.max(1, Math.round(box.width * s)),
      height: Math.max(1, Math.round(box.height * s)),
    }
  }
  async function image(id: string, preview = false, asPrint = false) {
    const { box, width, height } = params()
    const f = asPrint ? 'JPEG' : format.value
    const ratio = preview ? Math.min(1, 1400 / Math.max(width, height)) : 1
    const w = Math.max(1, Math.round(width * ratio)),
      h = Math.max(1, Math.round(height * ratio))
    const html = await scene.render(id, scope.value === objects, include.checked || f === book)
    const svg = scene.svg(html, box, w, h)
    if (f === 'SVG' && !preview) return svg
    return raster(svg, w, h, f === 'JPEG' || f === 'PDF', +quality.value / 100)
  }
  function fail(e: unknown) {
    note.textContent = e instanceof Error ? e.message : 'Try a smaller scale or a different format.'
  }
  function update() {
    const f = format.value,
      multi = scope.value === all,
      project = f === book
    shape.x = clamp(shape.x, 0, scene.width - 1)
    shape.y = clamp(shape.y, 0, scene.height - 1)
    shape.width = clamp(shape.width, 1, scene.width - shape.x)
    shape.height = clamp(shape.height, 1, scene.height - shape.y)
    x.value = String(shape.x)
    y.value = String(shape.y)
    w.value = String(shape.width)
    h.value = String(shape.height)
    region.hidden = scope.value !== area
    scope.disabled = project
    show(size, f === 'PDF')
    show(resolution, !project)
    show(px, !project)
    show(quality, f === 'JPEG' || f === 'PDF')
    show(page, multi)
    show(include, !project)
    print.hidden = project
    const { width, height } = params()
    px.value = String(width)
    const count = multi ? b.pages.length : 1
    info.textContent = project
      ? count + ' pages · Editable project'
      : f + ' · ' + width + ' × ' + height + ' px' + (multi ? ' · ' + count + ' pages' : '')
    note.textContent = project
      ? 'Includes every page, photo, object and editable letter. Import from My boards.'
      : multi
        ? 'Preview one page at a time. All pages download in order.'
        : !include.checked && (f === 'JPEG' || f === 'PDF')
          ? 'Transparent areas print on white.'
          : scope.value === area
            ? 'Region measurements are in preview pixels.'
            : ''
    const big =
      !project && f !== 'SVG' && (width * height > 36000000 || width > 12288 || height > 12288)
    if (big) note.textContent = 'Choose a smaller size, up to 36 megapixels.'
    save.disabled = print.disabled = big
    const token = ++request
    clearTimeout(timer)
    timer = window.setTimeout(async () => {
      try {
        const data = await image(chosenPage(), true)
        if (token !== request || !dialog.open) return
        if (url) URL.revokeObjectURL(url)
        img.src = url = URL.createObjectURL(data)
      } catch (e) {
        if (token === request) fail(e)
      }
    }, 100)
  }
  async function output(toPrint: boolean) {
    if (printing) return
    printing = true
    print.disabled = save.disabled = true
    const filename = name.value.trim() || 'Board'
    const f = format.value
    try {
      form.inert = true
      if (f === book) {
        await native(filename)
        return
      }
      const { width, height } = params()
      const targets = scope.value === all ? b.pages.map((pg) => pg.id) : [chosenPage()]
      const images: Blob[] = []
      for (const id of targets) {
        if (!dialog.open) return
        info.textContent = 'Rendering ' + (images.length + 1) + ' / ' + targets.length
        images.push(await image(id, false, toPrint))
      }
      if (!dialog.open) return
      if (toPrint) {
        await printPages(images)
      } else if (f === 'PDF')
        download(
          makePDF(images, width, height, pageSize(width, height, size.value.toLowerCase())),
          filename + '.pdf',
        )
      else download(images[0], filename + '.' + f.toLowerCase())
      update()
    } catch (e) {
      fail(e)
    } finally {
      printing = false
      form.inert = false
      print.disabled = save.disabled = false
    }
  }
  dialog.onclose = () => {
    clearTimeout(timer)
    request++
    if (url) URL.revokeObjectURL(url)
    dialog.remove()
  }
  dialog.showModal()
  update()
}
async function printPages(blobs: Blob[]) {
  const frame = node(document.body, 'iframe', 'print-view')
  const doc = frame.contentDocument!
  node(
    doc.head,
    'style',
    '',
    '@page{margin:6mm}body{margin:0} img{width:100%;height:98vh;object-fit:contain;display:block;break-after:page}img:last-child{break-after:auto}',
  )
  const urls = blobs.map((b) => URL.createObjectURL(b))
  const release = () => {
    frame.remove()
    urls.forEach((url) => URL.revokeObjectURL(url))
  }
  try {
    await Promise.all(
      urls.map((src) => {
        const img = node(doc.body, 'img')
        img.src = src
        return img.decode()
      }),
    )
    frame.contentWindow!.addEventListener('afterprint', release, { once: true })
    frame.contentWindow!.print()
    setTimeout(release, 120000)
  } catch (e) {
    release()
    throw e
  }
}
