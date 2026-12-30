import { icon } from './icons'
import { isPhoto, clamp, type Item, type Layout } from './model'
import type { Motion } from './physics'
import { adjustRuns } from './clipboard'
import { displayText, noteStyle, styleNote } from './notes'
import { PhotoSource } from './preview'
import './piece.css'

export const inks = ['#fff4d9', '#ffce93', '#d2e5dd', '#ffffff']
const typefaces = {
  script: 'Caveat, cursive',
  serif: '"EB Garamond",Georgia,serif',
  sans: '"DM Sans",sans-serif',
}

export class Piece {
  readonly el = document.createElement('article')
  readonly face = document.createElement('div')
  readonly copy = document.createElement('div')
  private image?: HTMLImageElement
  private source?: PhotoSource
  private pin = document.createElement('span')
  private frame = 0
  private editor?: HTMLTextAreaElement
  private captionScale = 1
  readonly layout: Layout
  item: Item
  constructor(i: Item, layout: Layout, onMissing: () => void) {
    if (i.type === 'note') {
      i.noteStyle = noteStyle(i.noteStyle)
      i.fontSize = Number.isFinite(i.fontSize) ? clamp(i.fontSize, 14, 48) : 26
      if (!['left', 'center', 'right'].includes(i.align)) i.align = 'left'
      if (!Array.isArray(i.runs)) delete i.runs
      else
        i.runs = i.runs.filter(
          (run) =>
            run &&
            Number.isInteger(run.start) &&
            Number.isInteger(run.end) &&
            run.start >= 0 &&
            run.end <= i.text.length &&
            run.end > run.start,
        )
    }
    this.item = i
    this.layout = layout
    const root = this.el
    root.className = 'piece'
    root.dataset.type = i.type
    root.dataset.id = i.id
    root.tabIndex = 0
    root.setAttribute('aria-roledescription', i.type)
    root.setAttribute('aria-keyshortcuts', 'Enter ArrowUp ArrowRight ArrowLeft ArrowDown Delete')
    this.face.className = 'face'
    root.append(this.face)
    if (isPhoto(i)) {
      const window = document.createElement('div')
      window.className = 'film'
      this.image = new Image()
      this.source = new PhotoSource(this.image)
      this.image.decoding = 'async'
      this.image.draggable = false
      this.image.onerror = () => {
        if (this.el.isConnected) {
          window.classList.add('missing')
          onMissing()
        }
      }
      this.image.onload = () => window.classList.remove('missing')
      window.append(this.image)
      this.face.append(window)
    }
    if (i.type !== 'photo') {
      this.copy.className = 'copy'
      this.face.append(this.copy)
    }
    if (i.type !== 'text') {
      this.pin.className = 'pin'
      this.pin.setAttribute('aria-hidden', 'true')
      root.append(this.pin)
    }
    for (const name of ['rotate', 'resize'] as const) {
      const button = document.createElement('button')
      button.className = name
      button.setAttribute('aria-label', name === 'rotate' ? 'Rotate object' : 'Resize object')
      button.title = name === 'rotate' ? 'Rotate · double-click to straighten' : 'Resize'
      button.innerHTML = icon(name)
      button.tabIndex = -1
      root.append(button)
    }
    this.render()
  }
  setImage(blob: Blob, preview?: string) {
    this.source?.setImage(blob, preview)
  }
  preview() {
    this.source?.open(this.item.alt, this.item.text)
  }
  destroy() {
    this.stop()
    this.el.remove()
    this.source?.destroy()
  }
  label() {
    const i = this.item
    const description = i.text || i.alt
    this.el.setAttribute(
      'aria-label',
      i.type + (description ? ' · ' + description.slice(0, 100) : ''),
    )
    if (this.image) this.image.alt = i.alt || 'Photograph'
  }
  render() {
    const i = this.item
    const style = this.el.style
    const scale = this.layout.scale(i)
    const w = i.width * scale,
      h = i.height * scale
    style.width = w + 'px'
    style.height = h + 'px'
    style.zIndex = String(i.z)
    this.pin.style.left = (i.pin ?? 0.5) * 100 + '%'
    style.setProperty('--pin', clamp(w * 0.065, 10, 19) + 'px')
    this.light()
    if (i.type === 'polaroid') {
      this.captionScale = Math.min(1, 22 / Math.max(12, Array.from(i.text).length))
      style.setProperty('--caption', clamp(w * 0.105 * this.captionScale, 9, h * 0.145) + 'px')
    }
    if (i.type === 'text') style.color = inks[i.color] ?? inks[0]
    if (this.image) this.crop()
    if (!this.editor) displayText(this.copy, i.text, i.runs)
    if (i.type === 'note') styleNote(i, this.face, this.copy)
    else this.copy.style.fontFamily = typefaces[i.font] ?? typefaces.script
    this.copy.style.fontSize = i.type === 'polaroid' ? 'var(--caption)' : i.fontSize * scale + 'px'
    this.copy.style.textAlign = i.align
    this.label()
    this.position()
  }
  // Measure the actual wrapped content at the current board scale, including
  // inline emphasis. Long notes can still scroll beyond the paper size limit.
  fitNote() {
    const i = this.item
    if (i.type !== 'note') return
    const scale = this.layout.scale(i)
    const box = this.editor ?? this.copy
    const extra = box.scrollHeight - box.clientHeight
    if (extra <= 1) return
    const max = Math.min(570, (this.layout.height * 0.74) / this.layout.base)
    if (i.height >= max) return
    i.height = Math.min(max, Math.ceil(i.height + (extra + 4) / (scale * 0.76)))
    this.render()
  }
  light() {
    const { x, y } = this.item
    this.el.style.setProperty('--shade-dir', (x - 0.5) * 9 + 1.5 + 'px')
    this.el.style.setProperty('--light', String(1.018 - 0.08 * y - 0.1 * Math.abs(x - 0.5)))
  }
  position(m?: Motion) {
    const { x, y } = m ?? this.layout.center(this.item)
    const t = this.item.angle + (m?.tilt ?? 0)
    const extra = m
      ? ` perspective(920px) rotateX(${m.pitch}deg) rotateY(${m.roll}deg) scale(${1 + 0.033 * m.lift})`
      : ''
    this.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${t}deg)${extra}`
  }
  // Fractional offsets represent how much of the available overflow is
  // above and to the left. This remains stable at any display scale.
  crop() {
    const i = this.item
    this.source?.detail(i.zoom > 1 || this.el.classList.contains('cropping'))
    const instant = i.type === 'polaroid'
    const ratio = i.imageWidth / i.imageHeight || 1
    const windowRatio = (i.width * (instant ? 0.89 : 1)) / (i.height * (instant ? 0.745 : 1))
    const w = Math.max(1, ratio / windowRatio) * i.zoom
    const h = Math.max(1, windowRatio / ratio) * i.zoom
    if (this.image) {
      const s = this.image.style
      s.width = 100 * w + '%'
      s.height = 100 * h + '%'
      s.left = (1 - w) * 100 * i.panX + '%'
      s.top = (1 - h) * 100 * i.panY + '%'
    }
    const scale = this.layout.scale(i)
    return {
      dx: (w - 1) * i.width * (instant ? 0.89 : 1) * scale,
      dy: (h - 1) * i.height * (instant ? 0.745 : 1) * scale,
    }
  }
  select(active: boolean) {
    this.el.classList.toggle('selected', active)
    this.el.querySelectorAll('button').forEach((b) => (b.tabIndex = active ? 0 : -1))
  }
  beginEdit(change: () => void, finish: (e: FocusEvent) => void) {
    const i = this.item
    const field = (this.editor = document.createElement('textarea'))
    field.rows = 1
    field.setAttribute(
      'aria-label',
      i.type === 'polaroid' ? 'Polaroid caption' : i.type === 'text' ? 'Board text' : 'Note text',
    )
    field.value = i.text
    field.spellcheck = true
    if (i.type === 'polaroid') {
      field.maxLength = 32
      field.wrap = 'off'
      field.placeholder = 'Caption'
    }
    this.el.classList.add('writing')
    this.copy.replaceChildren(field)
    field.oninput = () => {
      if (i.type === 'note' && i.runs) i.runs = adjustRuns(i.runs, i.text, field.value)
      i.text = i.type === 'polaroid' ? field.value.replace(/[\r\n]/g, ' ') : field.value
      if (field.value !== i.text) field.value = i.text
      if (i.type === 'note') this.fitNote()
      if (i.type === 'text' && field.scrollHeight > field.clientHeight + 1) {
        const diff = (field.scrollHeight - field.clientHeight) / this.layout.scale(i)
        const max = Math.min(780, (this.layout.height * 0.86) / this.layout.base)
        if (i.height < max) i.height = Math.min(max, i.height + diff + 4)
      }
      this.render()
      change()
    }
    field.onblur = finish
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
  }
  endEdit() {
    if (!this.editor) return
    this.editor.onblur = null
    this.editor.remove()
    this.editor = undefined
    this.el.classList.remove('writing')
    this.render()
  }
  stop() {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
    this.el.classList.remove('lifted', 'settling')
    this.position()
  }
  animate(m: Motion, done: () => void) {
    this.stop()
    this.el.classList.add('lifted')
    let time = performance.now()
    const tick = (now: number) => {
      const stable = m.step((now - time) / 1000)
      time = now
      if (stable) {
        this.stop()
        done()
      } else {
        this.position(m)
        this.frame = requestAnimationFrame(tick)
      }
    }
    this.frame = requestAnimationFrame(tick)
  }
}
