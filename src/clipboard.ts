export type TextRun = {
  start: number
  end: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
}
export type Clip = { images: File[]; text: string; runs?: TextRun[] }

const imageType = /^image\/(?:png|jpe?g|webp|avif|gif|bmp)$/i
const imageName = /\.(?:png|jpe?g|webp|avif|gif|bmp)$/i
const localPath = /^(?:file:\/\/|[a-z]:[\\/]|\\\\)/i
const clean = (text: string) => text.replace(/\r\n?/g, '\n').replace(/\0/g, '')

function asImage(blob: Blob) {
  const extension = blob.type.split('/')[1].replace('jpeg', 'jpg')
  return new File([blob], 'Pasted image.' + extension, { type: blob.type })
}

// Only expand bounded, inline raster bytes. Clipboard URLs never trigger a request.
function inlineImage(src: string) {
  const header = /^data:(image\/[a-z]+);base64,/i.exec(src)
  if (!header || !imageType.test(header[1]) || src.length > 16_000_000) return
  try {
    const binary = atob(src.slice(header[0].length))
    if (!binary.length) return
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
    return asImage(new Blob([bytes], { type: header[1] }))
  } catch {
    return undefined
  }
}

type Style = Omit<TextRun, 'start' | 'end'>
const block = /^(?:ADDRESS|ARTICLE|BLOCKQUOTE|DIV|H[1-6]|LI|P|PRE|SECTION|TR)$/

function fromHtml(html: string, images: File[]) {
  // Template contents remain inert. Elements and their attributes are never rendered.
  const template = document.createElement('template')
  template.innerHTML = html
  const runs: TextRun[] = []
  let text = '',
    alt = '',
    newline = false,
    count = 0
  function visit(parent: Node, inherited: Style, depth: number) {
    if (depth > 80) return
    for (const node of parent.childNodes) {
      if (++count > 25000) return
      if (node.nodeType === Node.TEXT_NODE) {
        const value = clean(node.textContent ?? '')
        if (!value || (newline && !value.trim())) continue
        if (newline && text && !text.endsWith('\n')) text += '\n'
        newline = false
        const start = text.length
        text += value
        if (inherited.bold || inherited.italic || inherited.underline)
          runs.push({ start, end: text.length, ...inherited })
        continue
      }
      if (!(node instanceof HTMLElement) || node.hidden) continue
      const tag = node.tagName,
        css = node.style
      if (
        /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|TITLE|OBJECT|IFRAME)$/.test(tag) ||
        css.display === 'none'
      )
        continue
      if (tag === 'IMG') {
        if (!images.length) {
          const file = inlineImage(node.getAttribute('src') ?? '')
          if (file) images.push(file)
        }
        alt ||= node.getAttribute('alt') ?? ''
        continue
      }
      if (tag === 'BR') {
        text += '\n'
        newline = false
        continue
      }
      const isBlock = block.test(tag)
      newline ||= isBlock
      visit(
        node,
        {
          bold: css.fontWeight
            ? css.fontWeight === 'bold' || Number(css.fontWeight) >= 600
            : inherited.bold || /^(B|STRONG|H[1-6])$/.test(tag),
          italic: css.fontStyle
            ? css.fontStyle !== 'normal'
            : inherited.italic || tag === 'EM' || tag === 'I',
          underline:
            inherited.underline || tag === 'U' || css.textDecorationLine.includes('underline'),
        },
        depth + 1,
      )
      newline ||= isBlock
    }
  }
  visit(template.content, {}, 0)
  return { text, runs, alt }
}

// Plain text is authoritative for spaces, indentation and line breaks. Map HTML
// emphasis onto it only when the two representations contain the same words.
function mapRuns(rich: string, plain: string, runs: TextRun[]) {
  if (!runs.length) return
  if (rich === plain) return runs
  let i = 0,
    j = 0
  const mapped: TextRun[] = []
  function advance(end: number) {
    while (i < end) {
      if (/\s/.test(rich[i])) {
        i++
        continue
      }
      while (j < plain.length && /\s/.test(plain[j])) j++
      if (rich[i++] !== plain[j++]) return false
    }
    return true
  }
  for (const run of runs) {
    if (!advance(run.start)) return
    while (j < plain.length && /\s/.test(plain[j])) j++
    const start = j
    if (!advance(run.end)) return
    if (j > start) mapped.push({ ...run, start, end: j })
  }
  if (mapped.length && advance(rich.length) && !plain.slice(j).trim()) return mapped
}

