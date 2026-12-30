import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const url = process.env.BOARD_URL || 'http://127.0.0.1:4187/'
const errors = []
async function exercise(phone) {
  const context = await browser.newContext({
    hasTouch: phone,
    isMobile: phone,
    viewport: phone ? { width: 375, height: 805 } : { width: 1366, height: 870 },
  })
  const page = await context.newPage()
  page.setDefaultTimeout(7000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push(m.text())
  })
  await page.goto(url)
  const act = (name) => page.locator('[data-action="' + name + '"]').click()
  const note = page.locator('[data-type=note]').first()
  const tools = page.locator('#tools')
  const label = (name) => tools.getByLabel(name, { exact: true })
  const outside = () => page.mouse.click(79, 50)
  const paste = (text, html = '') =>
    page.evaluate(
      ({ text, html }) => {
        const data = new DataTransfer()
        data.setData('text/plain', text)
        if (html) data.setData('text/html', html)
        document.activeElement.dispatchEvent(
          new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }),
        )
      },
      { text, html },
    )
  const style = async (locator) =>
    locator.evaluate((el) => {
      const face = el.querySelector('.face')
      const copy = el.querySelector('.copy')
      return {
        color: face.style.color,
        paper: face.style.getPropertyValue('--paper'),
        family: copy.style.fontFamily,
        bold: copy.style.fontWeight,
        italic: copy.style.fontStyle,
        align: copy.style.textAlign,
        size: copy.style.fontSize,
        height: el.style.height,
        lineHeight: copy.style.lineHeight,
        text: copy.textContent,
      }
    })
  const palette = page.locator('.palette')
  const within = async (locator) => {
    const box = await locator.boundingBox()
    const view = page.viewportSize()
    assert.ok(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= view.width &&
        box.y + box.height <= view.height,
      JSON.stringify(box),
    )
  }

  await paste(
    'Three lines\nSecond\nThird',
    '<b>Three</b> lines<br><i>Second</i><br><u>Third</u><script>window.bad=true</script>',
  )
  await note.waitFor()
  await page.waitForTimeout(850)
  assert.equal(await page.evaluate(() => !!window.bad), false)
  assert.equal(await note.locator('.copy span').count(), 3)
  await within(tools)
  await act('paper')
  await within(palette)
  assert.equal(await palette.locator('button').count(), 9)
  await palette.getByRole('button', { name: 'Dark grey' }).click()
  assert.equal((await style(note)).paper, '#393c40')
  assert.equal((await style(note)).color, 'rgb(255, 244, 218)')
  await act('ink')
  await within(palette)
  await palette.locator('[data-value="#fee19a"]').click()
  assert.equal(await palette.locator('[aria-pressed=true]').getAttribute('data-value'), '#fee19a')
  await act('paper')
  const custom = label('Custom paper color')
  await custom.fill('#f9dbcf')
  assert.equal((await style(note)).paper, '#f9dbcf')
  await act('ink')
  await label('Ink hex code').fill('#2c3c5a')
  await label('Ink hex code').press('Enter')
  assert.equal((await style(note)).color, 'rgb(44, 60, 90)')
  await act('ink')
  const family = label('Font family')
  for (const font of [
    'Inter',
    'Roboto',
    'Poppins',
    'Montserrat',
    'Lato',
    'Georgia',
    'Monospace',
    'Merriweather',
  ]) {
    await family.selectOption(font)
    assert.equal(await family.inputValue(), font)
    if (!['Georgia', 'Monospace'].includes(font)) {
      const loaded = await page.evaluate(
        async (font) => (await document.fonts.load('20px ' + font)).length,
        font,
      )
      assert.ok(loaded > 0, font)
    }
  }
  await act('larger')
  assert.equal(await label('Font size').inputValue(), '28')
  await act('bold')
  await act('italic')
  await act('align')
  await label('Line spacing').selectOption('1.55')
  await act('edit')
  await page.locator('textarea').press('End')
  await page.keyboard.insertText('!')
  await act('paper')
  await palette.getByRole('button', { name: 'Lavender' }).click()
  assert.equal(await page.locator('textarea').count(), 1)
  await act('done')
  await outside()
  const styled = await style(note)
  assert.equal(styled.paper, '#dfd4f6')
  assert.equal(styled.color, 'rgb(44, 60, 90)')
  assert.equal(styled.italic, 'italic')
  assert.equal(styled.bold, '700')
  assert.equal(styled.align, 'center')
  assert.equal(styled.lineHeight, '1.55')
  assert.ok(styled.family.includes('Merriweather'))
  assert.equal(styled.text, 'Three lines\nSecond\nThird!')
  await paste('Another card')
  const other = page.locator('[data-type=note]').nth(1)
  await other.waitFor()
  assert.notDeepEqual(await style(other), styled)
  assert.equal((await style(other)).paper, '#f7edd3')
  await other.dblclick()
  await act('bold')
  await page.locator('textarea').fill('unconfirmed')
  await page.keyboard.press('Escape')
  assert.equal((await style(other)).text, 'Another card')
  assert.notEqual((await style(other)).bold, '700')
  await page.waitForTimeout(350)
  await page.reload()
  await page.locator('#switch').click()
  await other.waitFor()
  assert.deepEqual(await style(note), styled)
  assert.equal(await note.locator('.copy span').count(), 3)
  await paste('Start\n' + 'Very long note. '.repeat(300) + 'End')
  const longNote = page.locator('[data-type=note]').last()
  await page.getByText(/Very long note/).waitFor()
  assert.ok((await style(longNote)).text.endsWith('End'))
  assert.ok(await longNote.locator('.copy').evaluate((el) => el.scrollHeight > el.clientHeight))
  await within(tools)
  await act('paper')
  await within(palette)
  await context.close()
}
try {
  await exercise(false)
  await exercise(true)
  assert.deepEqual(errors, [])
  console.log(
    'Passed per-note colors, custom colors, typography, editing, cancellation, persistence and small screens.',
  )
} finally {
  await browser.close()
}
