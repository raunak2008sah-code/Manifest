import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 1220, height: 820 },
    reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))

  // Meter only the app's output. Keep its normal destination connected and
  // tap the final mix, so this works with either individual voices or a bus.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    window.sourcesStarted = 0
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.sourcesStarted++
      return start.apply(this, args)
    }
    const meters = new Map()
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (dest, ...args) {
      const result = connect.call(this, dest, ...args)
      if (dest === this.context.destination) {
        if (!meters.has(dest)) {
          const meter = this.context.createAnalyser()
          meter.fftSize = 2048
          meters.set(dest, meter)
        }
        connect.call(this, meters.get(dest), args[0] ?? 0)
      }
      return result
    }
    const data = new Float32Array(2048)
    let readings = []
    setInterval(() => {
      let power = 0
      for (const meter of meters.values()) {
        if (meter.context.state !== 'running') continue
        meter.getFloatTimeDomainData(data)
        for (const value of data) power += value * value
      }
      readings.push(Math.sqrt(power / data.length))
    }, 16)
    window.takeReadings = () => {
      const batch = readings
      readings = []
      return batch
    }
  })
  await page.goto(process.env.BOARD_URL || pathToFileURL('index.html').href)
  const menu = (name) => page.locator('#menu').getByRole('button', { name, exact: true }).click()
  const click = (sel) => page.locator(sel).click()
  const read = () => page.evaluate(() => window.takeReadings())
  const check = async (label, audible) => {
    const levels = await read()
    assert.ok(levels.length >= 4, 'Too few audio readings during ' + label)
    const active = levels.filter((rms) => rms > 0.00001).length
    console.log(label, active + '/' + levels.length, 'active windows')
    if (audible) assert.ok(active >= levels.length * 0.8, label + ' should be sustained')
    else assert.equal(active, 0, label + ' should be silent')
  }
  const settle = async () => {
    await page.waitForTimeout(300)
    await read()
  }
  const pencil = async () => {
    await click('#add')
    await menu('Draw')
    await page.getByLabel('Drawing tool', { exact: true }).selectOption('pencil')
    await page.mouse.move(145, 340)
    await settle()
    await page.mouse.down()
  }
  const stroke = async (start, steps) => {
    for (let i = start; i < start + steps; i++)
      await page.mouse.move(145 + i * 8, 340 + Math.sin(i / 8) * 35)
  }
  const soundMenu = async () => {
    await click('[data-draw=cancel]')
    await click('#add')
    await menu('Sound')
  }

  await click('#switch')
  await pencil()
  await stroke(1, 15)
  await read() // exclude the initial contact tap
  const started = await page.evaluate(() => window.sourcesStarted)
  await stroke(16, 44)
  await check('Moving pencil', true)
  const restarted = (await page.evaluate(() => window.sourcesStarted)) - started
  // A long line should sustain its two layers. Allow one restart on a busy
  // machine, but catch the old train of individual scratch sound effects.
  assert.ok(restarted <= 2, 'Pencil kept starting new sounds during a continuous stroke')
  await settle()
  await page.waitForTimeout(180)
  await check('Held still', false)
  await stroke(60, 8)
  await read()
  await stroke(68, 40)
  await check('Resumed stroke', true)
  await page.mouse.up()
  await settle()
  await stroke(108, 12)
  await page.waitForTimeout(120)
  await check('Lifted pencil', false)

  for (const muted of [false, true]) {
    await soundMenu()
    await page.locator('#menu').getByLabel('Drawing', { exact: true }).fill(muted ? '100' : '0')
    if (muted) await menu('Mute')
    await menu('Close menu')
    await pencil()
    await stroke(1, 32)
    await page.mouse.up()
    assert.ok(await page.locator('[data-draw=done]').isEnabled(), 'Silent stroke should still draw')
    await page.waitForTimeout(180)
    await check(muted ? 'Global mute' : 'Drawing volume zero', false)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
