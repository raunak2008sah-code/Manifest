import { clamp, type Item, type Layout } from './model'
import type { TextRun } from './clipboard'

export const papers = [
  ['Neutral', '#f7edd3'],
  ['Soft yellow', '#ffeba1'],
  ['Pastel pink', '#f7cbd5'],
  ['Lavender', '#dfd4f6'],
  ['Light blue', '#cbe4f8'],
  ['Mint green', '#c9ebd8'],
  ['Peach', '#ffd7bd'],
  ['Light orange', '#ffc17c'],
  ['Dark grey', '#393c40'],
] as const

export const faces = {
  Caveat: 'Caveat, cursive',
  Inter: 'Inter, sans-serif',
  Roboto: 'Roboto, sans-serif',
  Poppins: 'Poppins, sans-serif',
  Montserrat: 'Montserrat, sans-serif',
  Lato: 'Lato, sans-serif',
  Georgia: 'Georgia, "EB Garamond", serif',
  Merriweather: 'Merriweather, Georgia, serif',
  'EB Garamond': '"EB Garamond", Georgia, serif',
  'DM Sans': '"DM Sans", sans-serif',
  Monospace: 'ui-monospace, Consolas, "Liberation Mono", monospace',
  'Dancing Script': '"Dancing Script", cursive',
  Kalam: '"Kalam", cursive',
  'Playfair Display': '"Playfair Display", serif',
  'Space Mono': '"Space Mono", monospace',
  Pacifico: '"Pacifico", cursive',
  'Permanent Marker': '"Permanent Marker", cursive',
  Quicksand: '"Quicksand", sans-serif',
  'Bebas Neue': '"Bebas Neue", sans-serif',
  'Amatic SC': '"Amatic SC", cursive',
  Courgette: '"Courgette", cursive',
}
export type Family = keyof typeof faces
export type TextStyle = {
  tracking?: number
  underline?: boolean
  strike?: boolean
  background?: string
  shadow?: boolean
  vertical?: 'start' | 'center' | 'end'
  wrap?: boolean
  auto?: boolean
  ink: string
  family: Family
  bold: boolean
  italic: boolean
  lineHeight: number
}
export type NoteStyle = TextStyle & { paper: string }
export const defaults: NoteStyle = {
  paper: papers[0][1],
  ink: '#342f26',
  family: 'Caveat',
  bold: false,
  italic: false,
  lineHeight: 1.17,
}
export const hex = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

