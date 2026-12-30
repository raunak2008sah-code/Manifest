import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 365, height: 770 },
    isMobile: true,
    hasTouch: true,
  })
  page.setDefaultTimeout(6500)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  const tap = (s) => page.locator(s).first().tap()
  const button = (name) => page.locator('#menu').getByRole('button', { name, exact: true }).tap()
  const open = async (name) => {
    await tap('#add')
    await button(name)
  }
  const sizes = async (selector) =>
    page.locator(selector).evaluate((el) => {
      const r = el.getBoundingClientRect()
      return (
        r.left >= -1 &&
        r.right <= innerWidth + 1 &&
        r.bottom <= innerHeight + 1 &&
        r.top >= -1 &&
        el.scrollWidth <= el.clientWidth + 2
      )
    })
  await page.goto(process.env.BOARD_URL || pathToFileURL('index.html').href)
  await tap('#switch')
  for (const name of [
    'Boards & pages',
    'Drawing',
    'Widgets',
    'Stationery',
    'Design elements',
    'Typography',
    'Crop & resize',
    'Layers & selection',
    'Sound',
  ]) {
    await open(name)
    await page.waitForTimeout(220)
    assert.ok(await sizes('#menu'), name)
    await button('Close menu')
  }
  await open('Boards & pages')
  await button('My boards')
  await button('New board')
  await button('Back')
  await button('Wooden board')
  await button('Canvas settings')
  await page.locator('#menu [aria-label=Size]').selectOption('Portrait')
  await button('Close menu')
  await open('Letter')
  assert.ok(await sizes('dialog.st-dialog'))
  await page.getByLabel('Recipient').fill('Kia')
  await page.getByLabel('Message').fill('See you there')
  await tap('.st-save')
  await page.locator('.piece').waitFor()
  await tap('[data-stationery-action=flap]')
  assert.ok(await page.locator('.st-open').count())
  await open('Draw')
  assert.ok(await sizes('#draw-ui'))
  await page.touchscreen.tap(170, 315)
  await tap('[data-draw=done]')
  await open('Export board')
  assert.ok(await sizes('#export-dialog'))
  await page.waitForFunction(() => document.querySelector('#export-dialog img').naturalWidth > 0)
  await page.getByRole('button', { name: 'Close', exact: true }).tap()
  assert.deepEqual(issues, [])
  console.log(
    'All nine sections, portrait canvas, envelope, touch drawing and export on a 365px screen passed',
  )
} finally {
  await browser.close()
}
