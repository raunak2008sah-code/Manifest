import type { Piece } from './piece'
import { clamp, isWriting, isPhoto, type Layout } from './model'
import { pageOf, surface, type Board } from './boards'

export type Box = { x: number; y: number; width: number; height: number }

export function asURL(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

// Styles in the offline build are already self-contained. In the development
// server inline local resources too. Never request remote assets for an export.
async function localCSS() {
  const css: string[] = []
  function collect(rules: CSSRuleList) {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule) {
        if (matchMedia(rule.conditionText).matches) collect(rule.cssRules)
      } else if (rule instanceof CSSStyleRule) {
        const selector = rule.selectorText
        if (
          /#(export-dialog|menu|add-zone|tools|switch|touch-paste|alert|selection|pages|guides)\b/.test(
            selector,
          )
        )
          continue
        css.push(rule.cssText.replaceAll(':root', '.export-scene'))
      } else if (rule instanceof CSSFontFaceRule) {
        css.push(rule.cssText.replace('font-display: swap', 'font-display: block'))
      } else if (rule instanceof CSSSupportsRule && CSS.supports(rule.conditionText)) {
        collect(rule.cssRules)
      }
    }
  }
  for (const sheet of document.styleSheets) {
    if (sheet.disabled || (sheet.href && new URL(sheet.href).origin !== location.origin)) continue
    collect(sheet.cssRules)
  }
  let text = css.join('\n')
  const urls = Array.from(text.matchAll(/url\(["']?([^"')]+)["']?\)/g), (m) => m[1])
  const files = new Set(urls.filter((u) => !u.startsWith('data:') && !u.startsWith('#')))
  await Promise.all(
    Array.from(files, async (u) => {
      const url = new URL(u, location.href)
      if (url.origin !== location.origin || !['http:', 'https:'].includes(url.protocol))
        throw Error('Only local resources can be exported.')
      const response = await fetch(url)
      if (!response.ok) throw Error('A board texture or font could not load.')
      const inline = await asURL(await response.blob())
      text = text.replaceAll(u, inline)
    }),
  )
  return text
}

// The SVG contains only the page and its objects. A CSS viewport inside
// foreignObject preserves wraps, image transforms, SVG stroke masks and shadows.
export class ExportScene {
  private readonly styles = localCSS()
  private readonly images = new WeakMap<Blob, Promise<string>>()
  readonly width = surface.clientWidth
  readonly height = surface.clientHeight
  readonly page: Box = { x: 0, y: 0, width: this.width, height: this.height }
  constructor(
    private board: Board,
    private layout: Layout,
    private pieces: Piece[],
    private selection: Piece[],
  ) {}

  selectedBounds(): Box {
    if (!this.selection.length) return this.page
    const rect = surface.getBoundingClientRect()
    const items = this.selection.map((p) => p.el.getBoundingClientRect())
    const pad = 18
    const x = clamp(
      Math.floor(Math.min(...items.map((b) => b.left)) - rect.left - pad),
      0,
      this.width - 1,
    )
    const y = clamp(
      Math.floor(Math.min(...items.map((b) => b.top)) - rect.top - pad),
      0,
      this.height - 1,
    )
    const right = Math.ceil(Math.max(...items.map((b) => b.right)) - rect.left + pad)
    const bottom = Math.ceil(Math.max(...items.map((b) => b.bottom)) - rect.top + pad)
    return {
      x,
      y,
      width: clamp(right - x, 1, this.width - x),
      height: clamp(bottom - y, 1, this.height - y),
    }
  }

