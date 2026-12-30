import { icon, type Icon } from './icons'
export function node<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  cls = '',
  text = '',
) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text) el.textContent = text
  parent.append(el)
  return el
}
export function button(
  parent: HTMLElement,
  label: string,
  click: () => void,
  symbol?: Icon | { icon: string },
  small = false,
) {
  const b = node(parent, 'button')
  b.type = 'button'
  b.title = label
  b.setAttribute('aria-label', label)
  if (symbol) b.innerHTML = typeof symbol === 'string' ? icon(symbol) : symbol.icon
  if (!small) b.append(document.createTextNode(label))
  b.onclick = click
  return b
}
export function field(
  parent: HTMLElement,
  label: string,
  type: string,
  value: string | number,
  apply: (value: string) => void,
  limits?: number[],
  live = false,
) {
  const row = node(parent, 'label', 'control')
  node(row, 'span', '', label)
  const input = node(row, 'input')
  input.setAttribute('aria-label', label)
  input.title = label
  input.type = type
  if (limits) {
    input.min = String(limits[0])
    input.max = String(limits[1])
    input.step = String(limits[2] ?? 1)
  }
  input.value = String(value)
  const update = () => {
    if (type === 'number' && (!Number.isFinite(input.valueAsNumber) || !input.value)) {
      input.value = String(value)
      return
    }
    if (type === 'number' && limits)
      input.value = String(Math.max(limits[0], Math.min(limits[1], input.valueAsNumber)))
    value = input.value
    apply(input.value)
  }
  if (live || type === 'range' || type === 'color') input.oninput = update
  else input.onchange = update
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      input.blur()
    }
  }
  return input
}
export function pickList(
  parent: HTMLElement,
  label: string,
  options: readonly string[],
  current: string,
  apply: (v: string) => void,
) {
  const row = node(parent, 'label', 'control')
  node(row, 'span', '', label)
  const input = node(row, 'select')
  input.setAttribute('aria-label', label)
  input.title = label
  for (const name of options) input.add(new Option(name, name))
  input.value = current
  input.onchange = () => apply(input.value)
  return input
}
export function check(
  parent: HTMLElement,
  label: string,
  checked: boolean,
  apply: (v: boolean) => void,
) {
  const i = field(parent, label, 'checkbox', '', () => apply(i.checked))
  i.checked = checked
  return i
}
