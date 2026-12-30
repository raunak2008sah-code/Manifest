import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.env.BOARD_URL || 'http://127.0.0.1:4187/'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []

async function open(mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 816 },
    hasTouch: mobile,
    isMobile: mobile,
  })
  page.setDefaultTimeout(8000)
  page.on('pageerror', (error) => errors.push(error.message))
  // Do not read or write the computer's clipboard, even when testing permission failure.
  await page.addInitScript(() => {
    window.reads = 0
    async function readText() {
      window.reads++
      if (window.deny) throw new DOMException('Access denied', 'NotAllowedError')
      return 'On the go'
    }
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        readText,
        async read() {
          const text = await readText()
          return [new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }) })]
        },
      },
    })
  })
  await page.goto(url)
  await page.locator('#switch').waitFor()
  return page
}

// The FileList and item list expose the same file. Copy-image also offers HTML
// and plain text. Only one photo should be inserted across all representations.
async function paste(page, payload) {
  return page.evaluate(async ({ text, mime, browserImage, unsupported }) => {
    const data = new DataTransfer()
    let original
    if (mime) {
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 320
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#426a62'
      ctx.fillRect(0, 0, 256, 320)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime))
      const file = new File([blob], browserImage ? 'image.png' : 'Desktop.' + mime.slice(6), {
        type: mime,
      })
      data.items.add(file)
      original = btoa(String.fromCharCode(...new Uint8Array(await file.arrayBuffer())))
      if (browserImage)
        data.setData('text/html', '<img src="data:' + mime + ';base64,' + original + '">')
    }
    if (text) data.setData('text/plain', text)
    if (unsupported) data.setData('application/x-board-test', 'unsupported')
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: data,
    })
    document.activeElement.dispatchEvent(event)
    return { original, intercepted: event.defaultPrevented }
  }, payload)
}

async function snapshot(page, expected) {
  const result = await page.waitForFunction(async (count) => {
    function read(request) {
      return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    }
    const db = await read(indexedDB.open('fabric-board'))
    const tx = db.transaction(['items', 'media'])
    const media = tx.objectStore('media')
    const [items, keys, files] = await Promise.all([
      read(tx.objectStore('items').getAll()),
      read(media.getAllKeys()),
      read(media.getAll()),
    ])
    db.close()
    if (items.length < count) return false
    const blobs = {}
    for (const [index, file] of files.entries()) {
      blobs[keys[index]] = {
        type: file.type,
        bytes: btoa(String.fromCharCode(...new Uint8Array(await file.arrayBuffer()))),
      }
    }
    return { items, blobs }
  }, expected)
  const state = await result.jsonValue()
  await result.dispose()
  assert.equal(state.items.length, expected)
  return state
}

async function addLegacyNote(page) {
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('fabric-board')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction('items', 'readwrite')
    tx.objectStore('items').add({
      id: 'legacy',
      type: 'note',
      x: 0.16,
      y: 0.18,
      width: 244,
      height: 222,
      angle: -3,
      z: 9,
      created: Date.now(),
      updated: Date.now(),
      rev: 1,
      text: 'Earlier note',
      font: 'script',
      fontSize: 26,
      color: 0,
      align: 'left',
      paper: 'cream',
      pin: 0.5,
      imageWidth: 0,
      imageHeight: 0,
      alt: '',
      zoom: 1,
      panX: 0.5,
      panY: 0.5,
    })
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
    })
    db.close()
  })
}

async function desktop() {
  const page = await open()
  const notes = page.locator('.piece[data-type="note"]')
  const photos = page.locator('.piece[data-type="photo"]')
  const light = page.locator('#switch')
  const multiline = 'A quiet morning\n\n  Make tea\n  Take a walk'
  assert.equal(await light.getAttribute('aria-checked'), 'false')
  await paste(page, { text: multiline })
  await notes.first().waitFor()
  assert.equal(await light.getAttribute('aria-checked'), 'true')
  assert.equal(await notes.locator('.copy').textContent(), multiline)

  await notes.first().dblclick()
  const editor = page.locator('textarea:focus')
  await editor.waitFor()
  assert.equal((await paste(page, { text: 'Insert here' })).intercepted, false)
  assert.equal(await notes.count(), 1)
  // Synthetic paste events lack a browser default action. Insert the text
  // separately to exercise the normal input and save paths in this editor.
  await page.keyboard.insertText(' today')
  await page.mouse.click(620, 60)
  assert.equal(await notes.locator('.copy').textContent(), multiline + ' today')
  for (let n = 0; n < 3; n++) await paste(page, { text: 'A second idea' })
  await notes.nth(3).waitFor()
  assert.equal(await notes.count(), 4)
  assert.equal(await notes.getByText('A second idea', { exact: true }).count(), 3)

  const formats = ['image/png', 'image/jpeg', 'image/webp']
  const caption = 'The coast in spring'
  for (const [n, mime] of formats.entries()) {
    const { original } = await paste(page, {
      mime,
      browserImage: n === 0,
      text: n === 0 ? caption : '',
    })
    const photo = photos.nth(n)
    await photo.locator('img[src]').evaluate((img) => img.decode())
    const id = await photo.getAttribute('data-id')
    const { items, blobs } = await snapshot(page, 5 + n)
    const item = items.find((i) => i.id === id)
    assert.equal(item.type, 'photo')
    assert.equal(item.width / item.height, 512 / 320)
    assert.deepEqual(blobs[item.mediaId], { type: mime, bytes: original })
    assert.equal(await notes.count(), 4)
    if (n === 0) {
      await page.locator('[data-action="preview"]').click()
      const preview = page.locator('dialog[open]')
      await preview.locator('img').evaluate((img) => img.decode())
      assert.ok((await preview.textContent()).includes(caption))
      await page.keyboard.press('Escape')
      await preview.waitFor({ state: 'hidden' })
    }
  }
  await paste(page, { unsupported: true })
  await page.locator('#alert').waitFor()
  assert.equal(await page.evaluate(() => window.reads), 0)
  await addLegacyNote(page)
  const before = await snapshot(page, 8)
  assert.equal(Object.keys(before.blobs).length, 3)
  await page.reload()
  await light.click()
  await notes.nth(4).waitFor()
  for (const photo of await photos.all())
    await photo.locator('img[src]').evaluate((img) => img.decode())
  assert.equal(await photos.count(), 3)
  assert.deepEqual(await snapshot(page, 8), before)
  assert.equal(await page.locator('[data-id="legacy"] .copy').textContent(), 'Earlier note')
  assert.equal(await notes.first().locator('.copy').textContent(), multiline + ' today')
  await page.close()
}

async function mobile() {
  const page = await open(true)
  await page.locator('#switch').tap()
  const cdp = await page.context().newCDPSession(page)
  async function hold() {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 158, y: 160 }],
    })
    await page.waitForTimeout(840)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.getByRole('button', { name: 'Paste', exact: true }).tap()
  }
  assert.equal(await page.evaluate(() => window.reads), 0)
  await hold()
  await page.locator('.piece').getByText('On the go', { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => window.reads), 1)
  await page.evaluate(() => {
    window.deny = true
  })
  await hold()
  await page.locator('#alert').waitFor()
  assert.equal(await page.locator('.piece').count(), 1)
}

try {
  await desktop()
  await mobile()
  assert.deepEqual(errors, [])
  console.log(
    'Passed clipboard events, editor bypass, original image bytes, preview, reload and touch paste.',
  )
} finally {
  await browser.close()
}