  private async object(p: Piece) {
    const el = p.el.cloneNode(true) as HTMLElement
    el.hidden = false
    el.inert = false
    el.className = 'piece'
    el.removeAttribute('tabindex')
    el.style.removeProperty('display')
    el.style.removeProperty('visibility')
    el.querySelectorAll(
      'button,.edge-grip,.quick-row,.crop-guide,.crop-grid,.rotate,.resize',
    ).forEach((node) => node.remove())
    // Hidden pages may have last been visible at another zoom. Reproject
    // geometry without mutating the working board or touching its history.
    const i = p.item
    const scale = this.layout.scale(i)
    const { x, y } = this.layout.center(i)
    el.style.width = i.width * scale + 'px'
    el.style.height = i.height * scale + 'px'
    el.style.setProperty('--pin', clamp(i.width * scale * 0.065, 10, 19) + 'px')
    el.style.transform =
      'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) rotate(' + i.angle + 'deg)'
    const copy = el.querySelector<HTMLElement>('.copy')
    if (copy && isWriting(i)) copy.style.fontSize = i.fontSize * scale + 'px'
    if (copy?.querySelector('textarea')) copy.textContent = i.text
    if (isPhoto(i)) {
      const image = el.querySelector('img')
      const data = p.blob
      if (!image || !data)
        throw Error('One photo is unavailable. Let it load or replace it before exporting.')
      let src = this.images.get(data)
      if (!src) {
        src = asURL(data)
        this.images.set(data, src)
      }
      image.removeAttribute('loading')
      image.decoding = 'sync'
      image.src = await src
    }
    return el
  }

  async render(page: string, selectionOnly: boolean, background: boolean) {
    const stage = document.createElement('div')
    stage.className = 'export-scene lit'
    stage.dataset.surface = this.board.material
    stage.dataset.finish = this.board.finish
    stage.dataset.texture = this.board.texture
    stage.style.setProperty('--cover', this.board.cover)
    stage.style.width = this.width + 'px'
    stage.style.height = this.height + 'px'
    const style = document.createElement('style')
    style.textContent =
      (await this.styles) +
      `
      *,*::before,*::after{animation:none!important;transition:none!important;scrollbar-width:none!important}
      .export-scene #surface{position:relative!important;inset:0!important;border-radius:0!important;box-shadow:none!important;transform:none!important}
      .export-scene #pieces{opacity:1!important;visibility:visible!important}
      .export-scene .piece{outline:none!important}
      .export-scene .piece::after{display:none!important}
      ` +
      (background
        ? ''
        : `
      .export-scene,.export-scene #surface{background:transparent!important}
      .export-scene #surface::before,.export-scene #surface::after,.export-scene #paper-grid{display:none!important}`)
    const board = surface.cloneNode(false) as HTMLElement
    board.style.width = this.width + 'px'
    board.style.height = this.height + 'px'
    const layer = surface.querySelector<HTMLElement>('#pieces')!.cloneNode(false) as HTMLElement
    const objects = (selectionOnly ? this.selection : this.pieces).filter(
      (p) => pageOf(p.item) === page,
    )
    layer.append(...(await Promise.all(objects.map((p) => this.object(p)))))
    const grid = surface.querySelector('#paper-grid')
    if (background && grid) board.append(grid.cloneNode(true))
    board.append(layer)
    stage.append(style, board)
    return new XMLSerializer().serializeToString(stage)
  }

  svg(content: string, box: Box, width: number, height: number) {
    const viewBox = [box.x, box.y, box.width, box.height].join(' ')
    return new Blob(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          width +
          '" height="' +
          height +
          '" style="width:' +
          width +
          'px;height:' +
          height +
          'px;overflow:hidden;stroke:none" viewBox="' +
          viewBox +
          '" preserveAspectRatio="none">',
        '<foreignObject width="' + this.width + '" height="' + this.height + '">',
        content,
        '</foreignObject></svg>',
      ],
      { type: 'image/svg+xml;charset=utf-8' },
    )
  }
}

export async function raster(
  svg: Blob,
  width: number,
  height: number,
  jpeg: boolean,
  quality: number,
) {
  // A self-contained SVG data URL preserves the canvas origin in Chromium.
  const image = new Image()
  image.decoding = 'sync'
  image.src = await asURL(svg)
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('Image too large. Try a smaller scale.')
  if (jpeg) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
  }
  ctx.drawImage(image, 0, 0, width, height)
  try {
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(Error('Try a smaller export scale.'))),
        jpeg ? 'image/jpeg' : 'image/png',
        quality,
      ),
    )
  } finally {
    canvas.width = canvas.height = 0
  }
}