function channels(color: string) {
  return [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16))
}
function luminance(color: string) {
  const [r, g, b] = channels(color).map((value) => {
    const c = value / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string) {
  const x = luminance(a) + 0.05,
    y = luminance(b) + 0.05
  return Math.max(x, y) / Math.min(x, y)
}

// Keep the user's hue, changing lightness only when the pair is hard to read.
export function readable(ink: string, paper: string) {
  if (contrast(ink, paper) >= 4.5) return ink
  const target = contrast('#000000', paper) > contrast('#ffffff', paper) ? 0 : 255
  const rgb = channels(ink)
  for (let n = 1; n <= 40; n++) {
    const next =
      '#' +
      rgb
        .map((v) =>
          Math.round(v + ((target - v) * n) / 40)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    if (contrast(next, paper) >= 4.75) return next
  }
  return target === 0 ? '#000000' : '#ffffff'
}
export function inkPalette(paper: string) {
  const light = contrast('#ffffff', paper) > contrast('#000000', paper)
  const inks = light
    ? [
        '#fff4da',
        '#ffffff',
        '#fee19a',
        '#f8bcc9',
        '#dcceff',
        '#bedbff',
        '#9fdbde',
        '#ace9c0',
        '#ffc89a',
      ]
    : [
        defaults.ink,
        '#121316',
        '#51555e',
        '#8c2748',
        '#5b3682',
        '#1c4879',
        '#086269',
        '#285530',
        '#8a411c',
      ]
  return inks.map((c) => readable(c, paper))
}

function typography(value: Partial<TextStyle> | undefined, fallback: TextStyle): TextStyle {
  return {
    ...(value?.tracking && Number.isFinite(value.tracking)
      ? { tracking: clamp(value.tracking, -2, 14) }
      : {}),
    ...(value?.underline === true ? { underline: true } : {}),
    ...(value?.strike === true ? { strike: true } : {}),
    ...(hex(value?.background) ? { background: value.background } : {}),
    ...(value?.shadow === true ? { shadow: true } : {}),
    ...(value?.vertical === 'start' || value?.vertical === 'end' || value?.vertical === 'center'
      ? { vertical: value.vertical }
      : {}),
    ...(value?.wrap === false ? { wrap: false } : {}),
    ...(value?.auto === false ? { auto: false } : {}),
    ink: hex(value?.ink) ? value.ink.toLowerCase() : fallback.ink,
    family: value?.family && Object.hasOwn(faces, value.family) ? value.family : fallback.family,
    bold: value?.bold === true,
    italic: value?.italic === true,
    lineHeight:
      typeof value?.lineHeight === 'number' && Number.isFinite(value.lineHeight)
        ? clamp(value.lineHeight, 1.1, 2)
        : fallback.lineHeight,
  }
}

export function noteStyle(value?: Partial<NoteStyle>): NoteStyle {
  const paper = hex(value?.paper) ? value.paper.toLowerCase() : defaults.paper
  const style = typography(value, defaults)
  return { ...style, paper, ink: readable(style.ink, paper) }
}

// Older standalone writing used only a font key and an index into four inks.
const oldInks = ['#fff4d9', '#ffce93', '#d2e5dd', '#ffffff']
const oldFonts = { script: 'Caveat', serif: 'EB Garamond', sans: 'DM Sans' } as const
export const textInks = [
  ...oldInks,
  // The original ivory and white take the place of the two near-identical note colors.
  ...inkPalette('#000000').slice(2),
  ...inkPalette('#ffffff'),
]
export function textStyle(
  i: Pick<Item, 'font' | 'color' | 'textStyle'>,
  value: Partial<TextStyle> | undefined = i.textStyle,
): TextStyle {
  // Without a fixed paper color the underlying surface may be fabric or a photo.
  return typography(value, {
    family: Object.hasOwn(oldFonts, i.font) ? oldFonts[i.font] : 'EB Garamond',
    ink: Number.isInteger(i.color) ? (oldInks[i.color] ?? oldInks[0]) : oldInks[0],
    bold: false,
    italic: false,
    lineHeight: 1.14,
  })
}

export function styleWriting(i: Item, face: HTMLElement, copy: HTMLElement) {
  const note = i.type === 'note'
  const style = note ? i.noteStyle! : i.textStyle!
  if (note) face.style.setProperty('--paper', i.noteStyle!.paper)
  else
    copy.style.textShadow =
      contrast(style.ink, '#254739') < 3 ? '0 0 1px #ffffe8, 0 0 2px #fff9, 0 1px 4px #fff5' : ''
  face.style.color = style.ink
  if (!note) face.style.backgroundColor = style.background ?? ''
  copy.style.letterSpacing = style.tracking ? style.tracking / 100 + 'em' : ''
  copy.style.textDecorationLine =
    [style.underline ? 'underline' : '', style.strike ? 'line-through' : ''].join(' ').trim() ||
    'none'
  copy.style.whiteSpace = style.wrap === false ? 'pre' : 'pre-wrap'
  copy.style.alignContent = style.vertical ? 'safe ' + style.vertical : ''
  copy.style.justifyContent = style.vertical ? 'safe ' + style.vertical : ''
  if (style.shadow) copy.style.textShadow = '0 .07em .09em #0008, 0 .12em .3em #08030050'
  else if (note) copy.style.textShadow = ''
  copy.style.fontFamily = faces[style.family]
  copy.style.fontWeight = style.bold ? '700' : note && style.family === 'Caveat' ? '500' : '400'
  copy.style.fontStyle = style.italic ? 'italic' : 'normal'
  copy.style.lineHeight = String(style.lineHeight)
}

// Only render plain text nodes and the supported inline marks. No clipboard
// element, attribute, URL or CSS is inserted into the board.
export function displayText(node: HTMLElement, text: string, runs?: TextRun[]) {
  if (!Array.isArray(runs) || !runs.length) {
    node.textContent = text
    return
  }
  const frag = document.createDocumentFragment()
  let from = 0
  for (const run of runs) {
    if (
      !run ||
      !Number.isInteger(run.start) ||
      !Number.isInteger(run.end) ||
      run.start < from ||
      run.end <= run.start ||
      run.end > text.length
    )
      continue
    frag.append(text.slice(from, run.start))
    const span = document.createElement('span')
    span.textContent = text.slice(run.start, run.end)
    if (run.bold) span.style.fontWeight = '700'
    if (run.italic) span.style.fontStyle = 'italic'
    if (run.underline) span.style.textDecoration = 'underline'
    frag.append(span)
    from = run.end
  }
  frag.append(text.slice(from))
  node.replaceChildren(frag)
}

export function sizePastedNote(i: Item, layout: Layout) {
  const lines = i.text.split('\n')
  i.fontSize = i.text.length > 480 ? 20 : i.text.length > 180 ? 23 : 26
  const maxWidth = Math.min(484, (layout.width * 0.84) / layout.base)
  const longest = lines.reduce((n, line) => Math.max(n, line.trimEnd().length), 0)
  const target = (longest * i.fontSize * 0.48) / 0.82
  i.width = Math.min(maxWidth, Math.max(220, Math.ceil(target)))
  i.height = Math.min(200, Math.max(145, Math.round(i.width * 0.56)))
}
