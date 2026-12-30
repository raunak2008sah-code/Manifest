import { test } from 'node:test'
import assert from 'node:assert/strict'
import { create } from '../src/model.ts'
import { prepareStationery, toInstant, remaining, elapsed, mutate } from '../src/stationery-data.ts'
test('countdown uses wall time in the selected zone across date and DST boundaries', () => {
  assert.equal(toInstant('2031-01-01', '00:30:00', 'Asia/Kolkata'), Date.UTC(2030, 11, 31, 19))
  assert.equal(
    toInstant('2024-11-03', '01:30:00', 'America/New_York'),
    Date.UTC(2024, 10, 3, 5, 30),
  )
  assert.ok(Number.isNaN(toInstant('2024-03-10', '02:30:00', 'America/New_York')))
  assert.equal(toInstant('2028-02-29', '00:00', 'UTC'), Date.UTC(2028, 1, 29))
})
test('pause, resume, expiration and reset survive serialization', () => {
  let i = create('widget', 1)
  prepareStationery(i, 'countdown')
  i.stationery.at = 40000
  i.stationery.duration = 30000
  mutate(i, 'pause', 12000)
  i = JSON.parse(JSON.stringify(i))
  assert.equal(remaining(i.stationery, 90000), 28000)
  mutate(i, 'pause', 92000)
  assert.equal(i.stationery.at, 120000)
  assert.equal(remaining(i.stationery, 120001), 0)
  mutate(i, 'reset', 200000)
  assert.equal(remaining(i.stationery, 200000), 30000)
})
test('stopwatch excludes paused intervals', () => {
  const i = create('widget', 2)
  prepareStationery(i, 'stopwatch')
  mutate(i, 'start', 3000)
  mutate(i, 'start', 7000)
  mutate(i, 'start', 18000)
  assert.equal(elapsed(i.stationery, 19000), 5000)
  mutate(i, 'reset', 20000)
  assert.equal(elapsed(i.stationery, 23000), 0)
})
