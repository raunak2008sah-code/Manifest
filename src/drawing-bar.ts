import { clamp } from './model'
import {
  boardInks,
  paperInks,
  defaultTool,
  lightSurface,
  preset,
  instruments,
  isTool,
  isColor,
  isDrawingTool,
  isEraser,
  isShape,
  validStyle,
  type Instrument,
  type StrokeStyle,
} from './drawing-tools'
import { strokeNode, svg, type Stroke } from './drawing-art'

type SavedStroke = { name: string; tool: Instrument; style: StrokeStyle }
type Palette = { name: string; colors: string[] }
type Library = { recent: string[]; presets: SavedStroke[]; palettes: Palette[] }
const key = 'fabric-board.drawing.v1'
function loadLibrary() {
  const data: Library = { recent: [], presets: [], palettes: [] }
  try {
    const stored: Library = JSON.parse(localStorage.getItem(key) || '{}')
    if (Array.isArray(stored.recent)) data.recent = stored.recent.filter(isColor).slice(0, 10)
    if (Array.isArray(stored.presets)) {
      for (const p of stored.presets) {
        if (typeof p?.name === 'string' && isTool(p.tool) && p.style) {
          data.presets.push({
            name: p.name,
            tool: p.tool,
            style: validStyle(p.style, preset(p.tool, 'fabric')),
          })
        }
      }
    }
    if (Array.isArray(stored.palettes)) {
      for (const palette of stored.palettes) {
        if (typeof palette?.name === 'string' && Array.isArray(palette.colors))
          data.palettes.push({
            name: palette.name,
            colors: palette.colors.filter(isColor).slice(0, 20),
          })
      }
    }
  } catch {
    /* Private browsing may limit storage to this session. */
  }
  return data
}

type Actions = {
  undo: () => void
  redo: () => void
  finish: (save: boolean) => void
  update: (change: Partial<StrokeStyle>) => void
  clear: () => void
  remove: () => void
  copy: () => void
}

const icons = {
  top: 'M5 16 12 9l7 7M5 4h14',
  shape: 'M4 4h11v11H4z M16 10a5.5 5.5 0 1 1-6 6',
  eraser: 'm3 13 9-10a2 2 0 0 1 3 0l6 5a2 2 0 0 1 0 3l-9 10H9l-6-5q-1.6-1.5 0-3 M7 9l9 8 M12 21h10',
  lasso:
    'M6 16C-4 10 7 2 15 4s10 10 1 13q-3 1-6 .5 M10 17a2.6 2.6 0 1 0-5.2 0 2.6 2.6 0 1 0 5.2 0 M9 19q2 4-4 3',
  style:
    'M3 6h7m5 0h6M3 12h1m5 0h12 M3 18h9m5 0h4 M10 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M4 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M12 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  undo: 'M8 3 3 8l5 5M3 8h12a6 6 0 0 1 0 12h-5',
  redo: 'M16 3l5 5-5 5M21 8H9a6 6 0 0 0 0 12h5',
  cancel: 'M5 5l14 14M5 19 19 5',
  pipette: 'M14 5l5 5M14 7 4 17v3h3L17 10M16 6l3-3a1.5 1.5 0 0 1 2 2l-3 3',
}
function icon(name: keyof typeof icons) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[name] + '"/></svg>'
}

