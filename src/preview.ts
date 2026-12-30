import { icon } from './icons'
import './preview.css'

let viewer: { owner: PhotoSource; dialog: HTMLDialogElement } | undefined

export function previewOpen() {
  return viewer?.dialog.open ?? false
}

// Use the already loaded photograph. No extra decode or persistent copy
// is necessary for an ordinary screenshot or a small image.
async function thumbnail(img: HTMLImageElement): Promise<Blob | null> {
  const w = img.naturalWidth,
    h = img.naturalHeight
  const scale = 1440 / Math.max(w, h)
  if (scale >= 0.8 || w * h < 2_000_000) return null
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.94))
  } finally {
    canvas.width = canvas.height = 0
  }
}

export class PhotoSource {
  private readonly img: HTMLImageElement
  private original?: Blob
  private small?: Blob
  private url?: string
  private full = false

  constructor(img: HTMLImageElement) {
    this.img = img
  }
  get blob() {
    return this.original
  }

  private display(blob: Blob, url = URL.createObjectURL(blob)) {
    const previous = this.url
    this.img.src = this.url = url
    if (previous && previous !== url) URL.revokeObjectURL(previous)
  }

  setImage(blob: Blob, preview?: string) {
    if (viewer?.owner === this) viewer.dialog.close()
    this.original = blob
    this.small = undefined
    this.display(blob, preview)
    if (blob.type === 'image/gif') return
    const current = this.url
    void this.img
      .decode()
      .then(async () => {
        if (this.url !== current) return
        const small = await thumbnail(this.img)
        // A replacement or deletion can finish while the canvas is encoding.
        if (!small || this.url !== current) return
        this.small = small
        if (!this.full) this.display(small)
      })
      .catch(() => {
        // The photo's own error handler covers decoding failures. If only
        // encoding failed, leaving the original in place is sufficient.
      })
  }

  detail(active: boolean) {
    if (this.full === active) return
    this.full = active
    if (this.original && this.small) this.display(active ? this.original : this.small)
  }

  destroy() {
    if (viewer?.owner === this) viewer.dialog.close()
    this.img.removeAttribute('src')
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = this.original = this.small = undefined
  }

  open(alt: string, description = '') {
    if (!this.original || previewOpen()) return
    const dialog = document.createElement('dialog')
    dialog.id = 'photo-preview'
    dialog.setAttribute('aria-label', 'Image preview')
    dialog.innerHTML = `
      <button type="button" aria-label="Close preview" autofocus>${icon('cancel')}</button>
      <figure>
        <div class="preview-stage">
          <img draggable="false">
        </div>
        <figcaption dir="auto"></figcaption>
      </figure>`
    const stage = dialog.querySelector<HTMLElement>('.preview-stage')!
    const photo = dialog.querySelector('img')!
    const caption = dialog.querySelector('figcaption')!
    const close = dialog.querySelector('button')!
    caption.textContent = description
    caption.hidden = !description
    photo.alt = alt || 'Photograph'

    // Only an oversized original has a second, native-size view. The
    // point under the cursor stays in view when switching to full size.
    function measure() {
      const big = photo.naturalWidth > stage.clientWidth || photo.naturalHeight > stage.clientHeight
      if (!big) photo.classList.remove('actual-size')
      photo.tabIndex = big ? 0 : -1
      if (big) {
        photo.setAttribute('role', 'button')
        photo.setAttribute(
          'aria-label',
          photo.classList.contains('actual-size') ? 'Fit image to screen' : 'View at actual size',
        )
      } else {
        photo.removeAttribute('role')
        photo.removeAttribute('aria-label')
      }
    }
    photo.onclick = (e) => {
      if (photo.tabIndex < 0) return
      const x = e.detail ? e.offsetX / photo.clientWidth : 0.5
      const y = e.detail ? e.offsetY / photo.clientHeight : 0.5
      if (photo.classList.toggle('actual-size')) {
        stage.scrollLeft = photo.clientWidth * x - stage.clientWidth / 2
        stage.scrollTop = photo.clientHeight * y - stage.clientHeight / 2
      }
      measure()
    }
    photo.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        photo.click()
      }
    }
    close.onclick = () => dialog.close()
    dialog.onclick = (e) => {
      if (e.target === stage || e.target === dialog) dialog.close()
    }
    const observer = new ResizeObserver(measure)
    // The modal owns an independent URL, so a board thumbnail can finish
    // rendering while this preview remains open.
    const url = URL.createObjectURL(this.original)
    dialog.onclose = () => {
      observer.disconnect()
      URL.revokeObjectURL(url)
      dialog.remove()
      if (viewer?.dialog === dialog) viewer = undefined
    }
    photo.onload = measure
    photo.onerror = () => {
      photo.alt = 'Image unavailable'
    }
    photo.src = url
    viewer = { owner: this, dialog }
    document.body.append(dialog)
    dialog.showModal()
    observer.observe(stage)
  }
}
