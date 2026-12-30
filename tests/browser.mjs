import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const url = process.env.BOARD_URL || 'http://127.0.0.1:4187'
const work = fileURLToPath(new URL('../../../work', import.meta.url))
await mkdir(work, { recursive: true })
const profiles = await mkdtemp(join(work, 'fabric-test-'))
const issues = []
let context, page
const piece = (type) => page.locator(`.piece[data-type="${type}"]`)
const action = (name) => page.locator(`[data-action="${name}"]:visible`)
const outside = () => page.mouse.click(700, 75)
const option = (name) =>
  page.locator('#menu button').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) })

async function open(phone = false) {
  context = await chromium.launchPersistentContext(join(profiles, phone ? 'mobile' : 'desktop'), {
    headless: true,
    channel: 'chrome',
    hasTouch: phone,
    isMobile: phone,
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 960 },
  })
  page = context.pages()[0] || (await context.newPage())
  page.setDefaultTimeout(6500)
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (msg) => {
    if (['warning', 'error'].includes(msg.type())) issues.push(msg.text())
  })
  await page.goto(url)
  await illuminate(phone)
}

async function illuminate(phone = false) {
  const control = page.locator('#switch')
  await control.waitFor()
  assert.equal(await control.getAttribute('aria-checked'), 'false')
  await page.waitForFunction(() => {
    const add = document.querySelector('#add')
    return (
      !add ||
      !add.getClientRects().length ||
      getComputedStyle(add).visibility === 'hidden' ||
      Number(getComputedStyle(add).opacity) === 0
    )
  })
  if (phone) await control.tap()
  else await control.click()
  assert.equal(await control.getAttribute('aria-checked'), 'true')
  await page.locator('#add').waitFor()
}

// Read from the browser's actual database independently of app state.
async function snapshot() {
  return page.evaluate(async () => {
    const read = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
    const db = await read(indexedDB.open('fabric-board'))
    const tx = db.transaction(['items', 'media'])
    const [items, keys, files] = await Promise.all([
      read(tx.objectStore('items').getAll()),
      read(tx.objectStore('media').getAllKeys()),
      read(tx.objectStore('media').getAll()),
    ])
    db.close()
    if (!files.every((blob) => blob instanceof Blob && blob.size)) throw Error('Missing image data')
    return {
      items: Object.fromEntries(items.map((item) => [item.type, item])),
      keys,
      count: items.length,
    }
  })
}

async function saved(type, condition = Boolean) {
  const deadline = Date.now() + 5500
  let row
  do {
    row = (await snapshot()).items[type]
    if (condition(row)) return row
    await new Promise((resolve) => setTimeout(resolve, 45))
  } while (Date.now() < deadline)
  assert.fail(`Waiting for ${type} ${condition}. Last record: ${JSON.stringify(row)}`)
}

async function restored(expected) {
  await page.waitForFunction(
    (n) => document.querySelectorAll('.piece').length === n,
    expected.count,
  )
  for (const item of Object.values(expected.items)) {
    const node = piece(item.type)
    assert.equal(await node.getAttribute('data-id'), item.id)
    if (item.mediaId) {
      await node.locator('img[src]').evaluate((img) => img.decode())
      assert.ok(expected.keys.includes(item.mediaId))
    }
    if (item.text) assert.ok((await node.textContent()).includes(item.text.split('\n')[0]))
  }
  assert.deepEqual(await snapshot(), expected)
}

async function fixture(width) {
  const data = await page.evaluate((w) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = 480
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = w === 640 ? '#875c3d' : '#396986'
    ctx.fillRect(0, 0, w, 480)
    ctx.fillStyle = '#eeddbd'
    ctx.fillRect(w / 4, 25, w / 3, 200)
    return canvas.toDataURL().split(',')[1]
  }, width)
  return { name: `study-${width}.png`, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }
}

async function choose(button, files) {
  const picker = page.waitForEvent('filechooser')
  await button.click()
  await (await picker).setFiles(files)
}

async function drag(node, dx, dy, absolute = false) {
  await node.hover()
  const { x, y, width, height } = await node.boundingBox()
  await page.mouse.down()
  await page.mouse.move(absolute ? dx : x + width / 2 + dx, absolute ? dy : y + height / 2 + dy, {
    steps: 12,
  })
  await page.mouse.up()
}

async function write(type, content) {
  const editor = page.locator('textarea:focus, input:focus')
  await editor.fill(content)
  await editor.blur()
  await outside()
  return saved(type, (row) => row?.text === content)
}

