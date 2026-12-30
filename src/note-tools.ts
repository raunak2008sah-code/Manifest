import { icon } from './icons'
import { clamp } from './model'
import {
  contrast,
  faces,
  hex,
  inkPalette,
  noteStyle,
  papers,
  textInks,
  textStyle,
  type Family,
  type NoteStyle,
} from './notes'
import type { Piece } from './piece'
import type { Action } from './toolbar'
import './note-tools.css'

type ColorKey = 'ink' | 'paper'
export function dismissPalette(bar: HTMLElement, restore = false) {
  const popup = bar.querySelector('.palette')
  if (!popup || bar.hidden) return false
  const opener = bar.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
  opener?.setAttribute('aria-expanded', 'false')
  popup.remove()
  if (restore) opener?.focus({ preventScroll: true })
  return true
}
export function placePalette(bar: HTMLElement) {
  const popup = bar.querySelector<HTMLElement>('.palette')
  if (!popup) return
  const parent = bar.parentElement!
  const y = bar.offsetTop,
    x = bar.offsetLeft,
    h = popup.offsetHeight,
    w = popup.offsetWidth
  const width = parent.clientWidth,
    height = parent.clientHeight
  const note = parent.querySelector('.piece.selected')?.getBoundingClientRect()
  if (!note) return
  const bounds = parent.getBoundingClientRect()
  const above = y + bar.offsetHeight / 2 < note.top - bounds.top + note.height / 2
  // Prefer opening away from the note so both the paper and ink stay
  // visible as the user explores the swatches.
  const choices = [
    [x, above ? y - h - 9 : y + bar.offsetHeight + 9],
    [Math.min(x, note.left - bounds.left) - w - 12, y],
    [Math.max(x + bar.offsetWidth, note.right - bounds.left) + 12, y],
    [x, above ? note.bottom - bounds.top + 24 : note.top - bounds.top - h - 24],
  ]
  const [left, top] = choices.find(
    ([a, b]) => a >= 5 && a + w + 5 <= width && b >= 5 && b + h + 5 <= height,
  ) ?? [x, above ? y + bar.offsetHeight + 9 : y - h - 9]
  popup.style.left = clamp(left, 6, width - w - 6) - x + 'px'
  popup.style.top = clamp(top, 6, height - h - 6) - y + 'px'
}

