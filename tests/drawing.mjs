import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1220, height: 820 } })
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(process.env.BOARD_URL || pathToFileURL('index.html').href)
  const menu = (name) => page.locator('#menu').getByRole('button', { name, exact: true }).click()
  const click = (sel) => page.locator(sel).first().click()
  await click('#switch')
  await click('#add')
  await menu('Boards & pages')
  await menu('Chalkboard')
  await menu('Close menu')
  await click('#add')
  await menu('Draw')
  const instrument = page.getByLabel('Drawing tool', { exact: true })
  assert.equal(await instrument.inputValue(), 'chalk')
  const values = await instrument.locator('option').evaluateAll((list) => list.map((e) => e.value))
  const ink = values.filter((v) => !['eraser', 'stroke-eraser', 'lasso'].includes(v))
  assert.ok(ink.length >= 18)
  const line = async (x, y, w, h, n = 8) => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let j = 1; j <= n; j++)
      await page.mouse.move(x + (j * w) / n, y + (h * j) / n + Math.sin((j / n) * Math.PI * 2) * 9)
    await page.mouse.up()
  }
  for (const [n, id] of ink.entries()) {
    await instrument.selectOption(id)
    await line(100 + (n % 4) * 254, 95 + Math.floor(n / 4) * 102, 175, 36)
  }
  await instrument.selectOption('pencil')
  await line(165, 605, 880, 20, 160)
  await instrument.selectOption('eraser')
  await line(224, 600, 0, 72)
  await instrument.selectOption('stroke-eraser')
  await line(161, 70, 0, 91)
  await click('[data-draw=undo]')
  await click('[data-draw=redo]')
  await instrument.selectOption('lasso')
  await page.keyboard.press('Control+a')
  await click('[data-draw=copy]')
  await click('[data-draw=remove]')
  await click('[data-draw=done]')
  await page.waitForTimeout(550)
  const get = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const req = indexedDB.open('fabric-board')
          req.onsuccess = () => {
            const db = req.result
            const r = db.transaction('items').objectStore('items').getAll()
            r.onsuccess = () => {
              resolve(r.result[0]?.drawing)
              db.close()
            }
          }
        }),
    )
  const state = await get()
  assert.ok(state?.strokes.length >= ink.length - 1)
  assert.ok(state.strokes.some((s) => s.cuts?.length))
  assert.ok(state.strokes.some((s) => s.points.length > 130))
  await page.reload()
  await click('#switch')
  await page.locator('.drawing-art').waitFor()
  assert.deepEqual(await get(), state)
  assert.deepEqual(errors, [])
  console.log(
    'Drawing tools tested',
    ink.length,
    'plus both erasers, lasso, long stroke, history and reload',
  )
} finally {
  await browser.close()
}
