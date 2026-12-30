import test from 'node:test'
import assert from 'node:assert/strict'
import { create, Layout } from '../src/model.ts'
import {
  contrast,
  defaults,
  faces,
  inkPalette,
  noteStyle,
  papers,
  readable,
  sizePastedNote,
} from '../src/notes.ts'

test('old notes keep the original design and overrides are validated per item', () => {
  assert.deepEqual(noteStyle(), defaults)
  const a = noteStyle(),
    b = noteStyle()
  a.bold = true
  assert.equal(b.bold, false)
  assert.deepEqual(
    noteStyle({
      paper: 'url(https://invalid)',
      ink: 'transparent',
      family: 'constructor',
      lineHeight: NaN,
    }),
    defaults,
  )
  assert.equal(noteStyle({ lineHeight: 100 }).lineHeight, 2)
  assert.equal(Object.keys(faces).length, 9)
  assert.equal(papers.length, 9)
})
test('all palette pairs and arbitrary gray backgrounds get readable, stable ink', () => {
  const grays = Array.from(
    { length: 256 },
    (_, n) => '#' + n.toString(16).padStart(2, '0').repeat(3),
  )
  for (const paper of [...grays, ...papers.map(([, value]) => value)]) {
    for (const ink of [...inkPalette(paper), paper, '#fee1c0', '#125633']) {
      const result = readable(ink, paper)
      assert.ok(contrast(result, paper) >= 4.5)
      assert.equal(readable(result, paper), result)
      if (contrast(ink, paper) >= 4.5) assert.equal(result, ink)
    }
  }
})
test('pasted note sizes follow the board without expanding indefinitely', () => {
  const layout = new Layout()
  for (const [clientWidth, clientHeight] of [
    [320, 598],
    [1280, 840],
    [1920, 1080],
  ]) {
    layout.measure({ clientWidth, clientHeight })
    const a = create('note', 1)
    a.text = 'short'
    sizePastedNote(a, layout)
    const b = create('note', 2)
    b.text = 'very long text '.repeat(2000)
    sizePastedNote(b, layout)
    assert.ok(b.width > a.width && b.width <= 484)
    assert.ok(b.width * layout.scale(b) < clientWidth)
    assert.ok(b.height * layout.scale(b) < clientHeight)
  }
})
