import type { Item } from './model'
import './keepsakes.css'

// All paths are authored here, including the irregularities in the pressed leaves and wax.
function svg(view: string, body: string) {
  return (
    '<svg aria-hidden="true" class="st-art" viewBox="0 0 ' +
    view +
    '" preserveAspectRatio="none">' +
    body +
    '</svg>'
  )
}
function olive() {
  const joints = [
    [52, 205, -49, 1.05],
    [53, 177, 50, 1.17],
    [54, 158, -39, 1.12],
    [56, 133, 58, 1.16],
    [59, 113, -45, 1.05],
    [63, 99, 49, 0.86],
    [65, 81, -36, 0.92],
    [70, 64, 53, 0.94],
    [72, 53, 12, 0.73],
  ]
  let body =
    '<path d="M52 242Q47 115 78 33" fill="none" stroke="#4d3b1d" stroke-width="3.6"/><path d="M51.4 242Q46.5 115 77.2 33" fill="none" stroke="#d5be75" stroke-width="1.25"/>'
  for (const [index, [x, y, angle, scale]] of joints.entries()) {
    body +=
      '<g transform="translate(' + x + ' ' + y + ') rotate(' + angle + ') scale(' + scale + ')">'
    body += '<path d="M0 0Q0-14 3-18" stroke="#ceb27d" fill="none" stroke-width="1.6"/>'
    body +=
      '<path d="M1-6Q-18-32 2-67C7-54 25-26 1-6Z" fill="var(--accent)" stroke="#6a6c45" stroke-width=".8"/>'
    body +=
      '<path d="M1-6Q-18-32 2-67Q7-32 1-6Z" fill="' +
      (index % 2 ? '#dfd9a262' : '#bdb4657a') +
      '"/>'
    body += '<path d="M1-6Q7-32 2-67" stroke="#ccbb7e" fill="none" stroke-width=".95"/>'
    body +=
      '<path d="M2-16l-5-7m6 1 6-8m-6 2-8-8m8 2 6-8m-6 2-7-8m7 1 4-6m-5 1-3-5" stroke-width=".6" stroke="#eddfa877" fill="none"/></g>'
  }
  body +=
    '<path d="M61 107q-10-22-9-37m4 68 11-22M53 169l-7-23" stroke="#b69860" stroke-width="1.8" fill="none"/>'
  for (const [x, y] of [
    [51, 75],
    [69, 116],
    [44, 145],
    [48, 139],
  ]) {
    body +=
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ') rotate(-18)"><ellipse rx="6.4" ry="9" fill="#39322f" stroke="#30271a"/><ellipse cx="-1" cy="-1" rx="5.3" ry="7.7" fill="#655042"/><ellipse cx="-2.8" cy="-3" rx="2" ry="3" fill="#d7aaa285"/></g>'
  }
  return svg('136 245', body)
}
function metalClip() {
  const path = 'M15 63V27C15 8 34 8 34 27V121C34 148 4 148 4 121V26C4-3 47-3 47 25V110'
  return svg(
    '53 147',
    '<g fill="none" stroke-linecap="round">' +
      [
        ['#4a3219', 6, 0],
        ['var(--accent)', 4.7, 0],
        ['#fff2bc', 1.8, -1.2],
        ['#fffde588', 0.9, -0.34],
      ]
        .map(
          ([color, w, x]) =>
            '<path d="' +
            path +
            '" transform="translate(' +
            x +
            ' 0)" stroke="' +
            color +
            '" stroke-width="' +
            w +
            '"/>',
        )
        .join('') +
      '</g>',
  )
}
function star() {
  const p = Array.from({ length: 10 }, (_, k) => {
    const r = k % 2 === 0 ? 49 : 21
    const angle = (k * Math.PI) / 5
    return [50 + r * Math.sin(angle), 50 - r * Math.cos(angle)].join(',')
  })
  let body = ''
  for (let n = 0; n < 10; n++) {
    const path = 'M50 50L' + p[n] + ' ' + p[(n + 1) % 10] + 'Z'
    body +=
      '<path d="' + path + '" fill="var(--accent)" stroke="var(--accent)" stroke-width=".25"/>'
    body +=
      '<path d="' +
      path +
      '" fill="' +
      [
        '#2e160d4f',
        '#fff5c283',
        '#3015006b',
        '#ffc97482',
        '#0003',
        '#fff7ae60',
        '#4b241248',
        '#fff5b555',
        '#5b240b38',
        '#fff9cbcd',
      ][n] +
      '"/>'
  }
  return svg(
    '100 92',
    body + '<path d="M' + p.join(' L') + 'Z" stroke="#ffdb78" stroke-width=".8" fill="none"/>',
  )
}
const stampArt = svg(
  '100 92',
  '<path d="M0 0h100v92H0z" fill="var(--paper)"/><path d="M2 2h96v88H2Z" fill="none" stroke="var(--accent)" stroke-width="2"/><circle cx="70" cy="35" r="14" fill="#cf793c"/><g fill="var(--accent)"><path d="M2 70 28 20 51 51 64 44 98 66V90H2Z" opacity=".52"/><path d="M2 72 28 42 51 64 74 55 98 69V90H2Z" opacity=".73"/><path d="M2 70Q42 62 66 77L98 72V90H2Z"/></g><g stroke="#fff4dc" fill="none"><path d="M21 33 28 20l11 15-9-7-4 5-2-2ZM48 68Q19 71 62 76T38 83" stroke-width="2"/></g><path d="M41 17q6-1 8 3 0-5 5-6m-4 11q4-1 6 2 0-3 3-5" stroke="var(--accent)" fill="none" stroke-width="1.6"/>',
)
const flower = svg(
  '100 100',
  '<path d="M51 19c8 23 9 26 34 30-22 6-26 7-34 33-7-25-8-26-35-33 23-4 27-6 35-30Zm0-13v9m-1 71v8M6 49h9m71 0h9M25 25l9 9m31 31 9 9m0-49-9 9M34 65l-9 9" stroke="currentColor" fill="none" stroke-width="3.5"/>',
)
const flourish = svg(
  '220 30',
  '<path d="M3 16Q48 11 91 16Q75 4 65 7Q56 8 66 15M91 16 110 4 129 16 110 27 91 16M217 16Q172 11 129 16Q145 4 155 7Q164 8 154 15" stroke="currentColor" stroke-width="1.55" fill="none"/><path d="M102 16l8-6 8 6-8 6Z" fill="currentColor"/>',
)
const wax = '<div class="st-wax"><i></i><b>' + flower + '</b></div>'
const postage = '<div class="st-postage">' + stampArt + '<small>POSTE</small></div>'
const drawings: Record<string, string> = {
  botanical: olive(),
  clip: metalClip(),
  seal: wax,
  star: star(),
  label: '<div class="st-tag"><i></i><span></span></div>',
  tape: '<div class="st-tape"></div>',
  stamp: postage,
  frame: '<div class="st-frame"></div>',
  divider: flourish,
  arrow: svg(
    '184 83',
    '<path fill="var(--accent)" d="M2 82Q20-1 158 27L125 3Q124-3 137 3L181 31Q186 36 176 38L126 56Q117 56 123 51L158 34Q26 9 2 82Z"/><path d="M9 67Q38-1 163 32" stroke="var(--accent)" fill="none" stroke-width="1.4"/>',
  ),
  heart: svg(
    '100 92',
    '<path d="M50 87C-44 23 29-19 50 20 71-19 144 23 50 87Z" stroke="#fff7e8" stroke-width="6" fill="var(--accent)"/><path d="M22 28Q28 14 38 24" fill="none" stroke="#fff5" stroke-width="4"/>',
  ),
  icon: svg(
    '100 100',
    '<path d="M61 6Q35 66 94 63A44 44 0 1 1 61 6Z" stroke="#ffefd7" stroke-width="5" fill="var(--accent)"/><path d="M80 9l3 12 11 3-11 4-3 12-4-12-12-4 12-3Z" fill="var(--paper)"/><g fill="var(--paper)"><circle cx="30" cy="50" r="4"/><circle cx="45" cy="69" r="3"/><circle cx="63" cy="75" r="2"/><circle cx="35" cy="29" r="2"/></g>',
  ),
}
export function decoration(face: HTMLElement, id: string, text: string) {
  face.innerHTML = Object.hasOwn(drawings, id) ? drawings[id] : ''
  const caption = face.querySelector('.st-tag span,.st-postage small,.st-wax b')
  if (caption && text) caption.textContent = text
}
function addText(host: HTMLElement, tag: string, value: string, cls: string) {
  if (!value) return
  const el = document.createElement(tag)
  el.className = cls
  el.textContent = value
  host.append(el)
}
function letterDate(value: string) {
  return value
    ? new Date(value + 'T12:00').toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : ''
}
function fillPaper(root: HTMLElement, i: Item) {
  const s = i.stationery!
  if (s.heading) addText(root, 'header', s.heading, 'st-heading')
  addText(root, 'time', letterDate(s.date), 'st-date-line')
  if (s.id !== 'postcard') {
    addText(root, 'p', i.text, 'st-recipient')
    addText(root, 'p', s.address, 'st-address')
  }
  addText(root, 'p', s.message, 'st-body')
  addText(root, 'p', s.from, 'st-signature')
}
export function writingPaper(face: HTMLElement, i: Item) {
  const s = i.stationery!
  face.innerHTML = '<div class="st-paper"><div class="st-script"></div></div>'
  const script = face.querySelector<HTMLElement>('.st-script')!
  fillPaper(script, i)
  if (s.id === 'postcard') {
    const aside = document.createElement('aside')
    if (s.stamp) aside.innerHTML = postage
    addText(aside, 'p', i.text, 'st-recipient')
    addText(aside, 'p', s.address, 'st-address')
    script.after(aside)
  } else if (s.stamp) script.insertAdjacentHTML('afterend', postage)
  if (s.seal) script.insertAdjacentHTML('afterend', wax)
}
export function envelope(face: HTMLElement, i: Item) {
  const s = i.stationery!
  face.innerHTML =
    '<div class="st-env">' +
    '<div class="st-lid"></div>' +
    '<div class="st-insert"><div class="st-paper"><div class="st-script"></div></div></div>' +
    '<div class="st-corners"></div><div class="st-pocket"></div>' +
    '<div class="st-front"><div class="st-label"></div></div>' +
    '<div class="st-handle" data-stationery-action="flap">' +
    (s.seal ? wax : '<i></i>') +
    '</div></div>'
  const label = face.querySelector<HTMLElement>('.st-label')!
  addText(label, 'span', i.text, 'st-recipient')
  addText(label, 'p', s.address, 'st-address')
  if (s.stamp) label.insertAdjacentHTML('afterend', postage)
  fillPaper(face.querySelector<HTMLElement>('.st-script')!, i)
}
