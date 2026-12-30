import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.env.BOARD_URL || 'http://127.0.0.1:4187/'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []

async function exercise(phone) {
  const context = await browser.newContext({
    viewport: phone ? { width: 375, height: 805 } : { width: 1366, height: 870 },
    hasTouch: phone,
    isMobile: phone,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (error) => errors.push(error.message))
  const press = (locator) => (phone ? locator.tap() : locator.click())
  const tools = page.locator('#tools')
  const act = (name) => press(tools.locator('[data-action="' + name + '"]'))
  const field = (label) => tools.getByLabel(label, { exact: true })
  const old = page.locator('[data-id=legacy]')
  const current = page.locator('.piece[data-type=text]:not([data-id=legacy])')
  const style = (locator) =>
    locator.evaluate((el) => {
      const copy = el.querySelector('.copy')
      const s = getComputedStyle(copy)
      for (const layer of [el, el.querySelector('.face'), copy]) {
        const css = getComputedStyle(layer)
        if (css.backgroundColor !== 'rgba(0, 0, 0, 0)' || css.backgroundImage !== 'none')
          throw Error('Standalone text acquired a background')
      }
      return {
        text: copy.textContent,
        color: s.color,
        family: s.fontFamily,
        size: s.fontSize,
        weight: s.fontWeight,
        italic: s.fontStyle,
        align: s.textAlign,
        lineHeight: s.lineHeight,
      }
    })
  await page.goto(url)
  // Seed the original indexed font/color format in the disposable browser profile.
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('fabric-board')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction('items', 'readwrite')
    tx.objectStore('items').add({
      id: 'legacy',
      type: 'text',
      text: 'Before',
      font: 'sans',
      color: 1,
      fontSize: 32,
      align: 'center',
      paper: 'none',
      x: 0.27,
      y: 0.17,
      width: 218,
      height: 85,
      angle: -2,
      z: 1,
      created: Date.now(),
      updated: Date.now(),
      rev: 1,
    })
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
    })
    db.close()
  })
  await page.reload()
  await press(page.locator('#switch'))
  const legacy = await style(old)
  assert.match(legacy.family, /DM Sans/)
  assert.equal(legacy.color, 'rgb(255, 206, 147)')

  await press(page.locator('#add'))
  await press(page.locator('#menu').getByText('Text', { exact: true }))
  await current.locator('textarea').fill('Daylight')
  await tools.waitFor()
  assert.equal(await tools.locator('[data-action=paper]').count(), 0)
  const font = field('Font family')
  for (const name of [
    'Caveat',
    'Inter',
    'Roboto',
    'Poppins',
    'Montserrat',
    'Lato',
    'Georgia',
    'Merriweather',
    'Monospace',
  ]) {
    await font.selectOption(name)
    assert.equal(await font.inputValue(), name)
  }
  await font.selectOption('Lato')
  await field('Font size').fill('54')
  await field('Font size').press('Enter')
  assert.equal(await field('Font size').inputValue(), '54')
  await act('bold')
  await act('italic')
  await act('align')
  await field('Line spacing').selectOption('1.55')
  await act('ink')
  const swatches = tools.locator('.palette [data-value]')
  assert.ok((await swatches.count()) >= 9)
  const chosen = swatches.nth(1)
  await press(chosen)
  assert.equal(await chosen.getAttribute('aria-pressed'), 'true')
  await field('Custom ink color').fill('#dada88')
  assert.equal((await field('Ink hex code').inputValue()).toLowerCase(), '#dada88')
  await field('Ink hex code').fill('#203040')
  await field('Ink hex code').press('Enter')
  await act('ink')
  await act('done')
  const saved = await style(current)
  assert.equal(saved.text, 'Daylight')
  assert.match(saved.family, /Lato/)
  assert.equal(saved.color, 'rgb(32, 48, 64)')
  assert.equal(saved.weight, '700')
  assert.equal(saved.italic, 'italic')
  assert.notEqual(saved.align, 'center')
  assert.ok(Math.abs(parseFloat(saved.lineHeight) / parseFloat(saved.size) - 1.55) < 0.01)
  await press(old)
  await press(current)
  await act('edit')
  await font.selectOption('Poppins')
  await act('bold')
  await current.locator('textarea').fill('Discard')
  await page.keyboard.press('Escape')
  assert.deepEqual(await style(current), saved)
  await page.waitForTimeout(300)
  await page.reload()
  await press(page.locator('#switch'))
  assert.deepEqual(await style(current), saved)
  assert.deepEqual(await style(old), legacy)
  await context.close()
}
try {
  await exercise(false)
  await exercise(true)
  assert.deepEqual(errors, [])
  console.log(
    'Passed standalone typography, custom ink, cancellation, legacy text and reload on desktop and phone.',
  )
} finally {
  await browser.close()
}