async function desktop() {
  await open()
  const add = () => page.locator('#add').click()
  await add()
  await option('Photo').waitFor()
  assert.deepEqual(
    (await page.locator('#menu .quick button').allTextContents()).map((s) => s.trim()),
    ['Photo', 'Polaroid', 'Note', 'Text', 'Draw', 'Letter'],
  )
  await outside()
  await page.locator('#menu').waitFor({ state: 'hidden' })
  await add()
  await choose(option('Photo'), [])
  await outside()
  assert.equal((await snapshot()).count, 0)

  const original = await fixture(640)
  const photo = piece('photo')
  await add()
  await choose(option('Photo'), original)
  const first = await saved('photo')
  await drag(photo, 360, 275, true)
  const moved = await saved('photo', (p) => p.x !== first.x && p.y !== first.y)
  await photo.click()
  await choose(action('replace'), await fixture(800))
  const changed = await saved('photo', (p) => p.mediaId !== first.mediaId)
  assert.deepEqual([changed.x, changed.y], [moved.x, moved.y])
  assert.deepEqual((await snapshot()).keys, [changed.mediaId])
  await photo.click()
  await action('crop').click()
  await page.locator('#zoom').press('End')
  await drag(photo, 36, -24)
  await action('done').click()
  await saved(
    'photo',
    (p) => p.zoom > changed.zoom && (p.panX !== changed.panX || p.panY !== changed.panY),
  )

  await add()
  await choose(option('Polaroid'), original)
  const instant = piece('polaroid')
  await instant.dblclick()
  await write('polaroid', 'Still water')
  await drag(instant, 1080, 260, true)
  await add()
  await option('Note').click()
  const note = piece('note')
  const initial = await write('note', 'An idea\nFor tomorrow')
  await drag(note, 345, 680, true)
  await note.click()
  await drag(note.locator('.resize'), 58, 48)
  await saved('note', (n) => n.width !== initial.width)
  await drag(note.locator('.rotate'), 48, 4)
  await saved('note', (n) => n.angle !== initial.angle)
  await outside()
  await note.dblclick()
  const edited = await write('note', 'New idea\nFor tomorrow')
  await note.click()
  await page.keyboard.press('ArrowRight')
  await saved('note', (n) => n.x > edited.x)

  await add()
  await option('Text').click()
  const text = piece('text')
  const originalText = await write('text', 'Another day')
  await text.click()
  await action('larger').click()
  await saved('text', (t) => t.fontSize > originalText.fontSize)
  await drag(text, 1040, 680, true)
  const before = await saved('text', (t) => t.x !== originalText.x)
  await photo.click()
  await saved('photo', (p) => p.z > before.z)
  await outside()

  const complete = await snapshot()
  assert.equal(complete.count, 4)
  assert.equal(complete.keys.length, 2)
  await page.reload()
  await illuminate()
  await restored(complete)
  assert.equal(await photo.locator('img').evaluate((img) => img.naturalWidth), 800)
  await context.close()
  await open()
  await restored(complete)
  await piece('photo').click()
  await action('delete').click()
  await action('confirm').click()
  await saved('photo', (p) => !p)
  const remaining = await snapshot()
  assert.deepEqual(remaining.keys, [complete.items.polaroid.mediaId])
  await page.reload()
  await illuminate()
  await restored(remaining)
  await context.close()
}

async function mobile() {
  await open(true)
  await page.locator('#add').tap()
  await option('Note').tap()
  const editor = page.locator('textarea:focus')
  await editor.fill('Pocket note')
  await editor.blur()
  await page.touchscreen.tap(180, 75)
  const original = await saved('note', (n) => n?.text === 'Pocket note')
  const box = await piece('note').boundingBox()
  const x = Math.round(box.x + box.width / 2),
    y = Math.round(box.y + box.height / 2)
  const cdp = await context.newCDPSession(page)
  const dispatch = (type, touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  await dispatch('touchStart', [{ x, y }])
  for (let i = 1; i <= 10; i++)
    await dispatch('touchMove', [{ x, y: y + (y > 420 ? -10 : 10) * i }])
  await dispatch('touchEnd', [])
  await saved('note', (n) => n.y !== original.y)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
}

try {
  await desktop()
  await mobile()
  assert.deepEqual(issues, [])
  console.log(
    'Passed desktop, reload, browser restart, media cleanup, keyboard, and touch journeys.',
  )
} finally {
  await context?.close()
  if (dirname(profiles) === work)
    await rm(profiles, { recursive: true, force: true, maxRetries: 3 })
}
