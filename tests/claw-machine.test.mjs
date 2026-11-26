import test from 'node:test'
import assert from 'node:assert/strict'
import { ClawMachine, CLAW_HOME_Y, CHUTE } from '../src/claw-machine.ts'
const toy = { id: 1, x: 0, y: 2, z: 0, radius: .4, mode: 'bed', vy: 0, vx: 0, vz: 0, tilt: 0 }
function advance(model, seconds) { for (let i = 0; i < seconds * 120; i++) model.update(1 / 120) }
test('movement is bounded and all manual controls lock after dropping', () => {
  const model = new ClawMachine([toy], () => 0)
  model.move(1, 1, 100)
  assert.ok(model.x <= 1.63 && model.z <= 1.04)
  model.x = 0; model.z = 0; assert.equal(model.start(), true)
  const x = model.x, z = model.z
  model.move(1, 1, 2)
  assert.equal(model.x, x); assert.equal(model.z, z); assert.equal(model.start(), false)
})
test('a stable grip lifts, carries, opens at the chute, and delivers the doll', () => {
  const model = new ClawMachine([toy], () => 0)
  model.start(); advance(model, 3)
  assert.equal(model.toys[0].mode, 'held')
  advance(model, 2)
  assert.equal(model.y, CLAW_HOME_Y)
  advance(model, 9)
  assert.equal(model.phase, 'idle'); assert.equal(model.closed, 0)
  assert.equal(model.toys[0].mode, 'won'); assert.equal(model.won, 1)
  assert.ok(model.toys[0].z > CHUTE.z)
})
test('an unstable grip slips while lifting and lands back on the bed', () => {
  const rolls = [.1, .99, .5]
  const model = new ClawMachine([toy], () => rolls.shift() ?? .5)
  model.start(); advance(model, 3)
  assert.equal(model.unstable, true)
  advance(model, 3)
  assert.equal(model.held, null); assert.equal(model.toys[0].mode, 'bed')
  advance(model, 8)
  assert.equal(model.won, 0); assert.equal(model.phase, 'idle')
})
test('an empty grab still completes the automatic cycle and unlocks', () => {
  const model = new ClawMachine([], () => 0)
  model.start(); advance(model, 14)
  assert.equal(model.phase, 'idle'); assert.equal(model.won, 0)
})
test('manual controls cannot interrupt any automatic phase', () => {
  const model = new ClawMachine([toy], () => 0)
  model.start()
  const phases = new Set()
  for (let i = 0; i < 1800; i++) {
    if (model.locked) {
      phases.add(model.phase)
      const x = model.x, z = model.z, y = model.y
      model.move(-1, 1, 1)
      assert.equal(model.x, x); assert.equal(model.z, z); assert.equal(model.y, y)
      assert.equal(model.start(), false)
    }
    model.update(1 / 120)
  }
  assert.equal(phases.size, 7)
})
