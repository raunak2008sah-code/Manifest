import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } })
  page.setDefaultTimeout(5200)
  await page.goto(process.env.BOARD_URL || pathToFileURL('index.html').href)
  page.on('pageerror', (e) => {
    if (errors.length < 5) console.log(e.message)
    errors.push(e.message)
  })
  const q = (sel) => page.locator(sel)
  const menu = (label) => q('#menu').getByRole('button', { name: label, exact: true }).click()
  const open = async (label) => {
    await q('#add').click()
    await menu(label)
  }
  await q('#switch').click()
  for (const [name, count] of [
    ['Widgets', 15],
    ['Design elements', 12],
    ['Stationery', 5],
  ]) {
    await open(name)
    const ids = await q('[data-design]').evaluateAll((els) => els.map((el) => el.dataset.design))
    assert.equal(ids.length, count)
    for (const id of ids) {
      if (id !== ids[0]) await open(name)
      await q('[data-design="' + id + '"]').click()
      if (await q('dialog').count()) {
        if (id === 'quote')
          await q('dialog textarea').first().fill('Look closely and draw what you see.')
        if (['goals', 'checklist'].includes(id))
          await q('.st-tasks input[type=text]').first().fill('Sketch a tree')
        await q('.st-save').click()
      }
      await q('#pieces .piece [data-object="' + id + '"]').waitFor({ state: 'attached' })
      await q('#tools [data-action=edit]').click()
      await q('dialog.st-dialog').waitFor()
      await q('dialog .st-cancel').click()
    }
    console.log('Created and reopened', ids.length, name)
  }
  await page.waitForTimeout(1050)
  await page.reload()
  await q('#switch').click()
  await page.waitForFunction(() => document.querySelectorAll('#pieces>.piece').length === 32)
  assert.deepEqual(errors, [])
  console.log('All 32 objects restored, widgets active')
} finally {
  await browser.close()
}
