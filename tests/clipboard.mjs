import test from 'node:test'
import assert from 'node:assert/strict'
import { readPaste, readMobilePaste, adjustRuns } from '../src/clipboard.ts'

function paste(text = '', files = [], items = []) {
  return readPaste({ files, items, getData: (type) => (type === 'text/plain' ? text : '') })
}

test('clipboard text retains spaces and normalizes platform line endings', () => {
  assert.deepEqual(paste('  Hello\r\nworld\r\n\r\n\tlist\n'), {
    images: [],
    text: '  Hello\nworld\n\n\tlist\n',
  })
  assert.equal(paste(' \n\t').text, '')
  assert.deepEqual(paste(''), { images: [], text: '' })
})

test('desktop image file and item flavors do not duplicate a paste or leak file paths', () => {
  const photo = new File(['bytes'], 'test.webp', { type: 'image/webp' })
  const item = { kind: 'file', getAsFile: () => photo }
  const mixed = paste('Caption', [photo], [item])
  assert.equal(mixed.images.length, 1)
  assert.equal(mixed.images[0], photo)
  assert.equal(mixed.text, 'Caption')
  assert.deepEqual(paste('C:\\folder\\file.webp', [], [item]), { images: [photo], text: '' })
  assert.equal(paste('test.webp', [photo]).text, '')
  const jpg = new File(['data'], 'image.jpg')
  const doc = new File(['data'], 'file.pdf', { type: 'application/pdf' })
  assert.deepEqual(paste('', [photo, jpg, doc]).images, [photo, jpg])
  assert.deepEqual(paste('file:///tmp/file.pdf', [doc]), { images: [], text: '' })
})

test('inline image bytes retain their MIME type and unsupported data is ignored', async () => {
  const clip = paste('data:image/png;base64,AQID')
  assert.equal(clip.images.length, 1)
  assert.equal(clip.images[0].type, 'image/png')
  assert.deepEqual(new Uint8Array(await clip.images[0].arrayBuffer()), Uint8Array.of(1, 2, 3))
  assert.equal(clip.text, '')
  for (const src of ['data:image/png;base64,???', 'data:image/svg+xml;base64,AA==']) {
    assert.deepEqual(paste(src), { images: [], text: '' })
  }
})

test('mobile uses a single image representation, preserves text and respects permission denial', async () => {
  const initial = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const clipboard = {}
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard } })
  try {
    clipboard.readText = async () => 'Plain text'
    assert.deepEqual(await readMobilePaste(), { images: [], text: 'Plain text' })
    clipboard.read = async () => {
      throw new DOMException('Unsupported', 'NotSupportedError')
    }
    assert.deepEqual(await readMobilePaste(), { images: [], text: 'Plain text' })
    const asked = []
    clipboard.read = async () => [
      {
        types: ['image/png', 'image/jpeg', 'text/plain'],
        async getType(type) {
          asked.push(type)
          return new Blob([type === 'text/plain' ? 'Caption' : 'picture'], { type })
        },
      },
    ]
    const mixed = await readMobilePaste()
    assert.deepEqual(asked, ['image/png', 'text/plain'])
    assert.equal(mixed.images.length, 1)
    assert.equal(mixed.text, 'Caption')
    clipboard.read = async () => {
      throw new DOMException('Denied', 'NotAllowedError')
    }
    await assert.rejects(readMobilePaste, { name: 'NotAllowedError' })
  } finally {
    if (initial) Object.defineProperty(globalThis, 'navigator', initial)
    else delete globalThis.navigator
  }
})

test('edits shift or trim only affected formatting, including UTF-16 offsets', () => {
  const run = { start: 2, end: 5, bold: true }
  const ranges = [run]
  assert.deepEqual(adjustRuns(ranges, 'a cat', '🐈 a cat'), [{ ...run, start: 5, end: 8 }])
  assert.deepEqual(adjustRuns(ranges, 'a cat', 'a coat'), [{ ...run, end: 6 }])
  assert.deepEqual(adjustRuns(ranges, 'a cat', 'a dog'), ranges)
  assert.equal(adjustRuns(ranges, 'a cat', 'a '), undefined)
  const styles = [
    { start: 0, end: 3, italic: true },
    { start: 4, end: 7, underline: true },
  ]
  assert.deepEqual(adjustRuns(styles, 'one two', 'oXo'), [
    { start: 0, end: 1, italic: true },
    { start: 2, end: 3, underline: true },
  ])
  assert.deepEqual(run, { start: 2, end: 5, bold: true })
})
