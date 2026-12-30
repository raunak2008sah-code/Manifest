import test from 'node:test'
import assert from 'node:assert/strict'
import { Motion, materials, contacts, slideAgainst } from '../src/physics.ts'
import { sound } from '../src/sound.ts'

test('material contact is stable for slow, fast and paused input', () => {
  const travel = {}
  for (const surface of Object.keys(contacts)) {
    for (const type of Object.keys(materials)) {
      for (const fps of [12, 60, 144]) {
        const m = new Motion(type, 0, 0, surface)
        for (let sample = 0; sample <= 15; sample++) {
          m.move(sample * 8, sample * 6, sample * 10)
          m.step(1 / fps)
        }
        const target = m.release(150)
        if (type === 'photo') travel[surface] = target.x
        if (type === 'drawing') assert.deepEqual(target, { x: 120, y: 90 })
        let stopped = false
        for (let i = 0; i < fps; i++) {
          stopped = m.step(1 / fps)
          assert.ok(m.lift >= 0 && m.lift <= 1)
          if (stopped) break
        }
        assert.ok(stopped)
        assert.deepEqual({ x: m.x, y: m.y }, target)
      }
    }
  }
  assert.ok(travel.glass > travel.fabric && travel.fabric > travel.cork)
})
test('swept boxes stop at narrow pins, slide along edges and exit existing overlaps', () => {
  const base = { x: 0, y: 0, width: 10, height: 10 }
  const wall = { x: 50, y: 0, width: 2, height: 150 }
  const floor = { x: 0, y: 55, width: 150, height: 2 }
  const destination = { x: 1100, y: 100 }
  assert.deepEqual(slideAgainst(base, destination, [wall]), { x: 44, y: 100 })
  assert.deepEqual(slideAgainst(base, destination, [wall, floor]), { x: 44, y: 49 })
  assert.deepEqual(slideAgainst(base, destination, [floor, wall]), { x: 44, y: 49 })
  assert.deepEqual(slideAgainst({ ...base, x: 44 }, { x: 10, y: 35 }, [wall]), { x: 10, y: 35 })
  assert.deepEqual(slideAgainst({ ...base, x: 51 }, destination, [wall]), destination)
})
test('sound levels and mute can be restored without opening an audio context', () => {
  sound.setVolume(0.3)
  sound.setMuted(true)
  sound.setVolume(0.85, 'drawing')
  sound.setVolume(-4, 'objects')
  assert.equal(sound.muted, true)
  assert.equal(sound.volume(), 0.3)
  assert.equal(sound.volume('drawing'), 0.85)
  assert.equal(sound.volume('objects'), 0)
  assert.equal(sound.volume('interface'), 1)
  sound.setMuted(false)
  assert.equal(sound.volume('drawing'), 0.85)
})