function parse(files: File[], plain: string, html: string): Clip {
  const images = files.filter(
    (file) =>
      file.size &&
      (imageType.test(file.type) ||
        ((!file.type || file.type === 'application/octet-stream') && imageName.test(file.name))),
  )
  const rich = html && html.length <= 16_000_000 ? fromHtml(html, images) : undefined
  let text = clean(plain)
  if (/^data:image\//i.test(text)) {
    const file = !images.length && inlineImage(text)
    if (file) images.push(file)
    text = ''
  }
  if (files.length && (localPath.test(text) || files.some((file) => file.name === text))) text = ''
  if (!text.trim()) text = rich?.text ?? ''
  if (!text.trim() && images.length) text = rich?.alt ?? ''
  if (!text.trim() || /^file:\/\//i.test(text)) text = ''
  const runs = rich && mapRuns(rich.text, text, rich.runs)
  return runs ? { images, text, runs } : { images, text }
}

export function readPaste(data: DataTransfer): Clip {
  // files and items are alternative views of the same clipboard payload.
  const files = Array.from(data.files ?? [])
  if (!files.length) {
    for (const item of Array.from(data.items ?? [])) {
      const file = item.kind === 'file' && item.getAsFile()
      if (file) files.push(file)
    }
  }
  return parse(
    files,
    data.getData('text/plain') || data.getData('text/uri-list'),
    data.getData('text/html'),
  )
}

export async function readMobilePaste(): Promise<Clip> {
  const clipboard = navigator.clipboard
  const items = await clipboard?.read?.().catch((error) => {
    if (error?.name !== 'NotSupportedError') throw error
    return undefined
  })
  if (!items) {
    if (!clipboard?.readText) throw Error('Clipboard access is unavailable.')
    return parse([], await clipboard.readText(), '')
  }
  const files: File[] = []
  let text = '',
    html = ''
  for (const item of items) {
    let foundImage = false
    for (const type of item.types) {
      if (!imageType.test(type) && type !== 'text/plain' && type !== 'text/html') continue
      if (foundImage && imageType.test(type)) continue
      // Some native apps advertise flavors the browser cannot materialize.
      const blob = await item.getType(type).catch((error) => {
        if (error?.name === 'NotAllowedError') throw error
        return undefined
      })
      if (!blob?.size) continue
      if (type === 'text/plain') text ||= await blob.text()
      else if (type === 'text/html') html ||= await blob.text()
      else {
        files.push(asImage(blob))
        foundImage = true
      }
    }
  }
  return parse(files, text, html)
}

// Textarea offsets and stored runs both use UTF-16. Keep the untouched ends
// of a single edit and inherit emphasis when typing inside one range.
export function adjustRuns(runs: TextRun[] | undefined, previous: string, next: string) {
  if (!runs?.length || previous === next) return runs
  const delta = next.length - previous.length
  let start = 0,
    end = previous.length
  while (start < previous.length && previous[start] === next[start]) start++
  while (end > start && end + delta > start && previous[end - 1] === next[end + delta - 1]) end--
  const adjusted: TextRun[] = []
  for (const run of runs) {
    if (run.end <= start) adjusted.push(run)
    else if (run.start >= end)
      adjusted.push({ ...run, start: run.start + delta, end: run.end + delta })
    else if (run.start <= start && run.end >= end) {
      if (run.end + delta > run.start) adjusted.push({ ...run, end: run.end + delta })
    } else if (run.start < start) adjusted.push({ ...run, end: start })
    else if (run.end > end) adjusted.push({ ...run, start: end + delta, end: run.end + delta })
  }
  return adjusted.length ? adjusted : undefined
}
