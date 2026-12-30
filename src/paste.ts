import { readMobilePaste, readPaste, type Clip } from './clipboard'
import { previewOpen } from './preview'
import { clamp } from './model'
import { icon } from './icons'

function isField(target: EventTarget | null) {
  return (
    target instanceof Element &&
    (target.closest('input, textarea, select, [role="textbox"]') ||
      (target as HTMLElement).isContentEditable)
  )
}

export function wirePaste(
  surface: HTMLElement,
  receive: (data: Clip) => Promise<void>,
  report: (message: string) => void,
) {
  const unsupported = 'Paste an image or some text to add it to the board.'
  function submit(clip: Clip) {
    if (!clip.images.length && !clip.text) return report(unsupported)
    void receive(clip).catch(() => report('Could not paste this item. Try copying it again.'))
  }
  // Read the protected DataTransfer synchronously within the paste event.
  // The browser handles shortcut keys, native edit menus and text fields.
  document.addEventListener('paste', (event) => {
    if (
      event.defaultPrevented ||
      previewOpen() ||
      document.querySelector('dialog[open], #drawing') ||
      event.composedPath().some(isField) ||
      isField(document.activeElement)
    )
      return
    hide()
    event.preventDefault()
    if (!event.clipboardData) return report(unsupported)
    try {
      submit(readPaste(event.clipboardData))
    } catch {
      report(unsupported)
    }
  })

  // A long press only presents an action. Reading occurs on a separate,
  // deliberate tap, retaining the user gesture required by mobile browsers.
  const paste = document.createElement('button')
  paste.id = 'touch-paste'
  paste.hidden = true
  paste.innerHTML = icon('paste') + 'Paste'
  surface.append(paste)
  let timer = 0
  let start: PointerEvent | undefined
  function clear() {
    clearTimeout(timer)
    start = undefined
  }
  function hide() {
    clear()
    paste.hidden = true
  }
  function blank(target: EventTarget | null) {
    return target === surface || target === surface.querySelector('#pieces')
  }
  document.addEventListener('pointerdown', (e) => {
    if (paste.contains(e.target as Node)) return
    hide()
    if (!e.isPrimary || e.pointerType !== 'touch' || !blank(e.target) || previewOpen()) return
    start = e
    timer = window.setTimeout(() => {
      const bounds = surface.getBoundingClientRect()
      paste.hidden = false
      paste.style.left =
        clamp(
          e.clientX - bounds.left - paste.offsetWidth / 2,
          6,
          bounds.width - paste.offsetWidth - 6,
        ) + 'px'
      paste.style.top =
        clamp(
          e.clientY - bounds.top - paste.offsetHeight - 14,
          6,
          bounds.height - paste.offsetHeight - 6,
        ) + 'px'
      clear()
    }, 480)
  })
  document.addEventListener('pointermove', (e) => {
    if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 9) clear()
  })
  surface.addEventListener('contextmenu', (e) => {
    if (blank(e.target) && (start || !paste.hidden)) e.preventDefault()
  })
  document.addEventListener('pointerup', clear)
  document.addEventListener('pointercancel', clear)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide()
  })
  window.addEventListener('resize', hide)
  paste.onclick = async () => {
    hide()
    try {
      submit(await readMobilePaste())
    } catch {
      report('Clipboard access is unavailable. Allow paste in your browser or use the + menu.')
    }
  }
}
