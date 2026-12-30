import assert from 'node:assert/strict'
import test from 'node:test'
import { Motion } from '../src/physics.ts'

const types = ['photo', 'polaroid', 'note', 'text']

function checkRest(motion, target, fps = 60) {
  for (let i = 0; i < fps; i++) {
    const done = motion.step(1 / fps)
    assert.ok(motion.lift >= 0 && motion.lift <= 1)
    if (done) {
      assert.deepEqual({ x: motion.x, y: motion.y }, target)
      assert.deepEqual(
        [motion.speed, motion.lift, motion.tilt, motion.roll, motion.pitch],
        [0, 0, 0, 0, 0],
      )
      return
    }
  }
  assert.fail('Still moving after one second')
}

test('each material follows with a little lag, lifts and bends in motion', () => {
  const motion = {}
  for (const type of types) {
    const m = (motion[type] = new Motion(type, 100, 50))
    for (let i = 1; i <= 12; i++) {
      m.move(100 + i * 12, 50 - i * 8, (i * 1000) / 60)
      assert.equal(m.step(1 / 60), false)
    }
    assert.ok(m.x > 224 && m.x < 244)
    assert.ok(m.y > -46 && m.y < -26)
    assert.ok(m.lift > 0.95 && m.lift <= 1)
    for (const angle of [m.tilt, m.pitch, m.roll]) assert.ok(angle < 0 && angle > -4)
  }
  assert.ok(motion.note.x > motion.photo.x && motion.photo.x > motion.polaroid.x)
  assert.ok(Math.abs(motion.note.tilt) > Math.abs(motion.photo.tilt))
  assert.ok(Math.abs(motion.photo.tilt) > Math.abs(motion.polaroid.tilt))
})

test('the identical pointer path gives the identical destination at all frame rates', () => {
  for (const type of types) {
    let expected
    for (const fps of [24, 30, 60, 120, 240]) {
      const m = new Motion(type, 0, 0)
      for (let sample = 0; sample <= 120; sample++) {
        m.move(sample * 4, sample * 3, (sample * 1000) / 240)
        if (sample % (240 / fps) === 0) m.step(1 / fps)
      }
      const drop = m.release(500)
      const travel = Math.hypot(drop.x - 480, drop.y - 360)
      assert.ok(travel > 0 && travel <= 17)
      assert.ok(Math.abs(drop.x / drop.y - 4 / 3) < 1e-10)
      expected ??= drop
      assert.deepEqual(drop, expected)
      checkRest(m, drop, fps)
    }
  }
})

test('pausing before release gives precise placement, including after a long frame', () => {
  const m = new Motion('polaroid', 0, 0)
  m.move(500, 130, 0)
  m.step(2)
  const drop = m.release(120)
  assert.deepEqual(drop, { x: 500, y: 130 })
  assert.equal(m.speed, 0)
  checkRest(m, drop)
})

test('rapid coalesced input is bounded and clamping wins over late events', () => {
  const m = new Motion('note', 10, 10)
  m.move(12, 12, 1)
  m.move(712, 522, 1)
  m.step(1 / 60)
  const initial = m.release(1)
  assert.ok(Math.hypot(initial.x - 712, initial.y - 522) <= 11.001)
  m.retarget(680, 490)
  m.move(1, 2, 2)
  const clamped = m.release(3)
  assert.deepEqual(clamped, { x: 680, y: 490 })
  checkRest(m, clamped)
})