export function writingTools(
  bar: HTMLElement,
  p: Piece,
  action: (a: Action) => void,
  format: () => void,
  before: () => () => void,
) {
  const i = p.item
  const text = i.type === 'text'
  const maxSize = text ? 86 : 48
  const style = () => (text ? i.textStyle! : i.noteStyle!)
  const writing = p.el.classList.contains('writing')
  const top = document.createElement('div')
  const row = document.createElement('div')
  top.className = 'font-row'
  row.className = 'style-row'
  bar.append(top, row)
  const button = (
    parent: HTMLElement,
    key: string,
    name: string,
    content: string,
    click: () => void,
  ) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.action = key
    b.title = name
    b.setAttribute('aria-label', name)
    b.innerHTML = content
    b.onclick = click
    parent.append(b)
    return b
  }
  const select = (parent: HTMLElement, name: string, cls: string, content = '') => {
    const label = document.createElement('label')
    label.className = cls
    label.title = name
    label.innerHTML = content
    const field = document.createElement('select')
    field.setAttribute('aria-label', name)
    label.append(field)
    parent.append(label)
    return field
  }
  const family = select(top, 'Font family', 'family')
  for (const name of Object.keys(faces) as Family[]) {
    const option = new Option(name, name)
    option.style.fontFamily = faces[name]
    family.add(option)
  }
  family.onchange = () => apply({ family: family.value as Family })
  const stepper = document.createElement('div')
  stepper.className = 'size-steps'
  top.append(stepper)
  const setSize = (value: number) => {
    const done = before()
    i.fontSize = clamp(Math.round(value || i.fontSize), 14, maxSize)
    apply({}, done)
  }
  const minus = button(stepper, 'smaller', 'Smaller type', '−', () => setSize(i.fontSize - 2))
  const size = document.createElement('input')
  size.type = 'number'
  size.min = '14'
  size.max = String(maxSize)
  size.inputMode = 'numeric'
  size.title = 'Font size'
  size.setAttribute('aria-label', 'Font size')
  size.onfocus = () => size.select()
  size.onchange = () => setSize(size.valueAsNumber)
  size.onkeydown = (e) => {
    if (e.key === 'Enter') size.blur()
  }
  stepper.append(size)
  const plus = button(stepper, 'larger', 'Larger type', '+', () => setSize(i.fontSize + 2))
  const primary = writing ? 'done' : 'edit'
  button(top, primary, writing ? 'Done' : 'Edit writing', icon(primary), () => action(primary))
  const paper = text
    ? null
    : button(row, 'paper', 'Paper color', '<span class="paper-dot"></span>', () =>
        open('paper', paper!),
      )
  const ink = button(row, 'ink', 'Text color', '<span class="ink-letter">A</span>', () =>
    open('ink', ink),
  )
  const bold = button(row, 'bold', 'Bold', '<strong>B</strong>', () =>
    apply({ bold: !style().bold }),
  )
  const italic = button(row, 'italic', 'Italic', '<em>I</em>', () =>
    apply({ italic: !style().italic }),
  )
  const align = button(row, 'align', 'Change alignment', '', () => {
    const done = before()
    i.align = i.align === 'left' ? 'center' : i.align === 'center' ? 'right' : 'left'
    apply({}, done)
  })
  const spacing = select(row, 'Line spacing', 'spacing', icon('spacing'))
  for (const [name, value] of [
    ['Compact', text ? '1.14' : '1.17'],
    ['Regular', '1.35'],
    ['Relaxed', '1.55'],
    ['Wide', '1.8'],
  ])
    spacing.add(new Option(name, value))
  spacing.onchange = () => apply({ lineHeight: Number(spacing.value) })
  if (writing) button(row, 'level', 'Straighten', icon('level'), () => action('level'))
  else button(row, 'more', 'Typography and size', icon('more'), () => action('more'))
  if (!writing) button(row, 'delete', 'Remove', icon('delete'), () => action('delete'))
  else button(row, 'cancel', 'Cancel writing', icon('cancel'), () => action('cancel'))

  function sync() {
    const s = style()
    family.value = s.family
    size.value = String(i.fontSize)
    minus.disabled = i.fontSize <= 14
    plus.disabled = i.fontSize >= maxSize
    spacing.value = String(s.lineHeight)
    bold.setAttribute('aria-pressed', String(s.bold))
    italic.setAttribute('aria-pressed', String(s.italic))
    align.innerHTML = icon(
      i.align === 'right' ? 'alignRight' : i.align === 'center' ? 'alignCenter' : 'align',
    )
    align.title = 'Align text · ' + i.align
    if (paper) {
      const color = i.noteStyle!.paper
      paper.style.setProperty('--sample', color)
      paper.title = 'Paper color · ' + color.toUpperCase()
    }
    ink.style.setProperty('--sample', s.ink)
    ink.title = 'Text color · ' + s.ink.toUpperCase()
  }
  function apply(change: Partial<NoteStyle>, done = before()) {
    if (text) i.textStyle = textStyle(i, { ...i.textStyle, ...change })
    else i.noteStyle = noteStyle({ ...i.noteStyle, ...change })
    sync()
    format()
    done()
  }
  for (const b of [paper, ink]) b?.setAttribute('aria-expanded', 'false')
  for (const container of [top, row])
    container.addEventListener('click', (e) => {
      if (!ink.contains(e.target as Node) && !paper?.contains(e.target as Node)) dismissPalette(bar)
    })
  sync()
  function open(key: ColorKey, opener: HTMLButtonElement) {
    const shown = opener.getAttribute('aria-expanded') === 'true'
    dismissPalette(bar)
    if (shown) return
    opener.setAttribute('aria-expanded', 'true')
    const popup = document.createElement('div')
    popup.className = 'palette'
    const label = key === 'paper' ? 'Paper' : 'Ink'
    popup.setAttribute('role', 'group')
    popup.setAttribute('aria-label', label + ' colors')
    const head = document.createElement('div')
    head.className = 'swatch-head'
    const title = document.createElement('span')
    title.textContent = label + ' color'
    const code = document.createElement('input')
    code.type = 'text'
    code.maxLength = 7
    code.spellcheck = false
    code.setAttribute('aria-label', label + ' hex code')
    code.onfocus = () => code.select()
    code.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        code.blur()
      }
    }
    code.onchange = () => {
      const color = code.value.trim().replace(/^#?/, '#')
      if (hex(color)) choose(color)
      else mark()
    }
    head.append(title, code)
    const group = document.createElement('div')
    group.className = 'swatches'
    popup.append(head, group)
    const colors =
      key === 'paper'
        ? papers
        : (text ? textInks : inkPalette(i.noteStyle!.paper)).map((c) => [c.toUpperCase(), c])
    const swatches = colors.map(([name, value]) => {
      const b = button(group, 'swatch', name, '', () => choose(value))
      b.style.setProperty('--sample', value)
      b.dataset.value = value
      return b
    })
    const custom = document.createElement('label')
    custom.className = 'custom-color'
    custom.title = 'Custom ' + label.toLowerCase() + ' color'
    const picker = document.createElement('input')
    picker.type = 'color'
    picker.setAttribute('aria-label', custom.title)
    picker.oninput = () => choose(picker.value, false)
    picker.onchange = () => choose(picker.value)
    custom.append(picker)
    if (text) head.append(custom)
    else group.append(custom)
    const hint = document.createElement('div')
    hint.className = 'contrast-hint'
    hint.setAttribute('role', 'status')
    popup.append(hint)
    bar.append(popup)
    function mark(updatePicker = true) {
      const current = key === 'paper' ? i.noteStyle!.paper : style().ink
      if (updatePicker) picker.value = current
      code.value = current.toUpperCase()
      let match = false
      swatches.forEach((b) => {
        const active = b.dataset.value === current && !match
        match ||= active
        b.setAttribute('aria-pressed', String(active))
        b.innerHTML = active ? icon('done') : ''
      })
      custom.classList.toggle('active', !match)
      placePalette(bar)
    }
    function choose(value: string, settled = true) {
      const requested = key === 'paper' ? style().ink : value.toLowerCase()
      const change: Partial<NoteStyle> = { [key]: value }
      if (key === 'paper' && contrast(requested, value) < 4.5) {
        const index = inkPalette(i.noteStyle!.paper).indexOf(requested)
        if (index >= 0) change.ink = inkPalette(value)[index]
      }
      apply(change)
      hint.textContent = requested !== style().ink ? 'Ink adjusted for readability.' : ''
      mark(settled)
    }
    mark()
    if (opener.matches(':focus-visible'))
      group.querySelector('button')?.focus({ preventScroll: true })
  }
}