export function drawingBar(
  root: HTMLElement,
  material: string,
  initial: string | undefined,
  actions: Actions,
) {
  const library = loadLibrary()
  const defaults = lightSurface(material) ? paperInks : boardInks
  const colors = defaults.slice()
  const styles = new Map<Instrument, StrokeStyle>()
  let tool: Instrument = initial && isTool(initial) ? initial : defaultTool(material)
  let style = preset(tool, material)
  let selected = 0
  let lastShape: Instrument = 'line'
  const dock = document.createElement('section')
  dock.className = 'draw-dock'
  dock.setAttribute('aria-label', 'Drawing controls')
  dock.innerHTML = `
  <div class="draw-bar draw-metal">
    <div class="draw-set">
      <select aria-label="Drawing tool" title="Drawing tool" class="draw-instrument"></select>
      <button data-draw="shape" title="Shape tools">${icon('shape')}</button>
      <button data-draw="eraser" title="Eraser">${icon('eraser')}</button>
      <button data-draw="lasso" title="Freehand selection">${icon('lasso')}</button>
      <button data-draw="color" title="Drawing color"><span></span></button>
    </div>
    <div class="draw-set">
      <label class="draw-thickness" title="Thickness">
        <input type="range" min=".5" max="48" step=".5" aria-label="Thickness"><output></output>
      </label>
      <button data-draw="style" title="Stroke settings">${icon('style')}</button>
      <button data-draw="undo" title="Undo">${icon('undo')}</button>
      <button data-draw="redo" title="Redo">${icon('redo')}</button>
      <button data-draw="top" title="Move tools to top">${icon('top')}</button>
      <button data-draw="cancel" title="Cancel drawing">${icon('cancel')}</button>
      <button data-draw="done" title="Finish drawing">Done</button>
    </div>
  </div>
  <div class="draw-selection draw-metal" hidden>
    <span></span><button data-draw="copy">Duplicate</button>
    <button data-draw="clear">Deselect</button><button data-draw="remove">Delete</button>
  </div>
  <div class="draw-panel draw-metal draw-shapes" hidden></div>
  <div class="draw-panel draw-metal draw-inks" hidden>
    <div class="draw-line">
      <label class="draw-picker" title="Choose color"><input type="color" aria-label="Custom drawing color"></label>
      <input type="text" maxlength="7" placeholder="#FFFFFF" class="draw-code" aria-label="Drawing hex color" spellcheck="false">
      <button data-draw="pipette" title="Eyedropper">${icon('pipette')}</button>
      <button data-draw="include">Add color</button>
    </div>
    <div class="draw-line">
      <select aria-label="Palette" class="draw-palette"></select>
      <button data-draw="delete-palette">Delete</button>
    </div>
    <div class="draw-swatches" aria-label="Palette colors"></div>
    <div class="draw-line">
      <input type="text" maxlength="25" placeholder="Palette name" class="draw-palette-name" aria-label="Palette name">
      <button data-draw="save-palette">Save palette</button>
    </div>
    <div class="draw-recent">
      <span>Recent</span><div class="draw-swatches" aria-label="Recent colors"></div>
    </div>
  </div>
  <div class="draw-panel draw-metal draw-options" hidden>
    <div class="draw-line">
      <select aria-label="Stroke preset"></select>
      <button data-draw="delete-preset">Delete</button>
    </div>
    <svg class="draw-sample" aria-hidden="true" viewBox="0 0 264 45"></svg>
    <div class="draw-sliders"></div>
    <div class="draw-menus"></div>
    <label class="draw-pressure"><input type="checkbox"> Pressure sensitivity</label>
    <div class="draw-line">
      <input type="text" maxlength="25" aria-label="Preset name" placeholder="Preset name">
      <button data-draw="save-preset">Save preset</button>
    </div>
  </div>
  <div class="draw-message draw-metal" role="status" hidden></div>`
  root.append(dock)
  const find = <T extends HTMLElement = HTMLElement>(query: string) => dock.querySelector<T>(query)!
  const button = (id: string) => find<HTMLButtonElement>('[data-draw="' + id + '"]')
  const instrument = find<HTMLSelectElement>('.draw-instrument')
  const selection = find('.draw-selection')
  const palette = find('.draw-inks')
  const options = find('.draw-options')
  const shapes = find('.draw-shapes')
  const panels = [
    [palette, button('color')],
    [options, button('style')],
    [shapes, button('shape')],
  ] as const
  const thickness = find<HTMLInputElement>('.draw-thickness input')
  const picker = find<HTMLInputElement>('.draw-picker input')
  const hex = find<HTMLInputElement>('.draw-code')
  const message = find('.draw-message')
  const pressure = find<HTMLInputElement>('.draw-pressure input')
  const preview = dock.querySelector<SVGSVGElement>('.draw-sample')!
  const chosenPalette = find<HTMLSelectElement>('.draw-palette')
  const paletteName = find<HTMLInputElement>('.draw-palette-name')
  const chosenPreset = find<HTMLSelectElement>('.draw-options select')
  const presetName = find<HTMLInputElement>('.draw-options input[type=text]')
  const sliders = [
    ['Opacity', 'opacity', 1, 100],
    ['Smoothing', 'smoothing', 0, 100],
    ['Texture', 'texture', 0, 100],
    ['Nib angle', 'rotation', 0, 180],
  ] as const
  const menus = [
    ['Stroke', 'pattern', ['solid', 'dashed', 'dotted']],
    ['Ends', 'cap', ['round', 'square', 'butt']],
    ['Joins', 'join', ['round', 'bevel', 'miter']],
  ] as const
  let timer = 0
  function hint(text: string) {
    clearTimeout(timer)
    message.hidden = false
    message.textContent = text
    timer = window.setTimeout(() => (message.hidden = true), 3900)
  }
  function store() {
    try {
      localStorage.setItem(key, JSON.stringify(library))
    } catch {
      hint('Storage is unavailable. Changes will last for this drawing.')
    }
  }
  function close() {
    const any = panels.some(([p]) => !p.hidden)
    for (const [panel, opener] of panels) {
      panel.hidden = true
      opener.setAttribute('aria-expanded', 'false')
    }
    if (any) instrument.focus({ preventScroll: true })
    selection.hidden = !selected
    return any
  }
  for (const b of dock.querySelectorAll<HTMLButtonElement>('button[title]'))
    b.setAttribute('aria-label', b.title)
  for (const [panel, opener] of panels)
    opener.onclick = () => {
      const open = panel.hidden
      close()
      if (open) {
        panel.hidden = false
        selection.hidden = true
        opener.setAttribute('aria-expanded', 'true')
        update()
        panel.querySelector<HTMLElement>('button,select,input')?.focus({ preventScroll: true })
      }
    }
  close()

  function update() {
    instrument.value = tool
    thickness.max = isEraser(tool) ? '96' : '48'
    thickness.value = String(style.size)
    find('.draw-thickness output').textContent = String(Math.round(style.size * 10) / 10)
    button('eraser').setAttribute('aria-pressed', String(isEraser(tool)))
    button('lasso').setAttribute('aria-pressed', String(tool === 'lasso'))
    button('shape').setAttribute('aria-pressed', String(isShape(tool)))
    for (const s of shapes.querySelectorAll('button'))
      s.setAttribute('aria-pressed', String(s.dataset.draw === tool))
    dock.style.setProperty('--draw-color', style.color)
    picker.value = style.color
    hex.value = style.color.toUpperCase()
    if (!palette.hidden) {
      for (const swatch of palette.querySelectorAll('button[data-sample]'))
        swatch.setAttribute(
          'aria-pressed',
          String(swatch.getAttribute('data-sample') === style.color),
        )
    }
    if (!options.hidden) {
      for (const [, key] of sliders) {
        const field = find<HTMLInputElement>('[data-option=' + key + ']')
        field.value = String(style[key])
        field.nextElementSibling!.textContent = field.value + (key === 'rotation' ? '°' : '%')
      }
      for (const [, key] of menus)
        find<HTMLSelectElement>('[data-option=' + key + ']').value = style[key]
      pressure.checked = style.pressure
      preview.style.background = lightSurface(material) ? '#e9dec0' : '#19362f'
      const points: Stroke['points'] = Array.from({ length: 40 }, (_, n) => [
        14 + n * 6,
        22 - 8 * Math.sin(n / 4),
        0.3 + 0.7 * Math.sin((Math.PI * n) / 40),
      ])
      const pen = isDrawingTool(tool) && !isShape(tool) ? tool : 'pen'
      preview.replaceChildren(strokeNode({ ...style, tool: pen, points }, false))
    }
  }
  function change(patch: Partial<StrokeStyle>, apply = true) {
    style = { ...style, ...patch }
    update()
    if (apply) actions.update(patch)
  }
  function remember() {
    if (!isDrawingTool(tool) && !selected) return
    library.recent = [style.color, ...library.recent.filter((x) => x !== style.color)].slice(0, 10)
    drawSwatches(find('.draw-recent .draw-swatches'), library.recent)
    find('.draw-recent').hidden = false
    store()
  }
  function choose(id: Instrument, override?: StrokeStyle) {
    if (tool !== 'lasso') styles.set(tool, style)
    if (isShape(id)) lastShape = id
    close()
    if (id !== 'lasso') actions.clear()
    const previous = style.color
    const next = styles.get(id) ?? preset(id, material)
    const accent = id === 'highlighter' || id === 'crayon'
    style =
      override ??
      (styles.has(id) || accent || tool === 'highlighter' ? next : { ...next, color: previous })
    tool = id
    chosenPreset.selectedIndex = 0
    update()
    if (id === 'lasso') hint('Tap a stroke or loop around several. Drag to move.')
    else if (isEraser(id))
      hint(id === 'eraser' ? 'Rub out part of a stroke.' : 'Touch a stroke to remove it.')
  }
  for (const [label, filter] of [
    ['Writing', (id: string) => isDrawingTool(id) && !isShape(id)],
    ['Shapes', isShape],
    ['Edit', (id: string) => !isDrawingTool(id)],
  ] as const) {
    const group = document.createElement('optgroup')
    group.label = label
    for (const { id, name } of instruments.filter((t) => filter(t.id))) {
      group.append(new Option(name, id))
      if (!isShape(id)) continue
      const shape = document.createElement('button')
      shape.dataset.draw = id
      shape.textContent = name
      const points: Stroke['points'] = [
        [4, 20, 0.5],
        [28, 4, 0.5],
      ]
      const mark = svg('svg', { viewBox: '0 0 32 24', 'aria-hidden': 'true' })
      mark.append(
        strokeNode(
          {
            ...preset(id, material),
            size: 1.8,
            color: '#e9cc91',
            points,
            tool: id as Stroke['tool'],
          },
          false,
        ),
      )
      shape.prepend(mark)
      shape.onclick = () => choose(id)
      shapes.append(shape)
    }
    instrument.append(group)
  }
  instrument.onchange = () => {
    if (isTool(instrument.value)) choose(instrument.value)
  }
  button('top').onclick = () => {
    const top = dock.classList.toggle('draw-top')
    const title = top ? 'Move tools to bottom' : 'Move tools to top'
    button('top').title = title
    button('top').setAttribute('aria-label', title)
  }
  button('lasso').onclick = () => choose(tool === 'lasso' ? defaultTool(material) : 'lasso')
  button('eraser').onclick = () => choose(isEraser(tool) ? defaultTool(material) : 'eraser')
  button('undo').onclick = actions.undo
  button('redo').onclick = actions.redo
  button('cancel').onclick = () => actions.finish(false)
  button('done').onclick = () => actions.finish(true)
  button('remove').onclick = actions.remove
  button('clear').onclick = actions.clear
  button('copy').onclick = actions.copy
  thickness.oninput = () => change({ size: thickness.valueAsNumber }, false)
  thickness.onchange = () => change({ size: thickness.valueAsNumber })
  for (const [name, key, min, max] of sliders) {
    const label = document.createElement('label')
    const range = document.createElement('input')
    range.type = 'range'
    range.min = String(min)
    range.max = String(max)
    range.dataset.option = key
    range.setAttribute('aria-label', name)
    range.oninput = () => change({ [key]: range.valueAsNumber }, false)
    range.onchange = () => change({ [key]: range.valueAsNumber })
    label.append(name, range, document.createElement('output'))
    find('.draw-sliders').append(label)
  }
  for (const [name, key, values] of menus) {
    const label = document.createElement('label')
    const field = document.createElement('select')
    field.dataset.option = key
    field.setAttribute('aria-label', name)
    for (const value of values)
      field.add(new Option(value[0].toUpperCase() + value.slice(1), value))
    field.onchange = () => change({ [key]: field.value })
    label.append(name, field)
    find('.draw-menus').append(label)
  }
  pressure.onchange = () => change({ pressure: pressure.checked })

  function presets() {
    chosenPreset.replaceChildren(
      new Option('Stroke presets', ''),
      new Option('Restore tool defaults', 'default'),
    )
    library.presets.forEach((p, n) => chosenPreset.add(new Option(p.name, String(n))))
    button('delete-preset').disabled = true
  }
  chosenPreset.onchange = () => {
    const value = chosenPreset.value
    if (value === '') return
    if (value === 'default') {
      change(preset(tool, material))
      chosenPreset.selectedIndex = 0
      return
    }
    const p = library.presets[Number(value)]
    choose(p.tool, { ...p.style })
    chosenPreset.value = value
    button('delete-preset').disabled = false
  }
  button('save-preset').onclick = () => {
    if (!isDrawingTool(tool)) return hint('Choose a drawing instrument first.')
    const name = presetName.value.trim() || 'Stroke ' + (library.presets.length + 1)
    library.presets.push({ name, tool, style: { ...style } })
    presets()
    chosenPreset.value = String(library.presets.length - 1)
    button('delete-preset').disabled = false
    presetName.value = ''
    store()
  }
  button('delete-preset').onclick = () => {
    if (chosenPreset.selectedIndex < 2) return
    library.presets.splice(Number(chosenPreset.value), 1)
    presets()
    store()
  }
  presets()

  function drawSwatches(group: HTMLElement, values: string[]) {
    group.replaceChildren()
    for (const color of values) {
      const sample = document.createElement('button')
      sample.title = color.toUpperCase()
      sample.dataset.sample = color
      sample.setAttribute('aria-label', sample.title)
      sample.style.setProperty('--swatch', color)
      sample.onclick = () => change({ color })
      group.append(sample)
    }
  }
  function palettes() {
    chosenPalette.replaceChildren(
      new Option('Surface colors', ''),
      new Option('Light inks', 'light'),
      new Option('Dark inks', 'dark'),
    )
    library.palettes.forEach((p, n) => chosenPalette.add(new Option(p.name, String(n))))
    button('delete-palette').disabled = true
  }
  chosenPalette.onchange = () => {
    const id = chosenPalette.value
    const saved = chosenPalette.selectedIndex >= 3
    button('delete-palette').disabled = !saved
    const next = saved
      ? library.palettes[Number(id)].colors
      : id === 'light'
        ? boardInks
        : id === 'dark'
          ? paperInks
          : defaults
    colors.splice(0, colors.length, ...next)
    drawSwatches(find('.draw-swatches'), colors)
    update()
  }
  button('include').onclick = () => {
    if (colors.includes(style.color)) return
    colors.unshift(style.color)
    colors.length = Math.min(colors.length, 20)
    drawSwatches(find('.draw-swatches'), colors)
    update()
  }
  button('save-palette').onclick = () => {
    const name = paletteName.value.trim() || 'Palette ' + (library.palettes.length + 1)
    library.palettes.push({ name, colors: [...colors] })
    palettes()
    chosenPalette.value = String(library.palettes.length - 1)
    button('delete-palette').disabled = false
    paletteName.value = ''
    store()
  }
  button('delete-palette').onclick = () => {
    if (chosenPalette.selectedIndex < 3) return
    library.palettes.splice(Number(chosenPalette.value), 1)
    palettes()
    chosenPalette.dispatchEvent(new Event('change'))
    store()
  }
  picker.oninput = () => change({ color: picker.value }, false)
  picker.onchange = () => change({ color: picker.value })
  hex.onfocus = () => hex.select()
  hex.onchange = () => {
    const color = hex.value.trim().toLowerCase().replace(/^#?/, '#')
    if (isColor(color)) change({ color })
    else update()
  }
  hex.onkeydown = (e) => {
    if (e.key === 'Enter') hex.blur()
  }
  type Picker = new () => { open: () => Promise<{ sRGBHex: string }> }
  const Eye = (window as Window & { EyeDropper?: Picker }).EyeDropper
  if (!Eye) button('pipette').hidden = true
  else
    button('pipette').onclick = async () => {
      try {
        const { sRGBHex } = await new Eye().open()
        if (root.isConnected && isColor(sRGBHex)) change({ color: sRGBHex })
      } catch {
        /* The picker can be dismissed with Escape. */
      }
    }
  palettes()
  drawSwatches(find('.draw-swatches'), colors)
  drawSwatches(find('.draw-recent .draw-swatches'), library.recent)
  find('.draw-recent').hidden = !library.recent.length
  update()
  instrument.focus({ preventScroll: true })

  return {
    get tool() {
      return tool
    },
    get style() {
      return style
    },
    close,
    remember,
    cleanup: () => clearTimeout(timer),
    state(undo: boolean, redo: boolean, done: boolean, count: number, source?: StrokeStyle) {
      button('undo').disabled = !undo
      button('redo').disabled = !redo
      button('done').disabled = !done
      selected = count
      selection.hidden = !count || panels.some(([panel]) => !panel.hidden)
      find('.draw-selection span').textContent = count + ' selected'
      if (source) {
        style = validStyle(source, style)
        update()
      }
    },
    shortcut(key: string) {
      if (key === '[' || key === ']')
        change({ size: clamp(style.size + (key === '[' ? -1 : 1), 0.5, 48) })
      else if (key === 'l') choose('lasso')
      else if (key === 'e') choose('eraser')
      else if (key === 'p') choose('pen')
      else if (key === 's') choose(lastShape)
      else return false
      return true
    },
  }
}
