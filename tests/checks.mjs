import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 816 } })
  const page = await context.newPage()
  const url = process.env.BOARD_URL || 'http://127.0.0.1:4187/'
  const pause = (ms) => page.waitForTimeout(ms)
  const click = (s) => page.locator(s).first().click()
  page.setDefaultTimeout(9000)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) issues.push(m.text())
  })
  await page.goto(url)
  await page.addInitScript(() => {
    const data = (window.checks = {
      transactions: 0,
      pieces: new Set(),
      urls: new Set(),
      sounds: [],
      active: 0,
    })
    const prep = (proto, key, fn) => {
      const old = proto[key]
      proto[key] = function (...args) {
        return fn.call(this, old.bind(this), ...args)
      }
    }
    prep(IDBObjectStore.prototype, 'put', function (old, ...args) {
      if (this.name === 'items') data.transactions++
      return old(...args)
    })
    prep(URL, 'createObjectURL', (old, ...args) => {
      const url = old(...args)
      data.urls.add(url)
      return url
    })
    prep(URL, 'revokeObjectURL', (old, url) => {
      data.urls.delete(url)
      return old(url)
    })
    prep(AudioBufferSourceNode.prototype, 'start', function (old, ...args) {
      data.sounds.push([
        this.context.state,
        this.buffer.duration,
        Math.max(...this.buffer.getChannelData(0)),
        this.playbackRate.value,
      ])
      data.active++
      this.addEventListener('ended', () => data.active--)
      return old(...args)
    })
    data.frames = 0
    prep(window, 'requestAnimationFrame', (old, fn) =>
      old((t) => {
        data.frames++
        fn(t)
      }),
    )
  })
  await page.reload({ waitUntil: 'load' })
  await pause(350)
  const summary = () =>
    page.evaluate(() => ({ ...checks, urls: checks.urls.size, pieces: checks.pieces.size }))
  assert.equal((await summary()).sounds.length, 0)
  const rect = async () => await page.locator('.plunger').boundingBox()
  const start = await rect()
  await page.locator('#switch').hover()
  await page.mouse.down()
  await pause(330)
  const down = await rect()
  await page.mouse.up()
  await pause(940)
  const on = await rect()
  await click('#switch')
  await pause(600)
  const release = await rect()
  console.log(
    'Cap travel (CSS px), sound signatures',
    start.y,
    down.y,
    on.y,
    release.y,
    await summary(),
  )
  assert.ok(on.y > start.y + 3 && down.y > on.y && release.y === start.y)
  await click('#switch')
  await pause(500)
  const tests = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const req = indexedDB.open('fabric-board')
      req.onsuccess = () => res(req.result)
      req.onerror = rej
    })
    const tx = db.transaction('items', 'readwrite')
    for (let n = 0; n < 125; n++)
      tx.objectStore('items').add({
        id: 'n' + n,
        type: 'note',
        x: 0.1 + Math.random() * 0.8,
        y: 0.15 + Math.random() * 0.68,
        width: 142,
        height: 123,
        angle: Math.random() * 6 - 3,
        z: n + 1,
        created: Date.now(),
        updated: Date.now(),
        rev: 1,
        text: 'Index ' + n,
        fontSize: 22,
        font: 'script',
        align: 'left',
        pin: 0.5,
        color: 0,
        paper: 'cream',
        imageWidth: 0,
        imageHeight: 0,
        zoom: 1,
        panX: 0.5,
        panY: 0.5,
      })
    await new Promise((r) => (tx.oncomplete = r))
    db.close()
    return 125
  })
  await page.reload({ waitUntil: 'load' })
  await click('#switch')
  await page.locator('.piece').nth(124).waitFor()
  await pause(900)
  await page.evaluate(() => {
    new MutationObserver((events) => {
      for (const e of events) {
        let p = e.target.closest?.('.piece')
        if (p) checks.pieces.add(p.dataset.id)
      }
    }).observe(document.querySelector('#pieces'), {
      subtree: true,
      attributes: true,
      childList: true,
    })
  })
  const last = page.locator('[data-id=n124]')
  await last.hover()
  await page.mouse.down()
  const time = Date.now()
  await page.mouse.move(700, 500, { steps: 36 })
  await page.mouse.move(1080, 440, { steps: 25 })
  const during = await summary()
  await page.mouse.up()
  await pause(550)
  const after = await summary()
  await pause(250)
  const rest = await summary()
  console.log(
    '125 pieces, 61 pointer movements in ms',
    Date.now() - time - 800,
    'writes during',
    during.transactions,
    'writes through release',
    after.transactions,
    'objects changed',
    after.pieces,
    'frames while idle',
    rest.frames - after.frames,
    'sounds',
    after.sounds,
  )
  assert.equal(during.transactions, 0)
  assert.equal(after.transactions, 1)
  assert.equal(after.pieces, 1)
  assert.equal(after.frames, rest.frames)
  assert.equal(after.active, 0)
  await page.keyboard.press('Enter')
  await page.locator('textarea').fill('Changed text')
  await pause(300)
  await page.keyboard.press('Escape')
  await pause(300)
  assert.ok((await last.textContent()).includes('Index 124'))
  const second = await page.context().newPage()
  await second.goto(page.url())
  await second.locator('#switch').click()
  await second.locator('[data-id=n124]').dblclick()
  await second.locator('textarea').fill('Tab 2')
  await second.keyboard.press('Control+Enter')
  await page.waitForFunction(() =>
    document.querySelector('[data-id=n124]').textContent.includes('Tab 2'),
  )
  console.log('Escape and cross-tab reload passed')
  await second.close()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await last.click()
  const box = await last.boundingBox()
  await page.mouse.down()
  await page.mouse.move(13, 13, { steps: 14 })
  await page.mouse.up()
  const edge = await last.boundingBox()
  assert.ok(edge.x > -10 && edge.y > -10 && edge.x < box.x)
  await last.hover()
  await page.mouse.down()
  await page.mouse.move(820, 530, { steps: 14 })
  await page.mouse.up()
  assert.ok((await last.boundingBox()).x > 510)
  assert.equal(await page.evaluate(() => document.querySelector('#surface').scrollLeft), 0)
  console.log('Reduced motion, edge recovery and viewport stability passed')
  const broken = page.waitForEvent('filechooser')
  await click('#add')
  await page.getByText('Photo', { exact: true }).click()
  await (
    await broken
  ).setFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from([0, 1, 2, 3]) })
  await page.locator('#alert').waitFor()
  assert.equal(await page.locator('.piece').count(), tests)
  assert.equal((await summary()).urls, 0)
  console.log('Invalid image discarded with no broken record or active URL')
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
